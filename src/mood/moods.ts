// The three moods and when they happen. The mood follows the visitor's local
// time; there is no switch for visitors. (?mood=morning|dawn|night in the URL
// previews one, for checking the look while building.)

import { Color, Vector3 } from 'three'

export type MoodName = 'morning' | 'dawn' | 'night'
export const MOOD_NAMES: MoodName[] = ['morning', 'dawn', 'night']

/** Local-time boundaries, in hours. Adjust here. */
export const MOOD_HOURS = { morning: 6, dawn: 16, night: 19 }

export function moodForDate(d: Date): MoodName {
  const h = d.getHours() + d.getMinutes() / 60
  if (h >= MOOD_HOURS.morning && h < MOOD_HOURS.dawn) return 'morning'
  if (h >= MOOD_HOURS.dawn && h < MOOD_HOURS.night) return 'dawn'
  return 'night'
}

export function moodFromUrl(): MoodName | null {
  const m = new URLSearchParams(window.location.search).get('mood')
  return m === 'morning' || m === 'dawn' || m === 'night' ? m : null
}

export type MoodParams = {
  // sky
  skyZenith: Color
  skyMid: Color
  skyHorizon: Color
  sunGlow: Color
  sunGlowStrength: number
  fog: Color
  stars: number
  moon: number
  // the sun by day, the moon by night: direction *toward* it
  sunDir: Vector3
  sunColor: Color
  sunIntensity: number
  hemiSky: Color
  hemiGround: Color
  hemiIntensity: number
  envIntensity: number
  // clouds
  cloudColor: Color
  cloudEmissive: Color
  cloudEmissiveIntensity: number
  cloudShadow: number
  // night life
  fireflies: number
  lamps: number
  fairy: number
  screens: number
  bloom: number
  /** Chimney smoke, 0..1 (evening and night). */
  smoke: number
  /** Extra soft light inside the room only (colour × strength); brightens the daytime room. */
  indoorFill: Color
  /** Scales the room's own soft light (baked or live sky light) indoors; 1 = as baked. */
  indoorGain: number
}

const c = (hex: string) => new Color(hex)
const dir = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize()

export const MOODS: Record<MoodName, MoodParams> = {
  // Bright, slightly cool sun from behind the back wall, to the LEFT of the window.
  morning: {
    skyZenith: c('#4f9ee0'),
    skyMid: c('#8cc3ec'),
    skyHorizon: c('#dcebef'),
    sunGlow: c('#fff2d0'),
    sunGlowStrength: 0.55,
    fog: c('#dcebef'),
    stars: 0,
    moon: 0,
    sunDir: dir(-0.55, 0.52, -0.85),
    sunColor: c('#fff7ec'),
    sunIntensity: 4.1,
    hemiSky: c('#d6ecff'),
    hemiGround: c('#5d8a3a'),
    hemiIntensity: 1.35,
    envIntensity: 0.5,
    cloudColor: c('#ffffff'),
    cloudEmissive: c('#dfe8f5'),
    cloudEmissiveIntensity: 0.35,
    cloudShadow: 0.38,
    fireflies: 0,
    lamps: 0,
    fairy: 0,
    screens: 0.35,
    bloom: 0.3,
    smoke: 0,
    indoorFill: c('#fff2e2').multiplyScalar(2.7),
    indoorGain: 1.17,
  },
  // Low, warm golden-pink sun from behind the back wall, to the RIGHT of the window.
  dawn: {
    skyZenith: c('#5b6fb3'),
    skyMid: c('#e3a0a6'),
    skyHorizon: c('#ffd0a0'),
    sunGlow: c('#ffae6a'),
    sunGlowStrength: 1.1,
    fog: c('#f2c4a4'),
    stars: 0,
    moon: 0,
    sunDir: dir(0.72, 0.3, -0.75),
    sunColor: c('#ffb47c'),
    sunIntensity: 2.5,
    hemiSky: c('#ffc6ae'),
    hemiGround: c('#5d6a34'),
    hemiIntensity: 0.75,
    envIntensity: 0.4,
    cloudColor: c('#ffd8c8'),
    cloudEmissive: c('#ff9c8e'),
    cloudEmissiveIntensity: 0.42,
    cloudShadow: 0.3,
    fireflies: 0.2,
    lamps: 0,
    fairy: 0.4,
    screens: 0.6,
    bloom: 0.45,
    smoke: 0.6,
    indoorFill: c('#ffdcbc').multiplyScalar(1.15), // warm, so the room keeps its golden-hour glow
    indoorGain: 1,
  },
  // Dark blue sky, stars and fireflies; the room lit by its own lamps.
  night: {
    skyZenith: c('#08112a'),
    skyMid: c('#152448'),
    skyHorizon: c('#2b3c63'),
    sunGlow: c('#9fb4ff'),
    sunGlowStrength: 0.12,
    fog: c('#1c2a4a'),
    stars: 1,
    moon: 1,
    sunDir: dir(-0.45, 0.62, -0.65),
    sunColor: c('#9fb6ff'),
    sunIntensity: 0.4,
    hemiSky: c('#3a4f88'),
    hemiGround: c('#0e1913'),
    hemiIntensity: 0.5,
    envIntensity: 0.18,
    cloudColor: c('#55617e'),
    cloudEmissive: c('#18213a'),
    cloudEmissiveIntensity: 0.3,
    cloudShadow: 0.12,
    fireflies: 1,
    lamps: 1,
    fairy: 1,
    screens: 1,
    bloom: 0.85,
    smoke: 0.85,
    indoorFill: c('#d9d6f2').multiplyScalar(0.345), // dim, soft lavender: corners stay readable, lamps still lead
    indoorGain: 1.15,
  },
}

