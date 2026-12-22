// The meadow's shape, shared by every piece that needs to sit on it:
// terrain height, the pond outline, the dirt path and the room's footprint.
// Room coordinates: metres, +Y up, room open toward +Z, floor top at y = 0.

import { CatmullRomCurve3, Vector3 } from 'three'
import { fbm, lerp, noise2, smoothstep } from './noise'

/** Meadow ground level right around the room. The room's own plinth bottom is at y = -0.32. */
export const GROUND_Y = -0.46

/** Stone base under the room, and the two steps up to its open front. */
export const BASE = { x: 1.86, zBack: -2.76, zFront: 2.62, top: -0.3, bottom: GROUND_Y - 0.35 }
export const STEPS = { x: 0.78, zStart: 2.4, depth: 0.36 }

// ---------------------------------------------------------------- pond
export const POND = { x: -6.4, z: 3.4, r: 2.7 }
export const WATER_Y = GROUND_Y - 0.17

/** Signed distance to the pond's edge in metres: negative inside the water. */
export function pondSdf(x: number, z: number) {
  const dx = (x - POND.x) * 0.78
  const dz = z - POND.z
  const a = Math.atan2(dz, dx)
  const r = POND.r * (1 + 0.16 * Math.sin(a * 3 + 0.7) + 0.08 * Math.sin(a * 5 + 2.1))
  return Math.hypot(dx, dz) - r
}

/** Chi's chair on the far bank: the middle of its seat, and the way it faces (0 = +Z, over the water). */
export const POND_CHAIR = { x: -6.05, z: -0.7, heading: 0.06 }

// ---------------------------------------------------------------- path
// A worn dirt path from the room's open front, curving out across the meadow.
export const PATH_CURVE = new CatmullRomCurve3(
  [
    [0, STEPS.zStart + STEPS.depth * 2 - 0.05],
    [0.15, 4.6],
    [1.2, 7.2],
    [0.6, 10.4],
    [2.4, 14.2],
    [5.2, 18.6],
    [5.8, 24],
    [9.5, 31],
    [12, 40],
    [17, 52],
  ].map(([x, z]) => new Vector3(x, 0, z)),
  false,
  'centripetal',
)
const PATH_PTS = PATH_CURVE.getSpacedPoints(360).map((p) => [p.x, p.z] as const)

/** Path half-width at parameter t (0 at the room, 1 far away). */
export const pathHalfWidth = (t: number) => lerp(0.5, 0.3, smoothstep(0, 0.6, t))

/** Distance from (x, z) to the path's centre line, and where along it (t in 0..1). */
export function pathDistance(x: number, z: number) {
  let best = Infinity
  let bestT = 0
  const n = PATH_PTS.length - 1
  for (let i = 0; i < n; i++) {
    const [ax, az] = PATH_PTS[i]
    const [bx, bz] = PATH_PTS[i + 1]
    const vx = bx - ax
    const vz = bz - az
    const len2 = vx * vx + vz * vz
    let u = ((x - ax) * vx + (z - az) * vz) / len2
    u = u < 0 ? 0 : u > 1 ? 1 : u
    const px = ax + vx * u - x
    const pz = az + vz * u - z
    const d2 = px * px + pz * pz
    if (d2 < best) {
      best = d2
      bestT = (i + u) / n
    }
  }
  return { d: Math.sqrt(best), t: bestT }
}

/** How much of the path covers (x, z): 1 on the dirt, 0 on grass. */
export function pathMask(x: number, z: number) {
  if (z < STEPS.zStart - 0.5 || z > 56 || x < -4 || x > 22) return 0
  const { d, t } = pathDistance(x, z)
  const w = pathHalfWidth(t)
  return 1 - smoothstep(w * 0.75, w * 1.1, d)
}

// ---------------------------------------------------------------- room footprint
/** True if (x, z) is under the room's stone base or steps (plus a margin). */
export function inFootprint(x: number, z: number, margin = 0) {
  if (Math.abs(x) < BASE.x + margin && z > BASE.zBack - margin && z < BASE.zFront + margin) return true
  if (Math.abs(x) < STEPS.x + margin && z > STEPS.zStart - margin && z < STEPS.zStart + STEPS.depth * 2 + margin)
    return true
  return false
}

// ---------------------------------------------------------------- height
/**
 * Terrain height. Flat around the room, rolling further out, rising into a
 * hillside behind the room, with low-poly mountains far off on the horizon.
 */
export function heightAt(x: number, z: number) {
  const d = Math.hypot(x, z * 0.85)
  let h = GROUND_Y

  // gentle rolling ground
  h += (fbm(x * 0.045 + 3.1, z * 0.045 - 1.7, 4) - 0.5) * 2.4 * smoothstep(5, 16, d)

  // the big hillside behind the room (toward -Z), tilting a little to one side
  const back = Math.max(0, -z - 8 + x * 0.1)
  h += 11 * smoothstep(0, 70, back) * (0.75 + 0.5 * fbm(x * 0.02, z * 0.02, 2))

  // low hills framing the sides and the far front
  h += smoothstep(14, 45, Math.abs(x)) * 5 * fbm(x * 0.03 + 9, z * 0.03, 3)
  h += smoothstep(28, 60, z) * 7 * fbm(x * 0.025, z * 0.025 + 5, 3)

  // distant mountains on the horizon
  const far = smoothstep(110, 240, d)
  if (far > 0) {
    const ridge = 1 - Math.abs(fbm(x * 0.012 + 40, z * 0.012 - 7, 4) * 2 - 1)
    h += far * (5 + ridge * ridge * 24)
  }

  // small lumps near the room, for low-poly charm
  h += (noise2(x * 0.7, z * 0.7) - 0.5) * 0.14 * smoothstep(2.5, 4.5, d)

  // pond bowl
  const ps = pondSdf(x, z)
  if (ps < 1.4) {
    const t = smoothstep(1.2, -0.35, ps)
    const bed = WATER_Y - 0.1 - 0.55 * smoothstep(-0.2, -1.8, ps)
    h = lerp(h, bed, t)
  }

  // settle the ground flat under the room
  const foot = Math.max(Math.abs(x) - BASE.x, 0) + Math.max(BASE.zBack - z, z - (BASE.zFront + 0.8), 0)
  h = lerp(GROUND_Y - 0.02, h, smoothstep(0, 1.4, foot))

  return h
}
