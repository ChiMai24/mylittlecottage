// The sound desk. Browsers only allow sound after a visitor's first click or
// key press, so everything waits for that (`onStart`). Three channels feed one
// master: music, the outdoors (ambience.ts) and the small sounds (sfx.ts).
// The slow part, opening the audio device and making the noises (about a second),
// is done ahead, silently, behind the loading screen (`prepare`).
// Hiding the tab or switching sound off fades out and puts the audio to sleep.

import { onSoundChange, soundSettings } from './settings'

export type Desk = { ctx: AudioContext; music: GainNode; ambience: GainNode; sfx: GainNode; noise: AudioBuffer }

let desk: Desk | null = null
let master: GainNode | null = null
let sleep = 0
let ready: { ctx: AudioContext; noise: AudioBuffer } | null = null
const preparers: ((ctx: AudioContext) => void)[] = []
const starters: ((d: Desk) => void)[] = []
const wakers: ((awake: boolean) => void)[] = []

/** The desk, once a visitor has clicked and sound is on; null before that. */
export const audio = () => (desk && desk.ctx.state === 'running' ? desk : null)
/** Runs ahead of the first click, for sounds that take a while to make. */
export const onPrepare = (f: (ctx: AudioContext) => void) => void preparers.push(f)
/** Runs inside the click that starts the sound. */
export const onStart = (f: (d: Desk) => void) => void starters.push(f)
/** Runs when the sound wakes up or goes to sleep (switched off, or the tab is hidden). */
export const onWake = (f: (awake: boolean) => void) => void wakers.push(f)

/** Sliders feel even to the ear when squared. */
const loud = (v: number) => v * v
/** The recordings are quiet (they leave headroom), so the music channel lifts them. */
const MUSIC_LIFT = 1.5

function levels() {
  if (!desk) return
  const s = soundSettings()
  const now = desk.ctx.currentTime
  desk.music.gain.setTargetAtTime(loud(s.music) * MUSIC_LIFT, now, 0.08)
  desk.ambience.gain.setTargetAtTime(loud(s.sounds), now, 0.08)
  desk.sfx.gain.setTargetAtTime(loud(s.sounds), now, 0.08)
}

/** Everything slow. The audio stays asleep until the first click, and nothing is connected to the speakers yet. */
function prepare() {
  if (ready) return ready
  const ctx = new AudioContext()
  ready = { ctx, noise: pinkNoise(ctx, 6) }
  preparers.forEach((p) => p(ctx))
  return ready
}

function build(): Desk {
  const { ctx, noise } = prepare()
  const gain = (to: AudioNode, value: number) => {
    const g = ctx.createGain()
    g.gain.value = value
    g.connect(to)
    return g
  }
  // catches the odd moment when everything sounds at once
  const limit = ctx.createDynamicsCompressor()
  limit.threshold.value = -10
  limit.ratio.value = 8
  limit.connect(ctx.destination)
  master = gain(limit, 0)
  const s = soundSettings()
  return { ctx, music: gain(master, loud(s.music) * MUSIC_LIFT), ambience: gain(master, loud(s.sounds)), sfx: gain(master, loud(s.sounds)), noise }
}

/** Soft noise, the raw material for wind, water, rain and paper. Its end is blended into its start so it loops. */
function pinkNoise(ctx: AudioContext, seconds: number) {
  const n = Math.floor(seconds * ctx.sampleRate)
  const blend = Math.floor(0.25 * ctx.sampleRate)
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const raw = new Float32Array(n + blend)
    let a = 0
    let b = 0
    let d = 0
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1
      a = 0.99765 * a + w * 0.099046
      b = 0.963 * b + w * 0.2965164
      d = 0.57 * d + w * 1.0526913
      raw[i] = (a + b + d + w * 0.1848) * 0.16
    }
    const out = buffer.getChannelData(c)
    for (let i = 0; i < n; i++) {
      const k = i < blend ? Math.sin((i / blend) * (Math.PI / 2)) : 1
      out[i] = i < blend ? raw[i] * k + raw[n + i] * Math.sqrt(1 - k * k) : raw[i]
    }
  }
  return buffer
}

function refresh() {
  if (!desk || !master) return
  const awake = soundSettings().on && document.visibilityState === 'visible'
  const { ctx } = desk
  clearTimeout(sleep)
  if (awake) {
    void ctx.resume()
    master.gain.cancelScheduledValues(ctx.currentTime)
    master.gain.setTargetAtTime(1, ctx.currentTime, 0.25)
    wakers.forEach((w) => w(true))
  } else {
    master.gain.cancelScheduledValues(ctx.currentTime)
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.08)
    sleep = window.setTimeout(() => {
      wakers.forEach((w) => w(false))
      void ctx.suspend()
    }, 400)
  }
}

/** Called from every click and key press until the sound is running. */
function unlock() {
  if (!soundSettings().on) return
  if (!desk) {
    if (typeof AudioContext === 'undefined') return stopListening()
    desk = build()
    const d = desk
    starters.forEach((s) => s(d))
    refresh()
  } else if (desk.ctx.state !== 'running' && document.visibilityState === 'visible') refresh()
}
const GESTURES = ['pointerup', 'click', 'keydown'] as const
const stopListening = () => GESTURES.forEach((g) => window.removeEventListener(g, unlock, true))
GESTURES.forEach((g) => window.addEventListener(g, unlock, true))
document.addEventListener('visibilitychange', refresh)

// while the loading screen is up; a visitor who clicks sooner gets it then
if (soundSettings().on && typeof AudioContext !== 'undefined') setTimeout(prepare, 400)

let wasOn = soundSettings().on
onSoundChange(() => {
  levels()
  const { on } = soundSettings()
  if (on === wasOn) return
  wasOn = on
  if (on && !desk) unlock() // switched on by a click, so it may start right away
  else refresh()
})
