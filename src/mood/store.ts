// The live mood: which mood we're in, and the blended parameters every scene
// component reads each frame. Changing mood cross-fades over FADE_SECONDS.

import { useSyncExternalStore } from 'react'
import { cloneParams, lerpParams, moodFromUrl, MOODS, rainy, type MoodName, type MoodParams } from './moods'

export const FADE_SECONDS = 2

type MoodState = {
  name: MoodName
  from: MoodParams
  to: MoodParams
  /** 0..1 progress of the current fade (1 = settled). */
  t: number
  /** Eased blend of from → to, before any rain. */
  base: MoodParams
  /** What the scene shows: `base`, plus the rain of cozy mode. Updated by <MoodDriver />. */
  current: MoodParams
  /** 0 = dry, 1 = the rainy, dimmed version of the mood (cozy mode). */
  rain: number
  /** Previous and current mood names, for lightmap cross-fades. */
  fromName: MoodName
  /** True on frames where `current` changed (fading). Static work (shadow maps, env map) redraws then. */
  changing: boolean
}

export const mood: MoodState = {
  name: 'morning',
  fromName: 'morning',
  from: MOODS.morning,
  to: MOODS.morning,
  t: 1,
  base: cloneParams(MOODS.morning),
  current: cloneParams(MOODS.morning),
  rain: 0,
  changing: true,
}

const listeners = new Set<() => void>()
/** Frames to keep `changing` true after an instant switch, so static work catches up. */
let settleFrames = 2

export function setMood(name: MoodName, instant = false) {
  if (name === mood.name && mood.t >= 1 && !instant) return
  // start the fade from wherever the blend currently is
  mood.from = cloneParams(mood.base)
  mood.fromName = mood.name
  mood.to = MOODS[name]
  mood.name = name
  mood.t = instant ? 1 : 0
  if (instant) {
    mood.fromName = name
    lerpParams(mood.base, mood.to, mood.to, 1)
    blendRain()
  }
  mood.changing = true
  settleFrames = 2
  listeners.forEach((l) => l())
}

let raining = false
const RAIN_SECONDS = 2.5
/** Cozy mode's weather: rain outside and dimmer light, faded in and out. */
export const setRain = (on: boolean) => {
  raining = on
}
const wet = cloneParams(MOODS.morning)
function blendRain() {
  const r = mood.rain
  lerpParams(mood.current, mood.base, rainy(wet, mood.base), r * r * (3 - 2 * r))
}

/** Advance the fade. Called once per frame by <MoodDriver />. */
export function stepMood(dt: number) {
  const goal = raining ? 1 : 0
  if (mood.rain !== goal) {
    const step = dt / RAIN_SECONDS
    mood.rain = goal > mood.rain ? Math.min(1, mood.rain + step) : Math.max(0, mood.rain - step)
    settleFrames = 2
    if (mood.t >= 1) blendRain()
  }
  if (mood.t >= 1) {
    mood.changing = settleFrames > 0
    if (settleFrames > 0) settleFrames--
    return
  }
  mood.t = Math.min(1, mood.t + dt / FADE_SECONDS)
  const e = mood.t * mood.t * (3 - 2 * mood.t)
  lerpParams(mood.base, mood.from, mood.to, e)
  blendRain()
  mood.changing = true
}

/** Eased fade progress, 0..1. */
export const moodEase = () => mood.t * mood.t * (3 - 2 * mood.t)

/** A mood the visitor picked by hand (or ?mood= in the URL), or null to follow their local time. */
let pinned: MoodName | null = moodFromUrl()
export const pinnedMood = () => pinned

/** Pick a mood by hand (fades to it), or pass null to go back to following the clock. */
export function pinMood(name: MoodName | null) {
  pinned = name
  if (name) setMood(name)
  else listeners.forEach((l) => l()) // MoodDriver catches up with the clock
}

/** React hook: the hand-picked mood, or null when following the clock. */
export function usePinnedMood(): MoodName | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => pinned,
  )
}

/** React hook for UI that depends on the mood name (not per-frame values). */
export function useMoodName(): MoodName {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => mood.name,
  )
}
