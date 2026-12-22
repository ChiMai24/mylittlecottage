// Path-finding for the avatar: two walkable grids and a magic door between them.
//
// - Inside: a 5 cm grid over the room floor. Every piece of furniture that
//   stands on the floor (its box starts below 10 cm and rises above it, so not
//   the rugs) is blocked, grown by the avatar's radius.
// - Outside: a 25 cm grid over the meadow within about 31 m of the room, with
//   the cottage, the pond and the chair beside it blocked.
// - The fake door joins them: the clothing rack stands right behind it inside,
//   so she can't walk through. Like the door of Howl's castle, it's magic: she
//   walks up to it, vanishes, and steps out on the free floor just inside (and
//   the other way round).
//
// A* (8 neighbours) finds the cells, then the path is pulled straight wherever
// there's a clear line, so she walks in a few smooth legs, not a staircase.

import { Box3, type Object3D } from 'three'
import { POND_CHAIR, pondSdf } from '../meadow/field'
import { COTTAGE, ROOM, insideRoom } from './ground'

/** The avatar's body radius for clearances (m). */
export const RADIUS = 0.17
/** Door points: on the step outside, and on the free floor inside. */
export const DOOR_OUTSIDE = { x: -1.75, z: 1.05 }
export const DOOR_INSIDE = { x: -0.5, z: 1.0 }

const OUTSIDE_HALF = 31

export type Waypoint = { x: number; z: number; portal?: boolean }

class Grid {
  readonly cols: number
  readonly rows: number
  readonly blocked: Uint8Array
  constructor(
    readonly x0: number,
    readonly z0: number,
    x1: number,
    z1: number,
    readonly cell: number,
  ) {
    this.cols = Math.ceil((x1 - x0) / cell)
    this.rows = Math.ceil((z1 - z0) / cell)
    this.blocked = new Uint8Array(this.cols * this.rows)
  }
  cx = (x: number) => Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.x0) / this.cell)))
  cz = (z: number) => Math.min(this.rows - 1, Math.max(0, Math.floor((z - this.z0) / this.cell)))
  x = (i: number) => this.x0 + (i + 0.5) * this.cell
  z = (j: number) => this.z0 + (j + 0.5) * this.cell
  free = (i: number, j: number) => i >= 0 && j >= 0 && i < this.cols && j < this.rows && !this.blocked[j * this.cols + i]
  /** Block every cell whose centre passes the test. */
  mark(test: (x: number, z: number) => boolean) {
    for (let j = 0; j < this.rows; j++)
      for (let i = 0; i < this.cols; i++) if (test(this.x(i), this.z(j))) this.blocked[j * this.cols + i] = 1
  }

  /** The free cell nearest (x, z), searching outward ring by ring. */
  nearestFree(x: number, z: number): [number, number] | null {
    const i0 = this.cx(x)
    const j0 = this.cz(z)
    if (this.free(i0, j0)) return [i0, j0]
    const maxR = Math.max(this.cols, this.rows)
    for (let r = 1; r < maxR; r++) {
      let best: [number, number] | null = null
      let bestD = Infinity
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !this.free(i0 + di, j0 + dj)) continue
          const d = di * di + dj * dj
          if (d < bestD) {
            bestD = d
            best = [i0 + di, j0 + dj]
          }
        }
      if (best) return best
    }
    return null
  }

  /** Is the straight line between two points clear (sampled every half cell)? */
  clear(ax: number, az: number, bx: number, bz: number) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (this.cell * 0.5))
    for (let k = 0; k <= n; k++) {
      const t = n ? k / n : 0
      if (!this.free(this.cx(ax + (bx - ax) * t), this.cz(az + (bz - az) * t))) return false
    }
    return true
  }

  /** A* from one point to another; returns smoothed waypoints (excluding the start), or null. */
  path(ax: number, az: number, bx: number, bz: number): Waypoint[] | null {
    const s = this.nearestFree(ax, az)
    const g = this.nearestFree(bx, bz)
    if (!s || !g) return null
    const goal: Waypoint = { x: this.x(g[0]), z: this.z(g[1]) }
    // keep the exact click point when it's walkable
    if (this.free(this.cx(bx), this.cz(bz))) {
      goal.x = bx
      goal.z = bz
    }
    const startX = this.free(this.cx(ax), this.cz(az)) ? ax : this.x(s[0])
    const startZ = this.free(this.cx(ax), this.cz(az)) ? az : this.z(s[1])
    if (this.clear(startX, startZ, goal.x, goal.z)) return [goal]

    const n = this.cols * this.rows
    const gScore = new Float32Array(n).fill(Infinity)
    const came = new Int32Array(n).fill(-1)
    const closed = new Uint8Array(n)
    const heap = new MinHeap()
    const start = s[1] * this.cols + s[0]
    const end = g[1] * this.cols + g[0]
    const h = (k: number) => {
      const dx = Math.abs((k % this.cols) - g[0])
      const dz = Math.abs(Math.floor(k / this.cols) - g[1])
      return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz)
    }
    gScore[start] = 0
    heap.push(start, h(start))
    let found = false
    while (heap.size) {
      const k = heap.pop()
      if (k === end) {
        found = true
        break
      }
      if (closed[k]) continue
      closed[k] = 1
      const i = k % this.cols
      const j = Math.floor(k / this.cols)
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue
          const ni = i + di
          const nj = j + dj
          if (!this.free(ni, nj)) continue
          if (di && dj && (!this.free(i + di, j) || !this.free(i, j + dj))) continue // no corner cutting
          const nk = nj * this.cols + ni
          const cost = gScore[k] + (di && dj ? Math.SQRT2 : 1)
          if (cost < gScore[nk]) {
            gScore[nk] = cost
            came[nk] = k
            heap.push(nk, cost + h(nk))
          }
        }
    }
    if (!found) return null

    const cells: Waypoint[] = []
    for (let k = end; k !== -1 && k !== start; k = came[k]) cells.push({ x: this.x(k % this.cols), z: this.z(Math.floor(k / this.cols)) })
    cells.reverse()
    cells[cells.length - 1] = goal

    // string-pull: from each anchor, jump to the farthest point still in a clear line
    const out: Waypoint[] = []
    let ax2 = startX
    let az2 = startZ
    let idx = 0
    while (idx < cells.length) {
      let far = idx
      for (let k = cells.length - 1; k > idx; k--)
        if (this.clear(ax2, az2, cells[k].x, cells[k].z)) {
          far = k
          break
        }
      out.push(cells[far])
      ax2 = cells[far].x
      az2 = cells[far].z
      idx = far + 1
    }
    return out
  }
}

