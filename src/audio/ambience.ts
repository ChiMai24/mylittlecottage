// The outdoors, made live from noise and tones: wind in the grass, birds by
// day, crickets and frogs at night, the pond lapping, and cozy mode's rain.
// Things with a place (birds, crickets, the pond) are heard from there, and it
// all goes softer and duller when the camera is inside the room.

import { Vector3, type Camera } from 'three'
import { POND } from '../meadow/field'
import { mood } from '../mood/store'
import { audio, onPrepare, onStart, type Desk } from './engine'
import { puff, tone } from './sfx'

type Spot = { input: GainNode; panner: PannerNode }
type Parts = {
  walls: BiquadFilterNode
  outside: GainNode
  wind: { gain: GainNode; filter: BiquadFilterNode }
  grass: GainNode
  water: GainNode
  crickets: { gate: GainNode; loudness: number }[]
  rain: GainNode
  patter: GainNode
  birdSpots: Spot[]
  pond: Spot
}
let parts: Parts | null = null

function place(d: Desk, x: number, y: number, z: number, near: number, out: AudioNode): Spot {
  const panner = d.ctx.createPanner()
  panner.panningModel = 'equalpower'
  panner.distanceModel = 'inverse'
  panner.refDistance = near
  panner.rolloffFactor = 1.1
  panner.positionX.value = x
  panner.positionY.value = y
  panner.positionZ.value = z
  const input = d.ctx.createGain()
  input.connect(panner).connect(out)
  return { input, panner }
}

function loop(d: Desk, buffer: AudioBuffer, rate = 1) {
  const s = d.ctx.createBufferSource()
  s.buffer = buffer
  s.loop = true
  s.playbackRate.value = rate
  s.start(0, Math.random() * buffer.duration)
  return s
}
function filter(d: Desk, type: BiquadFilterType, freq: number, q = 0.7) {
  const f = d.ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  return f
}
const quiet = (d: Desk) => {
  const g = d.ctx.createGain()
  g.gain.value = 0
  return g
}

/** A cricket: trills of four quick pulses, with uneven rests. */
function cricketSong(ctx: AudioContext) {
  const seconds = 5.2
  const b = ctx.createBuffer(1, seconds * ctx.sampleRate, ctx.sampleRate)
  const x = b.getChannelData(0)
  for (let t = 0.1; t < seconds - 0.3; t += 0.42 + Math.random() * 0.35)
    for (let p = 0; p < 4; p++) {
      const from = Math.floor((t + p * 0.028) * ctx.sampleRate)
      const n = Math.floor(0.02 * ctx.sampleRate)
      for (let i = 0; i < n; i++) x[from + i] += Math.sin((2 * Math.PI * 4150 * i) / ctx.sampleRate) * Math.sin((Math.PI * i) / n) ** 2 * (0.6 + p * 0.13)
    }
  return b
}

/** Raindrops on the roof and the window sill. */
function patterSound(ctx: AudioContext) {
  const seconds = 7
  const b = ctx.createBuffer(2, seconds * ctx.sampleRate, ctx.sampleRate)
  for (let k = 0; k < 420; k++) {
    const from = Math.floor(Math.random() * (seconds - 0.1) * ctx.sampleRate)
    const f = 500 + Math.random() ** 2 * 2600
    const a = 0.05 + Math.random() ** 4 * 0.5
    const pan = Math.random()
    const decay = (0.004 + Math.random() * 0.012) * ctx.sampleRate
    for (let c = 0; c < 2; c++) {
      const x = b.getChannelData(c)
      const g = a * Math.sqrt(c ? pan : 1 - pan)
      for (let i = 0; i < decay * 6; i++) x[from + i] += g * Math.sin((2 * Math.PI * f * i) / ctx.sampleRate) * Math.exp(-i / decay) * Math.min(1, i / 30)
    }
  }
  return b
}

let song: AudioBuffer
let drops: AudioBuffer
onPrepare((ctx) => {
  song = cricketSong(ctx)
  drops = patterSound(ctx)
})

onStart((d) => {
  const outside = d.ctx.createGain()
  const walls = filter(d, 'lowpass', 16000, 0.3)
  outside.connect(walls).connect(d.ambience)

  const wind = { gain: quiet(d), filter: filter(d, 'lowpass', 420, 0.4) }
  loop(d, d.noise, 0.7).connect(wind.filter).connect(wind.gain).connect(outside)
  const grass = quiet(d)
  loop(d, d.noise).connect(filter(d, 'bandpass', 3000, 0.5)).connect(grass).connect(outside)

  const pond = place(d, POND.x, 0, POND.z, 2.2, outside)
  const water = quiet(d)
  loop(d, d.noise, 0.8).connect(filter(d, 'bandpass', 620, 0.9)).connect(water).connect(pond.input)

  // each cricket goes through its own gate, all opened together at night
  const crickets = [
    [3.8, 5.2, 1, 0.5],
    [-4.5, -3.5, 0.93, 0.4],
    [7.5, -2, 1.07, 0.35],
  ].map(([x, z, rate, loudness]) => {
    const spot = place(d, x, 0.1, z, 3, outside)
    const gate = quiet(d)
    loop(d, song, rate).connect(gate).connect(spot.input)
    return { gate, loudness }
  })

  const rain = quiet(d)
  loop(d, d.noise).connect(filter(d, 'highpass', 500)).connect(filter(d, 'lowpass', 5200, 0.3)).connect(rain).connect(d.ambience)
  const patter = quiet(d)
  loop(d, drops).connect(patter).connect(d.ambience)

  const birdSpots = [
    [9, 4, 6],
    [-10, 5, 9],
    [6, 5, -11],
    [-8, 4, -7],
  ].map(([x, y, z]) => place(d, x, y, z, 7, outside))
  parts = { walls, outside, wind, grass, water, crickets, rain, patter, birdSpots, pond }
})

