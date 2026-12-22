// The music: two decks, like a DJ's. A new piece fades in on one while the old
// one fades out on the other. A piece that ends rests a few seconds, then plays
// again. Each file is only fetched when its turn comes.

import { PAUSE_BETWEEN, TRACKS, type TrackId } from '../config/music'
import { audio, onStart, onWake, type Desk } from './engine'

const FADE = 2.6
/** A moment of silence. Phones only let a player start later on by itself if it has played during a tap. */
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA=='

type Deck = { el: HTMLAudioElement; gain: GainNode; track: TrackId | null; stop: number }
let decks: Deck[] = []
let live = 0
let wanted: TrackId = 'morning'
let volume = 1
let rest = 0
let awake = false

const play = (d: Deck) => void d.el.play().catch(() => {}) // a missing file or a blocked start: the room is just quiet

function deck(d: Desk): Deck {
  const el = new Audio(SILENCE)
  el.preload = 'auto'
  const gain = d.ctx.createGain()
  gain.gain.value = 0
  d.ctx.createMediaElementSource(el).connect(gain).connect(d.music)
  const made: Deck = { el, gain, track: null, stop: 0 }
  play(made)
  el.addEventListener('ended', () => {
    if (!made.track || made !== decks[live]) return
    clearTimeout(rest)
    rest = window.setTimeout(() => awake && made === decks[live] && play(made), PAUSE_BETWEEN * 1000)
  })
  return made
}

const fade = (d: Deck, to: number, seconds: number) => {
  const g = d.gain.gain
  const now = d.gain.context.currentTime
  g.cancelScheduledValues(now)
  g.setTargetAtTime(to, now, seconds / 3)
}

function start(track: TrackId) {
  const old = decks[live]
  if (old.track === track) return
  clearTimeout(rest)
  if (old.track) {
    fade(old, 0, FADE)
    clearTimeout(old.stop)
    old.stop = window.setTimeout(() => old.el.pause(), FADE * 1700)
    live = 1 - live
  }
  const next = decks[live]
  clearTimeout(next.stop)
  if (next.track !== track) {
    next.gain.gain.cancelScheduledValues(0)
    next.gain.gain.value = 0
    next.track = track
    next.el.src = `/audio/music/${TRACKS[track].file}`
  } else if (next.el.ended) next.el.currentTime = 0
  play(next)
  fade(next, TRACKS[track].volume * volume, old.track ? FADE : 1.5)
}

/** Ask for a piece, `level` times its usual volume. Cheap to call every frame. */
export function playMusic(track: TrackId, level = 1) {
  if (track === wanted && level === volume) return
  wanted = track
  volume = level
  if (!decks.length || !awake) return
  if (decks[live].track === track) fade(decks[live], TRACKS[track].volume * level, FADE)
  else start(track)
}

onStart((d) => {
  decks = [deck(d), deck(d)]
  awake = true
  start(wanted)
})
onWake((on) => {
  if (on === awake || !decks.length) return
  awake = on
  if (!on) {
    clearTimeout(rest)
    decks.forEach((d) => d.el.pause())
  } else if (decks[live].track === wanted) play(decks[live])
  else start(wanted)
})

/** For tests: what's on the decks. */
export const musicState = () => ({
  running: !!audio(),
  live: decks[live]?.track ?? null,
  decks: decks.map((d) => ({ track: d.track, gain: +d.gain.gain.value.toFixed(3), at: +d.el.currentTime.toFixed(1), paused: d.el.paused })),
})
