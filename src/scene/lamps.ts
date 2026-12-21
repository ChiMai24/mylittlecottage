// The room's lamps: where they are, what glows, and the three whose colour
// visitors can change at night (the floor lamp's two heads and the green
// table lamp). Chosen colours are remembered in the browser.

import { useSyncExternalStore } from 'react'
import { Color, Vector3 } from 'three'
import type { GlowRegion } from './roomMaterials'

export type LampId = 'floorUp' | 'floorReading' | 'green'

export const LAMP_LABELS: Record<LampId, string> = {
  floorUp: 'Floor lamp · uplight',
  floorReading: 'Floor lamp · reading light',
  green: 'Green table lamp',
}

/** Default warm white. */
export const WARM_WHITE = '#ffd6a0'

/** Bulb positions (metres, room coordinates), from scene-manifest.json → lights. */
export const LAMP_POS = {
  floorUp: new Vector3(1.173, 1.868, -0.858),
  floorReading: new Vector3(1.08, 1.542, -0.46),
  green: new Vector3(-0.084, 1.109, -2.031),
  tulip: new Vector3(1.098, 0.588, 0.978),
  wallLight: new Vector3(-1.3, 2.01, -1.337),
}

/** The reading head points at the butterfly poster on the right wall. */
export const READING_TARGET = new Vector3(1.34, 1.67, 0.12)

// ---------------------------------------------------------------- colour store

const KEY = 'chi-room:lamp-colours'
const listeners = new Set<() => void>()

function load(): Record<LampId, string> {
  const base = { floorUp: WARM_WHITE, floorReading: WARM_WHITE, green: WARM_WHITE }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<LampId, string>>
    for (const id of Object.keys(base) as LampId[]) if (typeof saved[id] === 'string') base[id] = saved[id]!
  } catch {
    /* ignore a broken saved value */
  }
  return base
}

let colours = load()

export const lampColour = (id: LampId) => colours[id]

export function setLampColour(id: LampId, hex: string) {
  colours = { ...colours, [id]: hex }
  localStorage.setItem(KEY, JSON.stringify(colours))
  listeners.forEach((l) => l())
}

/** One colour for all three lamps (the colour wheel sets them together). */
export function setAllLampColours(hex: string) {
  colours = { floorUp: hex, floorReading: hex, green: hex }
  localStorage.setItem(KEY, JSON.stringify(colours))
  listeners.forEach((l) => l())
}

export function useLampColours() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => colours,
  )
}

// ---------------------------------------------------------- brightness store

/** Five brightness steps, dimmest to brightest; the middle one is the default. */
export const BRIGHTNESS_STEPS = [0.4, 0.7, 1, 1.35, 1.75] as const
export const DEFAULT_BRIGHTNESS = 2
const BRIGHTNESS_KEY = 'chi-room:lamp-brightness'
const brightnessListeners = new Set<() => void>()

function loadBrightness() {
  const n = Number(localStorage.getItem(BRIGHTNESS_KEY))
  return Number.isInteger(n) && n >= 0 && n < BRIGHTNESS_STEPS.length && localStorage.getItem(BRIGHTNESS_KEY) !== null ? n : DEFAULT_BRIGHTNESS
}

let brightness = loadBrightness()

/** The current step (0 = dimmest … 4 = brightest). */
export const lampBrightnessStep = () => brightness
/** Multiplier for the three lamps, their shades and the night fill. */
export const lampBrightness = () => BRIGHTNESS_STEPS[brightness]

export function setLampBrightness(step: number) {
  brightness = Math.min(Math.max(Math.round(step), 0), BRIGHTNESS_STEPS.length - 1)
  localStorage.setItem(BRIGHTNESS_KEY, String(brightness))
  brightnessListeners.forEach((l) => l())
}

export function useLampBrightness() {
  return useSyncExternalStore(
    (cb) => {
      brightnessListeners.add(cb)
      return () => brightnessListeners.delete(cb)
    },
    () => brightness,
  )
}

// ---------------------------------------------------------------- shade glow

const glow = (cx: number, cz: number, r: number, yMin: number, yMax: number): GlowRegion => ({
  cx,
  cz,
  r,
  yMin,
  yMax,
  color: { value: new Color(0, 0, 0) },
})

/**
 * Where each lamp's shade is, so only the shade glows (the shades are part of
 * larger meshes). Measured from the source models.
 */
export const SHADE_GLOW = {
  // FloorLamp_Mesh0 holds just the two shades: the uplight bowl above ~1.70 m, the reading head below
  floorUp: glow(1.173, -0.858, 0.6, 1.7, 1.95),
  floorReading: glow(1.08, -0.46, 0.6, 1.4, 1.7),
  // GreenTableLamp_Mesh: drum shade r ≈ 0.153 from y 0.98 to 1.23, above a thin neck
  green: glow(-0.085, -2.031, 0.165, 0.975, 1.235),
  // TulipLamp: the glass tulips at the top
  tulip: glow(1.099, 0.974, 0.12, 0.5, 0.66),
}