export function cloneParams(p: MoodParams): MoodParams {
  const out = {} as Record<string, unknown>
  for (const [k, v] of Object.entries(p)) out[k] = v instanceof Color || v instanceof Vector3 ? v.clone() : v
  return out as MoodParams
}

/** out = mix(a, b, t), field by field. */
export function lerpParams(out: MoodParams, a: MoodParams, b: MoodParams, t: number) {
  const o = out as unknown as Record<string, unknown>
  const A = a as unknown as Record<string, unknown>
  const B = b as unknown as Record<string, unknown>
  for (const k of Object.keys(A)) {
    const va = A[k]
    const vb = B[k]
    if (va instanceof Color) (o[k] as Color).copy(va).lerp(vb as Color, t)
    else if (va instanceof Vector3) (o[k] as Vector3).copy(va).lerp(vb as Vector3, t).normalize()
    else o[k] = (va as number) + ((vb as number) - (va as number)) * t
  }
}

const RAIN_SKY = c('#8d9bab')
const RAIN_LIGHT = c('#c3cfdd')
/** The rainy version of a mood (cozy mode): grey sky, hardly any sun, the room dimmer with its small lights on. */
export function rainy(out: MoodParams, p: MoodParams): MoodParams {
  lerpParams(out, p, p, 0)
  const day = 1 - p.lamps
  // grey the sky, but no brighter than it was
  for (const k of ['skyZenith', 'skyMid', 'skyHorizon', 'fog', 'cloudColor'] as const) out[k].lerp(RAIN_SKY, 0.72 * day)
  out.cloudEmissive.lerp(RAIN_LIGHT, 0.5 * day).multiplyScalar(0.8)
  out.sunColor.lerp(RAIN_LIGHT, 0.6 * day)
  out.sunGlowStrength *= 0.15
  out.sunIntensity *= 0.22
  out.hemiIntensity *= 0.62
  out.stars *= 0.15
  out.moon *= 0.3
  out.fireflies *= 0.1
  out.indoorGain *= 0.72
  out.indoorFill.multiplyScalar(0.5)
  out.fairy = Math.max(p.fairy, 0.9)
  out.bloom = Math.max(p.bloom, 0.55)
  out.smoke = Math.max(p.smoke, 0.7)
  return out
}
