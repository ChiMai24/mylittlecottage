// The small sounds: every one is made on the spot from a few tones and puffs
// of noise, so there are no recordings to load or credit.

import { audio, type Desk } from './engine'

/** A narrow band of noise is much quieter than a tone of the same strength. */
const PUFF_LIFT = 2.8

type Tone = { at?: number; to?: number; dur: number; gain: number; type?: OscillatorType; attack?: number }
type Puff = { at?: number; to?: number; dur: number; gain: number; filter?: BiquadFilterType; q?: number; attack?: number }

export function tone(d: Desk, freq: number, { at = 0, to, dur, gain, type = 'sine', attack = 0.005 }: Tone, out: AudioNode = d.sfx) {
  const t = d.ctx.currentTime + at
  const o = d.ctx.createOscillator()
  const g = d.ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  shape(g, t, gain, attack, dur)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + dur + 0.03)
}

export function puff(d: Desk, freq: number, { at = 0, to, dur, gain, filter = 'bandpass', q = 1, attack = 0.01 }: Puff, out: AudioNode = d.sfx) {
  const t = d.ctx.currentTime + at
  const s = d.ctx.createBufferSource()
  const f = d.ctx.createBiquadFilter()
  const g = d.ctx.createGain()
  s.buffer = d.noise
  f.type = filter
  f.Q.value = q
  f.frequency.setValueAtTime(freq, t)
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur)
  shape(g, t, gain * PUFF_LIFT, attack, dur)
  s.connect(f).connect(g).connect(out)
  s.start(t, Math.random() * (d.noise.duration - dur - 0.1), dur + 0.05)
}

function shape(g: GainNode, t: number, gain: number, attack: number, dur: number) {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + Math.min(attack, dur * 0.6))
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
}

const vary = (amount: number) => 1 + (Math.random() - 0.5) * 2 * amount
/** Notes from the music's own key (G major), so chimes never fight it. */
const CHIME = [783.99, 987.77, 1174.66, 1567.98, 1975.53, 2349.32]

