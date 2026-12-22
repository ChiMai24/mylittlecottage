// Flower drifts: soft streaks of one colour across the meadow. Near the room
// they become real flower instances; far away they are painted into the
// terrain colours so distant slopes still look full of flowers.

import { Color } from 'three'
import { inFootprint, pathMask, POND_CHAIR, pondSdf } from './field'
import { mulberry32 } from './noise'

export const FLOWER_COLOURS = {
  pink: ['#f28fc0', '#ee7fb6', '#f7a8d0'],
  yellow: ['#f6d84a', '#f3c93a', '#fae27a'],
  white: ['#fbf8ee', '#f2efe6', '#ffffff'],
  red: ['#e8484f', '#f0605a', '#d93a4a'],
  lilac: ['#b79ae6', '#a487de', '#c7b0ef'],
  orange: ['#f59a48', '#f7b25c'],
} as const
export type FlowerKind = keyof typeof FLOWER_COLOURS

const KIND_WEIGHTS: [FlowerKind, number][] = [
  ['pink', 0.32],
  ['yellow', 0.22],
  ['white', 0.18],
  ['lilac', 0.13],
  ['red', 0.09],
  ['orange', 0.06],
]

export type Drift = {
  x: number
  z: number
  rx: number // half-length along the streak
  rz: number // half-width across it
  cos: number
  sin: number
  kind: FlowerKind
  colour: Color
  strength: number
}

function pickKind(r: number): FlowerKind {
  let acc = 0
  for (const [k, w] of KIND_WEIGHTS) {
    acc += w
    if (r < acc) return k
  }
  return 'pink'
}

/** Deterministic list of drifts; dense near the room, sparse in the distance. */
export function makeDrifts(): Drift[] {
  const rand = mulberry32(1987)
  const drifts: Drift[] = []
  for (let i = 0; i < 420; i++) {
    // radius biased toward the room
    const r = 3 + Math.pow(rand(), 1.35) * 95
    const a = rand() * Math.PI * 2
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (inFootprint(x, z, 0.6)) continue
    const kind = pickKind(rand())
    const ang = (rand() - 0.5) * 0.9 // streaks run roughly across the slope
    const size = 0.8 + rand() * 2.2 + r * 0.05
    drifts.push({
      x,
      z,
      rx: size * (1.6 + rand() * 2),
      rz: size * (0.5 + rand() * 0.4),
      cos: Math.cos(ang),
      sin: Math.sin(ang),
      kind,
      colour: new Color(FLOWER_COLOURS[kind][0]),
      strength: 0.45 + rand() * 0.45,
    })
  }
  return drifts
}

/** 0..1 coverage of one drift at (x, z) (soft-edged ellipse). */
export function driftWeight(d: Drift, x: number, z: number) {
  const dx = x - d.x
  const dz = z - d.z
  const u = (dx * d.cos + dz * d.sin) / d.rx
  const v = (-dx * d.sin + dz * d.cos) / d.rz
  const q = u * u + v * v
  return q >= 1 ? 0 : (1 - q) * (1 - q)
}

/** Can grass or a flower grow at (x, z)? */
export function canGrow(x: number, z: number) {
  if (inFootprint(x, z, 0.08)) return false
  if (pondSdf(x, z) < 0.15) return false
  if (Math.hypot(x - POND_CHAIR.x, z - POND_CHAIR.z - 0.15) < 0.55) return false // trodden down round the chair
  if (pathMask(x, z) > 0.35) return false
  return true
}