class MinHeap {
  private keys: number[] = []
  private prio: number[] = []
  get size() {
    return this.keys.length
  }
  push(k: number, p: number) {
    const a = this.keys
    const b = this.prio
    a.push(k)
    b.push(p)
    let i = a.length - 1
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (b[parent] <= b[i]) break
      ;[a[i], a[parent]] = [a[parent], a[i]]
      ;[b[i], b[parent]] = [b[parent], b[i]]
      i = parent
    }
  }
  pop() {
    const a = this.keys
    const b = this.prio
    const top = a[0]
    const lastK = a.pop()!
    const lastP = b.pop()!
    if (a.length) {
      a[0] = lastK
      b[0] = lastP
      let i = 0
      for (;;) {
        const l = i * 2 + 1
        const r = l + 1
        let m = i
        if (l < a.length && b[l] < b[m]) m = l
        if (r < a.length && b[r] < b[m]) m = r
        if (m === i) break
        ;[a[i], a[m]] = [a[m], a[i]]
        ;[b[i], b[m]] = [b[m], b[i]]
        i = m
      }
    }
    return top
  }
}

let inside: Grid | null = null
let outside: Grid | null = null

/** Build both grids once the furniture has loaded (its root node is `Furniture`). */
export function buildNavigation(furniture: Object3D) {
  const box = new Box3()
  const obstacles: Box3[] = []
  for (const c of furniture.children) {
    box.setFromObject(c)
    if (box.isEmpty() || box.min.y > 0.1 || box.max.y < 0.1) continue // rugs, and things on tables or walls
    obstacles.push(box.clone().expandByScalar(RADIUS))
  }
  inside = new Grid(-ROOM.x, -ROOM.z, ROOM.x, ROOM.z, 0.05)
  inside.mark(
    (x, z) =>
      Math.abs(x) > ROOM.x - RADIUS ||
      Math.abs(z) > ROOM.z - RADIUS ||
      obstacles.some((b) => x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z),
  )
  outside = new Grid(-OUTSIDE_HALF, -OUTSIDE_HALF, OUTSIDE_HALF, OUTSIDE_HALF, 0.25)
  outside.mark(
    (x, z) =>
      Math.hypot(x, z) > OUTSIDE_HALF - 0.5 ||
      (Math.abs(x) < COTTAGE.x + RADIUS && z > COTTAGE.zBack - RADIUS && z < COTTAGE.zFront + RADIUS) ||
      Math.hypot(x - POND_CHAIR.x, z - POND_CHAIR.z) < 0.3 ||
      pondSdf(x, z) < RADIUS + 0.15,
  )
}

export const navigationReady = () => !!inside && !!outside

/** Clamp a meadow target to the walkable radius. */
export function clampTarget(x: number, z: number) {
  const d = Math.hypot(x, z)
  const max = OUTSIDE_HALF - 1
  return d > max ? { x: (x / d) * max, z: (z / d) * max } : { x, z }
}

/** Waypoints from one point to another, through the magic door when they're on different sides of the walls. */
export function route(from: { x: number; z: number }, to: { x: number; z: number }): Waypoint[] | null {
  if (!inside || !outside) return null
  const fromIn = insideRoom(from.x, from.z)
  const toIn = insideRoom(to.x, to.z)
  const gridOf = (isIn: boolean) => (isIn ? inside! : outside!)
  if (fromIn === toIn) return gridOf(fromIn).path(from.x, from.z, to.x, to.z)
  const exit = fromIn ? DOOR_INSIDE : DOOR_OUTSIDE
  const entry = fromIn ? DOOR_OUTSIDE : DOOR_INSIDE
  const a = gridOf(fromIn).path(from.x, from.z, exit.x, exit.z)
  const b = gridOf(toIn).path(entry.x, entry.z, to.x, to.z)
  if (!a || !b) return null
  return [...a, { ...entry, portal: true }, ...b]
}
