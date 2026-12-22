// Renders the room's original music (scores.mjs, synth.mjs) to public/audio/music/*.aac.
//   node scripts/music/build.mjs [day dawn night reading] [--wav folder]
// Encoding uses the AAC encoder built into Chrome, started headless; set CHROME if it lives elsewhere.

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { PIECES } from './scores.mjs'
import { RATE } from './synth.mjs'

// each piece is rendered in its own thread
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/audio/music')
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const BITRATE = 96_000 // Chrome's encoder takes 96, 128, 160 or 192 kbit/s
const args = process.argv.slice(2)
const wavAt = args.indexOf('--wav')
const wavDir = wavAt >= 0 ? args.splice(wavAt, 2)[1] : null
const names = args.length ? args : Object.keys(PIECES)

const raw = {}
await Promise.all(
  names.map(async (name) => {
    const r = await new Promise((done, fail) => new Worker(new URL('./render-worker.mjs', import.meta.url), { workerData: name }).on('message', done).on('error', fail))
    const clashes = r.score.checks.filter((c) => c.clash)
    console.log(`${name}: "${PIECES[name].title}" ${r.seconds.toFixed(1)} s, ${r.score.notes.length} notes, peak ${r.peak.toFixed(2)}`, clashes.length ? `rubs: ${clashes.map((c) => `bar ${c.bar}.${c.beat} ${c.name}`).join(', ')}` : '')
    const pcm = new Float32Array(r.L.length * 2)
    pcm.set(r.L)
    pcm.set(r.R, r.L.length)
    raw[name] = Buffer.from(pcm.buffer)
    if (wavDir) fs.writeFileSync(path.join(wavDir, `${name}.wav`), wav(r))
  }),
)

const page = `<script type=module>
for (const name of ${JSON.stringify(names)}) {
  const pcm = new Float32Array(await (await fetch('/raw/' + name)).arrayBuffer()), n = pcm.length / 2, parts = []
  let failed
  const enc = new AudioEncoder({ output: (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); parts.push(b) }, error: (e) => (failed = e) })
  enc.configure({ codec: 'mp4a.40.2', sampleRate: ${RATE}, numberOfChannels: 2, bitrate: ${BITRATE}, aac: { format: 'adts' } })
  for (let i = 0; i < n; i += 4096) {
    const m = Math.min(4096, n - i), d = new Float32Array(m * 2)
    d.set(pcm.subarray(i, i + m)); d.set(pcm.subarray(n + i, n + i + m), m)
    enc.encode(new AudioData({ format: 'f32-planar', sampleRate: ${RATE}, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round(i / ${RATE} * 1e6), data: d }))
  }
  try { await enc.flush() } catch (e) { failed ??= e }
  await fetch('/done/' + name + (failed ? '?error=' + encodeURIComponent(failed) : ''), { method: 'POST', body: new Blob(parts) })
}
</script>`

fs.mkdirSync(OUT, { recursive: true })
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'music-'))
let left = names.length
let chrome
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  const name = url.pathname.split('/')[2]
  if (url.pathname.startsWith('/raw/')) return res.end(raw[name])
  if (!url.pathname.startsWith('/done/')) return res.writeHead(200, { 'content-type': 'text/html' }).end(page)
  const parts = []
  req.on('data', (d) => parts.push(d)).on('end', () => {
    res.end()
    const body = Buffer.concat(parts)
    if (url.searchParams.get('error') || !body.length) finish(`${name}: ${url.searchParams.get('error') ?? 'nothing encoded'}`)
    fs.writeFileSync(path.join(OUT, `${name}.aac`), body)
    console.log(`wrote ${name}.aac, ${(body.length / 1024).toFixed(0)} KB`)
    if (!--left) finish()
  })
})
function finish(problem) {
  chrome?.kill()
  if (problem) console.error(problem)
  process.exit(problem ? 1 : 0)
}
server.listen(0, '127.0.0.1', () => {
  chrome = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', `http://localhost:${server.address().port}/`], { stdio: 'ignore' })
  chrome.on('error', (e) => finish(`Couldn't start Chrome: ${e.message}`))
  setTimeout(() => finish('Encoding took too long'), 60_000)
})

function wav({ L, R }) {
  const b = Buffer.alloc(44 + L.length * 4)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + L.length * 4, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(2, 22)
  b.writeUInt32LE(RATE, 24)
  b.writeUInt32LE(RATE * 4, 28)
  b.writeUInt16LE(4, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(L.length * 4, 40)
  for (let i = 0; i < L.length; i++) {
    b.writeInt16LE(Math.round(L[i] * 32767), 44 + i * 4)
    b.writeInt16LE(Math.round(R[i] * 32767), 46 + i * 4)
  }
  return b
}
