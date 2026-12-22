// Picking flowers out of the meadow. Flora.tsx registers its flowers here; a
// click on a blossom that's near enough to see properly pulls it up. (Far-off
// clicks in a flower patch still send Chi walking there.) The meadow grows
// back on the next visit.

import { Color, Matrix4, Vector3, type InstancedMesh, type PerspectiveCamera, type Ray } from 'three'

/** A blossom must be at least this big on screen (radius, px) to be picked. */
const MIN_PIXELS = 9
/** The petals' centre and radius on a flower one metre tall (Flora's blossom shape). */
const CENTRE = new Vector3(0.02, 1.06, 0)
const RADIUS = 0.2
const SECONDS = 0.45

type Field = { stems: InstancedMesh; heads: InstancedMesh; spots: Float32Array }
let field: Field | null = null
const going: { i: number; from: Matrix4; t: number }[] = []

export function registerFlowers(stems: InstancedMesh, heads: InstancedMesh) {
  const spots = new Float32Array(heads.count * 4)
  const m = new Matrix4()
  const v = new Vector3()
  for (let i = 0; i < heads.count; i++) {
    heads.getMatrixAt(i, m)
    v.copy(CENTRE).applyMatrix4(m)
    spots.set([v.x, v.y, v.z, RADIUS * m.getMaxScaleOnAxis()], i * 4)
  }
  field = { stems, heads, spots }
  going.length = 0
  return () => {
    if (field?.heads === heads) field = null
  }
}

/** The flower under the pointer, or null. */
export function flowerAt(ray: Ray, camera: PerspectiveCamera, viewHeight: number) {
  if (!field) return null
  const { spots } = field
  const perMetre = viewHeight / (2 * Math.tan((camera.fov * Math.PI) / 360)) // px per metre, one metre away
  const { origin: o, direction: d } = ray
  let best: { i: number; distance: number } | null = null
  for (let k = 0; k < spots.length; k += 4) {
    const r = spots[k + 3]
    if (!r) continue
    const x = spots[k] - o.x
    const y = spots[k + 1] - o.y
    const z = spots[k + 2] - o.z
    const along = x * d.x + y * d.y + z * d.z
    if (along <= 0.05 || (r * perMetre) / along < MIN_PIXELS || (best && along > best.distance)) continue
    const off = x * x + y * y + z * z - along * along
    if (off < r * r) best = { i: k / 4, distance: along }
  }
  return best
}

/** Pull a flower up; returns its colour. */
export function pickFlower(i: number) {
  if (!field) return null
  field.spots[i * 4 + 3] = 0
  const from = new Matrix4()
  field.heads.getMatrixAt(i, from)
  going.push({ i, from, t: 0 })
  const colour = new Color()
  field.heads.getColorAt(i, colour)
  return `#${colour.getHexString()}`
}

const lift = new Matrix4()
const shrink = new Matrix4()
/** Picked flowers rise a little and shrink away. Called every frame by Flora. */
export function stepPicked(dt: number) {
  if (!field || !going.length) return
  for (let n = going.length - 1; n >= 0; n--) {
    const g = going[n]
    g.t = Math.min(1, g.t + dt / SECONDS)
    const k = 1 - g.t * g.t
    lift.makeTranslation(0, 0.25 * g.t, 0).multiply(g.from).multiply(shrink.makeScale(k, k, k))
    field.heads.setMatrixAt(g.i, lift)
    field.stems.setMatrixAt(g.i, lift)
    if (g.t >= 1) going.splice(n, 1)
  }
  field.heads.instanceMatrix.needsUpdate = true
  field.stems.instanceMatrix.needsUpdate = true
}
