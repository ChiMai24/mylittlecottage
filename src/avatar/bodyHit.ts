// Does a ray hit Chi's body, in the pose she's in right now? three.js re-poses
// every corner of every triangle for each ray (about 40 ms for her model); this
// poses each vertex once, straight from the skeleton's matrices, then tests the
// triangles in one tight loop (about 1 ms), so it can follow the mouse.

import { Matrix4, Vector3, type Ray, type SkinnedMesh } from 'three'

type Flat = { pos: Float32Array; bone: Uint16Array; weight: Float32Array; index: Uint32Array; posed: Float32Array }
const flats = new WeakMap<SkinnedMesh, Flat>()

/** Her geometry as plain arrays (the file stores it compressed), with the bind pose applied. */
function flatten(mesh: SkinnedMesh): Flat {
  const g = mesh.geometry
  const { position, skinIndex, skinWeight } = g.attributes
  const n = position.count
  const f: Flat = {
    pos: new Float32Array(n * 3),
    bone: new Uint16Array(n * 4),
    weight: new Float32Array(n * 4),
    index: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i),
    posed: new Float32Array(n * 3),
  }
  const v = new Vector3()
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).toArray(f.pos, i * 3)
    for (let k = 0; k < 4; k++) {
      f.bone[i * 4 + k] = skinIndex.getComponent(i, k)
      f.weight[i * 4 + k] = skinWeight.getComponent(i, k)
    }
  }
  return f
}

const inverse = new Matrix4()
const o = new Vector3()
const d = new Vector3()

/** Distance along the ray to her body, or null. */
export function bodyHit(ray: Ray, mesh: SkinnedMesh): number | null {
  let f = flats.get(mesh)
  if (!f) flats.set(mesh, (f = flatten(mesh)))
  const { pos, bone, weight, index, posed } = f
  const m = mesh.skeleton.boneMatrices
  if (!m) return null
  for (let i = 0, p = 0, w = 0; p < pos.length; i++, p += 3, w += 4) {
    const x = pos[p]
    const y = pos[p + 1]
    const z = pos[p + 2]
    let px = 0
    let py = 0
    let pz = 0
    for (let k = 0; k < 4; k++) {
      const s = weight[w + k]
      if (s === 0) continue
      const b = bone[w + k] * 16
      px += s * (m[b] * x + m[b + 4] * y + m[b + 8] * z + m[b + 12])
      py += s * (m[b + 1] * x + m[b + 5] * y + m[b + 9] * z + m[b + 13])
      pz += s * (m[b + 2] * x + m[b + 6] * y + m[b + 10] * z + m[b + 14])
    }
    posed[p] = px
    posed[p + 1] = py
    posed[p + 2] = pz
  }

  // the ray in the skeleton's space; its direction keeps its length, so distances stay in metres
  inverse.copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).invert()
  o.copy(ray.origin).applyMatrix4(inverse)
  d.copy(ray.origin).add(ray.direction).applyMatrix4(inverse).sub(o)

  let best = Infinity
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3
    const b = index[i + 1] * 3
    const c = index[i + 2] * 3
    const ax = posed[a]
    const ay = posed[a + 1]
    const az = posed[a + 2]
    const e1x = posed[b] - ax
    const e1y = posed[b + 1] - ay
    const e1z = posed[b + 2] - az
    const e2x = posed[c] - ax
    const e2y = posed[c + 1] - ay
    const e2z = posed[c + 2] - az
    const hx = d.y * e2z - d.z * e2y
    const hy = d.z * e2x - d.x * e2z
    const hz = d.x * e2y - d.y * e2x
    const det = e1x * hx + e1y * hy + e1z * hz
    if (det === 0) continue
    const sx = o.x - ax
    const sy = o.y - ay
    const sz = o.z - az
    const u = (sx * hx + sy * hy + sz * hz) / det
    if (u < 0 || u > 1) continue
    const qx = sy * e1z - sz * e1y
    const qy = sz * e1x - sx * e1z
    const qz = sx * e1y - sy * e1x
    const v = (d.x * qx + d.y * qy + d.z * qz) / det
    if (v < 0 || u + v > 1) continue
    const t = (e2x * qx + e2y * qy + e2z * qz) / det
    if (t > 0 && t < best) best = t
  }
  return best < Infinity ? best : null
}
