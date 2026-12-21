// The terrain's low-poly grid, shared so that anything resting on the ground
// (path, grass, flowers) sits on the actual faceted surface, not the smooth
// height function it was sampled from.

import { heightAt } from './field'

export const HALF = 300 // terrain half-extent in metres
export const SEG = 200 // grid cells per side
const LINEAR = 0.2 // share of linear spacing: fine cells near the room, coarse at the horizon

/** Grid coordinate for u in [-1, 1]: ~0.6 m cells by the room, ~2 m at 50 m, ~8 m at the edge. */
const gridCoord = (u: number) => HALF * (LINEAR * u + (1 - LINEAR) * u * u * u)

let cache: { xs: Float32Array; heights: Float32Array } | null = null

/** Grid line positions (same on both axes) and the height at every grid vertex. */
export function terrainGrid() {
  if (cache) return cache
  const N = SEG + 1
  const xs = new Float32Array(N)
  for (let i = 0; i < N; i++) xs[i] = gridCoord((i / SEG) * 2 - 1)
  const heights = new Float32Array(N * N)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) heights[j * N + i] = heightAt(xs[i], xs[j])
  cache = { xs, heights }
  return cache
}

/** Which way cell (i, j) is split into two triangles. Shared with the mesh builder. */
export const cellFlipped = (i: number, j: number) => (i + j) % 2 !== 0

function cellIndex(xs: Float32Array, v: number) {
  let lo = 0
  let hi = xs.length - 2
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (xs[mid] <= v) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** Height of the faceted terrain surface at (x, z). */
export function surfaceY(x: number, z: number) {
  const { xs, heights } = terrainGrid()
  const N = SEG + 1
  const i = cellIndex(xs, x)
  const j = cellIndex(xs, z)
  const fx = (x - xs[i]) / (xs[i + 1] - xs[i])
  const fz = (z - xs[j]) / (xs[j + 1] - xs[j])
  const h00 = heights[j * N + i]
  const h10 = heights[j * N + i + 1]
  const h01 = heights[(j + 1) * N + i]
  const h11 = heights[(j + 1) * N + i + 1]
  if (!cellFlipped(i, j)) {
    // split along the (x1,z0)-(x0,z1) diagonal
    return fx + fz <= 1 ? h00 + (h10 - h00) * fx + (h01 - h00) * fz : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz)
  }
  // split along the (x0,z0)-(x1,z1) diagonal
  return fz >= fx ? h00 + (h11 - h01) * fx + (h01 - h00) * fz : h00 + (h10 - h00) * fx + (h11 - h10) * fz
}
