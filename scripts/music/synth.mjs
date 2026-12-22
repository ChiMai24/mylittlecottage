// Turns a score into sound: a soft felt piano, a music box and quiet strings,
// all built from sine waves here, in one small reverberant room. No samples and
// no recordings are used, so the result is entirely the project's own.

export const RATE = 44100
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const pitchClass = (n) => (NAMES[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0) + 12) % 12
export const midi = (n) => {
  const [, name, octave] = n.match(/^([A-G][#b]?)(\d)$/)
  return NAMES[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0) + 12 * (+octave + 1)
}
const hz = (m) => 440 * 2 ** ((m - 69) / 12)

/** Repeatable randomness, so a rebuild gives the same recording. */
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The chord's upper notes, placed near middle C and moving as little as possible from the last chord. */
function voice(names, last, shift) {
  const pcs = names.map((n) => (pitchClass(n) + shift + 120) % 12)
  let best = null
  const place = (i, notes) => {
    if (i === pcs.length) {
      const s = [...notes].sort((a, b) => a - b)
      const centre = s.reduce((a, b) => a + b, 0) / s.length
      const move = last ? s.reduce((a, n) => a + Math.min(...last.map((l) => Math.abs(l - n))), 0) : 0
      const tight = s.some((n, k) => k && n - s[k - 1] < 2) ? 6 : 0
      const cost = move + Math.abs(centre - 60) * 0.6 + tight + (s[s.length - 1] - s[0] > 12 ? 5 : 0)
      if (!best || cost < best.cost) best = { cost, s }
      return
    }
    for (let m = 52; m <= 68; m++) if (m % 12 === pcs[i] && !notes.includes(m)) place(i + 1, [...notes, m])
  }
  place(0, [])
  return best.s
}

/** How softly the left hand plays under the tune, per style. */
const UNDER = { waltz: 0.6, arpeggio: 0.52, box: 0.85, lofi: 0.72 }

/** Every note of the piece, with times in seconds. */
export function perform(piece, seed = 7) {
  const rand = random(seed)
  const shift = piece.transpose ?? 0
  const notes = []
  const pads = []
  const checks = []
  let t = 0.15
  let last = null
  const total = piece.sections.reduce((n, s) => n + s.bars.length, 0)
  let bar = 0
  for (const sec of piece.sections) {
    sec.bars.forEach(([chord, tune], i) => {
      const [bassName, upper] = chord.split('|').map((s) => s.trim())
      const bass = midi(bassName) + shift
      const chordNotes = (last = voice(upper.split(/\s+/), last, shift))
      // breathing: ease off at the end of each eight bars, and slow right down at the close
      const phrase = i % 8 === 7 ? 1.05 : i % 4 === 3 ? 1.02 : 1
      const beat = (60 / piece.bpm) * phrase * (sec.slow ? 1 + 0.09 * (i + 1) : 1)
      const swing = piece.style === 'lofi' ? 0.09 : 0
      const at = (b) => {
        const half = Math.abs((b % 1) - 0.5) < 0.01 ? swing : 0
        return t + (b + half) * beat + (rand() - 0.5) * 0.014
      }
      const barEnd = t + piece.beats * beat
      const swell = 0.88 + 0.12 * Math.sin((Math.PI * (i % 8)) / 7)
      const closing = bar === total - 1
      const play = (m, b, vel, inst = 'piano', until = barEnd + 0.12, hand = UNDER[piece.style]) => notes.push({ m, t: Math.max(0, at(b)), end: until, vel: vel * hand * swell * (0.94 + rand() * 0.12), inst })

      if (closing) {
        ;[bass, ...chordNotes, chordNotes[0] + 12].forEach((m, k) => play(m, k * 0.22, 0.34, piece.style === 'box' ? 'box' : 'piano', barEnd + 3.5, 1))
      } else if (piece.style === 'waltz') {
        play(bass, 0, 0.46)
        if (sec.flow) {
          const [a, b, c] = chordNotes
          ;[a, b, c, b, a + 12 > c ? b : a].forEach((m, k) => play(m, 0.5 + k * 0.5, 0.23))
        } else for (const b of [1, 2]) chordNotes.forEach((m, k) => play(m, b + k * 0.012, b === 1 ? 0.27 : 0.23, 'piano', at(b) + beat * 0.85))
      } else if (piece.style === 'arpeggio') {
        const [a, b, c] = chordNotes
        ;[bass, a, b, c, b + 0, c, b, a].forEach((m, k) => play(m, k * 0.5, k === 0 ? 0.42 : k === 4 ? 0.28 : 0.23))
      } else if (piece.style === 'box') {
        const [a, b, c] = chordNotes
        play(bass + 24, 0, 0.42, 'box')
        ;[a, b, c, b].forEach((m, k) => play(m + 12, 0.5 + k * 0.5 + (k > 2 ? 0.5 : 0), 0.24, 'box'))
      } else {
        play(bass, 0, 0.42)
        chordNotes.forEach((m, k) => play(m, 0.04 * k + 0.02, 0.27))
        play(bass + 12 > 57 ? bass + 7 : bass + 12, 2.5, 0.22)
        chordNotes.slice(1).forEach((m, k) => play(m, 2 + 0.03 * k, 0.19))
      }

      let b = 0
      for (const word of tune.split(/\s+/)) {
        const [name, len] = word.split(':')
        const beats = +len
        if (name !== 'r') {
          const m = midi(name) + shift + (piece.lead === 'box' ? 12 : 0)
          const vel = (b === 0 ? 0.62 : 0.54) + Math.max(0, m - 74) * 0.006
          play(m, b, vel, piece.lead, t + (b + beats) * beat + 0.18, 1)
          if (sec.octave && beats >= 1 && m < 84) play(m - 12, b, 0.26, piece.lead, t + (b + beats) * beat + 0.18)
          if (b % 1 === 0) checks.push({ bar: bar + 1, beat: b + 1, name, clash: chordNotes.concat(bass).some((c) => (((m - c) % 12) + 12) % 12 === 1) })
        }
        b += beats
      }
      if (Math.abs(b - piece.beats) > 1e-6) throw new Error(`${piece.title}: bar ${bar + 1} has ${b} beats`)
      if (sec.strings) for (const m of [bass + 12, ...chordNotes.slice(-2)]) pads.push({ m, t, end: barEnd, vel: sec.strings * (closing ? 0.8 : 1) })
      t = barEnd
      bar++
    })
  }
  // a string note held over a bar line is one long note, not two
  pads.sort((a, b) => a.m - b.m || a.t - b.t)
  const joined = []
  for (const p of pads) {
    const q = joined[joined.length - 1]
    if (q && q.m === p.m && Math.abs(q.end - p.t) < 0.01) q.end = p.end
    else joined.push({ ...p })
  }
  return { notes, pads: joined, seconds: t + 5, checks }
}

function piano(out, note, rand) {
  const { m, vel } = note
  const f0 = hz(m)
  const start = Math.floor(note.t * RATE)
  const held = note.end - note.t
  const tau = 2.4 * 2 ** (-(m - 60) / 17)
  const len = Math.floor(Math.min(held + 0.5, tau * 5) * RATE)
  const pan = Math.max(-0.5, Math.min(0.5, (m - 64) / 50))
  const gl = Math.cos(((pan + 1) * Math.PI) / 4)
  const gr = Math.sin(((pan + 1) * Math.PI) / 4)
  const B = 0.00022 * 2 ** ((m - 60) / 14)
  const buf = new Float32Array(len)
  for (let k = 1; k <= 12; k++) {
    const f = k * f0 * Math.sqrt(1 + B * k * k)
    if (f > 6500) break
    // felt hammer: few high partials, a little brighter when played louder
    const amp = (vel * k ** -1.25 * Math.exp(-(k - 1) * (0.42 - vel * 0.22)) * Math.exp(-f / 5200) * (0.25 + 0.75 * Math.abs(Math.sin((Math.PI * k) / 7.6)))) / 0.6
    const tk = tau / (1 + 0.32 * (k - 1))
    for (const [detune, share, decay] of [
      [-0.35, 0.55, tk * 0.28],
      [0.45, 0.45, tk],
    ]) {
      const w = (2 * Math.PI * f * 2 ** (detune / 1200)) / RATE
      const r = Math.exp(-1 / (decay * RATE))
      const c = 2 * r * Math.cos(w)
      const r2 = r * r
      const phase = rand() * 0.6
      let y1 = Math.sin(phase - w) / r
      let y2 = Math.sin(phase - 2 * w) / r2
      const a = amp * share
      for (let i = 0; i < len; i++) {
        const y = c * y1 - r2 * y2
        y2 = y1
        y1 = y
        buf[i] += a * y
      }
    }
  }
  // the hammer's soft knock
  let lp = 0
  for (let i = 0; i < Math.min(len, 1800); i++) {
    lp += 0.035 * (rand() * 2 - 1 - lp)
    buf[i] += lp * vel * 0.32 * Math.exp(-i / 420)
  }
  const attack = Math.floor((0.004 + 0.006 * (1 - vel)) * RATE)
  const release = Math.floor(held * RATE)
  for (let i = 0; i < len; i++) {
    let g = i < attack ? 0.5 - 0.5 * Math.cos((Math.PI * i) / attack) : 1
    if (i > release) g *= Math.exp(-(i - release) / (0.11 * RATE))
    const left = len - i
    if (left < 400) g *= left / 400
    const s = buf[i] * g * 0.2
    if (start + i >= out.L.length) break
    out.L[start + i] += s * gl
    out.R[start + i] += s * gr
  }
}

function musicBox(out, note, rand) {
  const { m, vel } = note
  const f0 = hz(m)
  const start = Math.floor(note.t * RATE)
  const tau = 1.5 * 2 ** (-(m - 76) / 20)
  const len = Math.floor(Math.min(4.5, tau * 5) * RATE)
  const pan = ((m * 7) % 11) / 11 - 0.45
  const gl = Math.cos(((pan * 0.7 + 1) * Math.PI) / 4)
  const gr = Math.sin(((pan * 0.7 + 1) * Math.PI) / 4)
  // a plucked steel tine: a pure tone, a faint octave, and short bell-like overtones
  for (const [ratio, a, d] of [
    [1, 1, 1],
    [2.003, 0.16, 0.5],
    [5.42, 0.13 * vel, 0.1],
    [6.27, 0.1 * vel, 0.14],
    [11.2, 0.035 * vel, 0.04],
  ]) {
    const f = f0 * ratio
    if (f > 12000) continue
    const w = (2 * Math.PI * f) / RATE
    const r = Math.exp(-1 / (tau * d * RATE))
    const c = 2 * r * Math.cos(w)
    const phase = rand() * 0.3
    let y1 = Math.sin(phase - w) / r
    let y2 = Math.sin(phase - 2 * w) / (r * r)
    for (let i = 0; i < len && start + i < out.L.length; i++) {
      const y = c * y1 - r * r * y2
      y2 = y1
      y1 = y
      const s = y * a * vel * 0.17 * Math.min(1, i / 70) * Math.min(1, (len - i) / 500)
      out.L[start + i] += s * gl
      out.R[start + i] += s * gr
    }
  }
}

const TABLE = 4096
function strings(out, note, rand) {
  const f0 = hz(note.m)
  // one bowed wave: a saw with its top rounded off, so the section stays behind the tune
  const table = new Float32Array(TABLE + 1)
  for (let k = 1; k * f0 < 4200; k++) {
    const a = (1 / k) * Math.exp(-(k * f0) / 1100)
    const p = rand() * 6.28
    for (let i = 0; i <= TABLE; i++) table[i] += a * Math.sin((2 * Math.PI * k * i) / TABLE + p)
  }
  const start = Math.floor(Math.max(0, note.t - 0.12) * RATE)
  const len = Math.floor((note.end - note.t + 1.5) * RATE)
  const release = (note.end - note.t + 0.1) * RATE
  for (const [cents, pan] of [
    [-6, -0.75],
    [0.5, 0.05],
    [6.5, 0.75],
  ]) {
    const inc = (f0 * 2 ** (cents / 1200) * TABLE) / RATE
    const gl = Math.cos(((pan + 1) * Math.PI) / 4)
    const gr = Math.sin(((pan + 1) * Math.PI) / 4)
    const rate = (4.6 + rand() * 0.9) * ((2 * Math.PI) / RATE)
    const off = rand() * 6.28
    let ph = rand() * TABLE
    for (let i = 0; i < len && start + i < out.L.length; i++) {
      ph += inc * (1 + 0.0022 * Math.min(1, i / RATE) * Math.sin(rate * i + off))
      while (ph >= TABLE) ph -= TABLE
      const j = ph | 0
      const s0 = table[j] + (table[j + 1] - table[j]) * (ph - j)
      let g = Math.min(1, i / (0.75 * RATE))
      g = g * g * (3 - 2 * g)
      if (i > release) g *= Math.exp(-(i - release) / (0.38 * RATE))
      if (len - i < 2000) g *= (len - i) / 2000
      const s = s0 * g * note.vel * 0.028
      out.L[start + i] += s * gl
      out.R[start + i] += s * gr
    }
  }
}

/** A small wooden hall: eight delay lines feeding each other through a Householder mix. */
function reverb(dry, seconds, damp) {
  const n = dry.L.length
  const wet = { L: new Float32Array(n), R: new Float32Array(n) }
  const sizes = [1493, 1741, 2011, 2293, 2617, 2903, 3251, 3547]
  const lines = sizes.map((s) => new Float32Array(s))
  const gains = sizes.map((s) => 10 ** ((-3 * s) / (seconds * RATE)))
  const at = sizes.map(() => 0)
  const low = sizes.map(() => 0)
  const pre = Math.floor(0.018 * RATE)
  // four short all-pass filters smear each note before it enters, so there's no flutter
  const smear = [
    [142, 379, 107, 277],
    [151, 367, 113, 269],
  ].map((c) => c.map((s) => ({ b: new Float32Array(s), i: 0 })))
  const diffuse = (x, stages) => {
    for (const s of stages) {
      const d = s.b[s.i]
      const v = x + d * 0.62
      s.b[s.i] = v
      s.i = (s.i + 1) % s.b.length
      x = d - v * 0.62
    }
    return x
  }
  const o = new Float64Array(8)
  for (let i = 0; i < n; i++) {
    const l = diffuse(i >= pre ? dry.L[i - pre] : 0, smear[0])
    const r = diffuse(i >= pre ? dry.R[i - pre] : 0, smear[1])
    let sum = 0
    for (let k = 0; k < 8; k++) {
      low[k] += damp * (lines[k][at[k]] - low[k])
      o[k] = low[k] * gains[k]
      sum += o[k]
    }
    sum *= 0.25
    for (let k = 0; k < 8; k++) {
      lines[k][at[k]] = o[k] - sum + (k & 1 ? r : l)
      at[k] = (at[k] + 1) % sizes[k]
    }
    wet.L[i] = (o[0] - o[2] + o[4] - o[6] + 0.4 * (o[1] - o[5])) * 0.4
    wet.R[i] = (o[1] - o[3] + o[5] - o[7] + 0.4 * (o[2] - o[4])) * 0.4
  }
  return wet
}

const buffers = (n) => ({ L: new Float32Array(n), R: new Float32Array(n) })

export function render(piece) {
  const score = perform(piece)
  const rand = random(99)
  const n = Math.ceil(score.seconds * RATE)
  const keys = buffers(n)
  const bows = buffers(n)
  for (const note of score.notes) (note.inst === 'box' ? musicBox : piano)(keys, note, rand)
  for (const p of score.pads) strings(bows, { ...p, vel: p.vel * piece.strings * 2 }, rand)
  const send = buffers(n)
  for (const c of ['L', 'R']) for (let i = 0; i < n; i++) send[c][i] = keys[c][i] * 0.5 + bows[c][i] * 0.8
  const wet = reverb(send, piece.style === 'box' ? 2.6 : piece.warm ? 1.5 : 2.1, piece.warm ? 0.35 : 0.5)
  let mix = buffers(n)
  for (const c of ['L', 'R']) for (let i = 0; i < n; i++) mix[c][i] = keys[c][i] + bows[c][i] + wet[c][i] * 0.55
  if (piece.warm) mix = tape(mix)

  // tidy up: no rumble, an even loudness for every piece, and a soft ceiling
  let peak = 0
  let energy = 0
  for (const c of ['L', 'R']) {
    let lp = 0
    for (let i = 0; i < n; i++) {
      lp += 0.0045 * (mix[c][i] - lp)
      mix[c][i] -= lp
      energy += mix[c][i] ** 2
    }
  }
  const gain = 10 ** (-21 / 20) / Math.sqrt(energy / (2 * n))
  for (const c of ['L', 'R'])
    for (let i = 0; i < n; i++) {
      let s = mix[c][i] * gain
      const a = Math.abs(s)
      if (a > 0.6) s = Math.sign(s) * (0.6 + 0.3 * Math.tanh((a - 0.6) / 0.3))
      s *= Math.min(1, (n - i) / (1.5 * RATE))
      mix[c][i] = s
      peak = Math.max(peak, Math.abs(s))
    }
  return { ...mix, seconds: n / RATE, peak, score }
}

/** An old cassette: softer highs, and the pitch drifting by a hair. */
function tape(mix) {
  const n = mix.L.length
  const out = buffers(n)
  for (const c of ['L', 'R']) {
    let a = 0
    let b = 0
    for (let i = 0; i < n; i++) {
      const d = 130 + 52 * Math.sin((2 * Math.PI * 0.43 * i) / RATE) + 7 * Math.sin((2 * Math.PI * 3.1 * i) / RATE)
      const p = i - d
      const j = Math.floor(p)
      const s = p > 0 ? mix[c][j] + (mix[c][j + 1] - mix[c][j]) * (p - j) : 0
      a += 0.42 * (s - a)
      b += 0.42 * (a - b)
      out[c][i] = b
    }
  }
  return out
}