/** Three made-up birds, each with its own way of singing. */
const BIRDS: ((d: Desk, out: AudioNode) => void)[] = [
  // two falling whistles
  (d, out) => {
    const f = 3300 + Math.random() * 500
    tone(d, f, { to: f * 0.96, dur: 0.24, gain: 0.1, attack: 0.05 }, out)
    tone(d, f * 0.8, { at: 0.32, to: f * 0.76, dur: 0.36, gain: 0.1, attack: 0.06 }, out)
  },
  // a run of quick chirps
  (d, out) => {
    const f = 4200 + Math.random() * 700
    const n = 3 + Math.floor(Math.random() * 5)
    for (let i = 0; i < n; i++) tone(d, f * 0.85, { at: i * 0.12, to: f * 1.2, dur: 0.07, gain: 0.07, attack: 0.02 }, out)
  },
  // a little warble
  (d, out) => {
    let f = 2700 + Math.random() * 400
    for (let i = 0; i < 6; i++) {
      const to = 2500 + Math.random() * 1500
      tone(d, f, { at: i * 0.105, to, dur: 0.11, gain: 0.07, attack: 0.03 }, out)
      f = to
    }
  },
]

function croak(d: Desk, out: AudioNode) {
  const f = 105 + Math.random() * 45
  const times = 1 + Math.floor(Math.random() * 3)
  for (let k = 0; k < times; k++)
    for (let i = 0; i < 9; i++) {
      const at = k * 0.55 + i * 0.026
      tone(d, f * 5, { at, dur: 0.03, gain: 0.07 * Math.sin(((i + 1) / 10) * Math.PI) + 0.005, attack: 0.004 }, out)
      tone(d, f * 9, { at, dur: 0.024, gain: 0.03 * Math.sin(((i + 1) / 10) * Math.PI) + 0.003, attack: 0.004 }, out)
    }
}

const forward = new Vector3()
const at = { bird: 1.5, frog: 4, plop: 3 }
let clock = 0
let since = 0
let inside = 0

/** Called every frame; does its work about 20 times a second. */
export function stepAmbience(camera: Camera, dt: number) {
  const d = audio()
  if (!d || !parts || (since += dt) < 0.05) return
  const step = Math.min(since, 0.2)
  since = 0
  clock += step
  const now = d.ctx.currentTime
  const { x, y, z } = camera.position

  // the visitor's ears are the camera
  const l = d.ctx.listener
  camera.getWorldDirection(forward)
  if (l.positionX) {
    const go = (p: AudioParam, v: number) => p.setTargetAtTime(v, now, 0.04)
    go(l.positionX, x)
    go(l.positionY, y)
    go(l.positionZ, z)
    go(l.forwardX, forward.x)
    go(l.forwardY, forward.y)
    go(l.forwardZ, forward.z)
  } else {
    l.setPosition(x, y, z)
    l.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0)
  }

  const indoors = Math.abs(x) < 1.45 && z > -2.35 && z < 2.6 && y < 3.2 ? 1 : 0
  inside += (indoors - inside) * Math.min(1, step * 3)
  const night = mood.name === 'night' ? 1 : 0
  const dry = 1 - mood.rain
  const set = (p: AudioParam, v: number, smooth = 0.3) => p.setTargetAtTime(v, now, smooth)
  set(parts.walls.frequency, 16000 * (1100 / 16000) ** inside, 0.15)
  set(parts.outside.gain, 1 - 0.5 * inside, 0.15)

  // gusts: a few slow waves that never line up
  const gust = 0.5 + 0.28 * Math.sin(clock * 0.31) + 0.22 * Math.sin(clock * 0.83 + 1.7)
  set(parts.wind.gain.gain, 0.16 + 0.24 * gust)
  set(parts.wind.filter.frequency, 260 + 320 * gust)
  set(parts.grass.gain, (0.012 + 0.03 * gust * gust) * (night ? 0.6 : 1))
  set(parts.water.gain, 0.32 + 0.16 * Math.sin(clock * 1.9) * Math.sin(clock * 0.7))
  for (const c of parts.crickets) set(c.gate.gain, night * dry * 0.16 * c.loudness)
  set(parts.rain.gain, mood.rain * (0.36 - 0.1 * inside))
  set(parts.patter.gain, mood.rain * 0.4)

  if ((at.bird -= step) < 0) {
    at.bird = (mood.name === 'dawn' ? 5 : 2.5) + Math.random() * 6
    if (!night && dry > 0.6) BIRDS[Math.floor(Math.random() * BIRDS.length)](d, parts.birdSpots[Math.floor(Math.random() * parts.birdSpots.length)].input)
  }
  if ((at.frog -= step) < 0) {
    at.frog = 5 + Math.random() * 9
    if (night && dry > 0.6) croak(d, parts.pond.input)
  }
  if ((at.plop -= step) < 0) {
    at.plop = 3 + Math.random() * 7
    const f = 420 + Math.random() * 300
    tone(d, f, { to: f * 2.1, dur: 0.09, gain: 0.12 }, parts.pond.input)
    puff(d, 1200, { dur: 0.12, gain: 0.04 }, parts.pond.input)
  }
}