const SOUNDS = {
  /** A soft pop: something was clicked. */
  pop: (d: Desk) => {
    const f = 420 * vary(0.06)
    tone(d, f, { to: f * 1.7, dur: 0.09, gain: 0.22 })
  },
  /** The page's own buttons: barely there. */
  tap: (d: Desk) => {
    tone(d, 640 * vary(0.04), { to: 520, dur: 0.045, gain: 0.07 })
  },
  page: (d: Desk) => {
    puff(d, 1500, { to: 4200, dur: 0.22, gain: 0.5, q: 0.7, attack: 0.09 })
    puff(d, 3600, { at: 0.16, to: 1200, dur: 0.16, gain: 0.35, q: 0.8 })
  },
  paper: (d: Desk) => {
    for (let i = 0; i < 5; i++) puff(d, 2600 * vary(0.4), { at: i * 0.045 * vary(0.3), dur: 0.07 * vary(0.4), gain: 0.36 * vary(0.4), q: 1.2 })
  },
  /** Plush toys: a rubbery squeak in and out. */
  squeak: (d: Desk, size = 1) => {
    const f = (880 / size) * vary(0.05)
    tone(d, f, { to: f * 1.5, dur: 0.11, gain: 0.09, type: 'triangle', attack: 0.02 })
    tone(d, f * 1.42, { at: 0.17, to: f * 0.92, dur: 0.16, gain: 0.07, type: 'triangle', attack: 0.03 })
    puff(d, 700, { dur: 0.16, gain: 0.1, filter: 'lowpass' })
  },
  sparkle: (d: Desk) => {
    ;[0, 2, 1, 3, 4, 5].forEach((n, i) => tone(d, CHIME[n], { at: i * 0.075, dur: 0.6, gain: 0.05 }))
  },
  /** Sinking into the bean bag. */
  sink: (d: Desk) => {
    puff(d, 900, { to: 250, dur: 0.6, gain: 0.25, filter: 'lowpass', attack: 0.12 })
  },
  switch: (d: Desk) => {
    puff(d, 2400, { dur: 0.03, gain: 0.5, q: 2, attack: 0.002 })
    puff(d, 1500, { at: 0.055, dur: 0.035, gain: 0.35, q: 2, attack: 0.002 })
  },
  pencil: (d: Desk) => {
    for (let i = 0; i < 3; i++) puff(d, 3400 * vary(0.2), { at: i * 0.06, dur: 0.055, gain: 0.4 * vary(0.3), q: 1.6, attack: 0.02 })
  },
  erase: (d: Desk) => {
    for (let i = 0; i < 3; i++) puff(d, 1100 * vary(0.15), { at: i * 0.075, dur: 0.07, gain: 0.35, q: 1.2, attack: 0.03 })
  },
  /** Not right yet: gentle, never a buzzer. */
  notYet: (d: Desk) => {
    tone(d, 392, { dur: 0.22, gain: 0.09, type: 'triangle' })
    tone(d, 329.63, { at: 0.14, dur: 0.32, gain: 0.09, type: 'triangle' })
  },
  win: (d: Desk) => {
    ;[392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
      tone(d, f, { at: i * 0.11, dur: 0.9, gain: 0.1, type: 'triangle' })
      tone(d, f * 2, { at: i * 0.11, dur: 0.6, gain: 0.04 })
    })
  },
  /** A jigsaw piece clicking home. */
  place: (d: Desk) => {
    tone(d, 260, { to: 190, dur: 0.06, gain: 0.22 })
    puff(d, 2000, { dur: 0.04, gain: 0.2, q: 1.5, attack: 0.002 })
  },
  shutter: (d: Desk) => {
    puff(d, 3000, { dur: 0.035, gain: 0.5, q: 0.8, attack: 0.002 })
    puff(d, 1700, { at: 0.09, dur: 0.06, gain: 0.45, q: 0.8, attack: 0.002 })
    puff(d, 900, { at: 0.17, to: 1500, dur: 0.22, gain: 0.16, q: 3, attack: 0.05 })
  },
  /** A flower stem. */
  pick: (d: Desk) => {
    puff(d, 1800, { dur: 0.05, gain: 0.45, q: 1.5, attack: 0.003 })
    tone(d, 587.33, { at: 0.03, to: 880, dur: 0.14, gain: 0.1 })
  },
  ladybug: (d: Desk) => {
    ;[1, 2, 3].forEach((n, i) => tone(d, CHIME[n], { at: i * 0.09, dur: 0.4, gain: 0.07, type: 'triangle' }))
    for (let i = 0; i < 9; i++) puff(d, 500, { at: 0.15 + i * 0.035, dur: 0.03, gain: 0.2, q: 2 })
  },
  flutter: (d: Desk) => {
    for (let i = 0; i < 16; i++) puff(d, 1000 * vary(0.3), { at: 0.35 + i * 0.075 * vary(0.12), dur: 0.055, gain: 0.3 * (1 - i / 18), q: 0.9, attack: 0.02 })
  },
  /** The brain's barbell. `at` waits for the poster's own animation. */
  lift: (d: Desk) => {
    puff(d, 350, { at: 0.95, to: 1300, dur: 0.42, gain: 0.35, attack: 0.2 })
    for (const f of [1244, 1865, 2960]) tone(d, f, { at: 1.38, dur: 0.35, gain: 0.03, type: 'triangle' })
    tone(d, 150, { at: 2.75, to: 90, dur: 0.14, gain: 0.25 })
  },
  door: (d: Desk) => {
    puff(d, 1400, { dur: 0.04, gain: 0.5, q: 2, attack: 0.003 })
    tone(d, 190, { at: 0.12, to: 265, dur: 0.5, gain: 0.03, type: 'sawtooth', attack: 0.2 })
    puff(d, 420, { at: 0.12, to: 700, dur: 0.6, gain: 0.25, q: 2, attack: 0.25 })
  },
}
export type SoundId = keyof typeof SOUNDS

export function playSound(id: SoundId, size?: number) {
  const d = audio()
  if (d) SOUNDS[id](d, size)
}

// every ordinary button taps; keys with their own sound sit inside [data-quiet]
document.addEventListener('click', (e) => {
  const button = e.target instanceof Element && e.target.closest('button')
  if (button && !button.closest('[data-quiet]')) playSound('tap')
})
