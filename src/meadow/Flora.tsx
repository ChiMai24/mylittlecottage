// Grass tufts and flowers, drawn as GPU instances that sway in the wind.
// Densest around the room, thinning out with distance.

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
} from 'three'
import { canGrow, driftWeight, FLOWER_COLOURS, type Drift, type FlowerKind } from './drifts'
import { registerFlowers, stepPicked } from './flowerPicking'
import { patchMeadowMaterial } from './meadowShader'
import { fbm, mulberry32, noise2, smoothstep } from './noise'
import { surfaceY } from './terrainGrid'

// ---------------------------------------------------------------- geometry

/** One low-poly tuft: three single-triangle blades, each two-sided, unit height. */
function tuftGeometry() {
  const pos: number[] = []
  const col: number[] = []
  const blades = 3
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + b * 0.4
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const w = 0.05
    const off = 0.03
    const lean = 0.16 + b * 0.05
    const h = 1 - b * 0.12
    // base left, base right, tip (in blade space: x across, z outward)
    const pts = [
      [-w, 0, off],
      [w, 0, off],
      [0, h, off + lean],
    ].map(([x, y, z]) => [x * ca + z * sa, y, -x * sa + z * ca])
    const shade = [0.42, 0.42, 1.0]
    for (const order of [[0, 1, 2], [0, 2, 1]]) {
      for (const k of order) {
        pos.push(...pts[k])
        col.push(shade[k], shade[k], shade[k])
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  // normals point straight up so blades are lit like the ground they grow from
  const n = new Float32Array(pos.length)
  for (let i = 1; i < n.length; i += 3) n[i] = 1
  g.setAttribute('normal', new BufferAttribute(n, 3))
  return g
}

/** A thin two-sided stem, unit height. */
export function stemGeometry() {
  const w = 0.025
  const pos = [-w, 0, 0, w, 0, 0, 0.02, 1, 0, -w, 0, 0, 0.02, 1, 0, w, 0, 0]
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  const n = new Float32Array(pos.length)
  for (let i = 1; i < n.length; i += 3) n[i] = 1
  g.setAttribute('normal', new BufferAttribute(n, 3))
  return g
}

/**
 * A five-sided low-poly blossom on top of the unit-height stem: a shallow cone
 * underneath and a pentagon face on top whose centre is a warm yellow (10 triangles).
 */
export function blossomGeometry() {
  const R = 0.2
  const top = 1.08
  const base = 0.99
  const ring: [number, number, number][] = []
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2
    ring.push([0.02 + Math.cos(a) * R, top - (k % 2) * 0.025, Math.sin(a) * R])
  }
  const centre: [number, number, number] = [0.02, top + 0.01, 0]
  const under: [number, number, number] = [0.02, base, 0]
  const white = [1, 1, 1]
  const yellow = new Color('#ffe066')
  const pos: number[] = []
  const col: number[] = []
  for (let k = 0; k < 5; k++) {
    const a = ring[k]
    const b = ring[(k + 1) % 5]
    // top face, wound to face up
    pos.push(...centre, ...b, ...a)
    col.push(yellow.r * 1.25, yellow.g * 1.25, yellow.b * 1.25, ...white, ...white)
    // underside
    pos.push(...under, ...a, ...b)
    col.push(0.7, 0.7, 0.7, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  g.computeVertexNormals()
  return g
}

// ---------------------------------------------------------------- placement

const GRASS_A = new Color('#62ae3c')
const GRASS_B = new Color('#8cc54c')
const GRASS_DARK = new Color('#3e8a30')

function buildGrass(count: number, geometry: BufferGeometry, material: MeshLambertMaterial) {
  const rand = mulberry32(42)
  const mesh = new InstancedMesh(geometry, material, count)
  const o = new Object3D()
  const c = new Color()
  const R = 55
  let placed = 0
  let guard = 0
  while (placed < count && guard++ < count * 6) {
    const r = 1.6 + rand() * R
    const a = rand() * Math.PI * 2
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (!canGrow(x, z)) continue
    const big = smoothstep(4, 30, r) // tufts get a little larger further out to fill the view
    const h = (0.16 + rand() * 0.18) * (1 + big * 0.7)
    o.position.set(x, surfaceY(x, z) - 0.03, z)
    o.rotation.set(0, rand() * Math.PI * 2, 0)
    o.scale.set(h * (1.1 + rand() * 0.5), h, h * (1.1 + rand() * 0.5))
    o.updateMatrix()
    mesh.setMatrixAt(placed, o.matrix)
    const n = fbm(x * 0.08, z * 0.08, 3)
    c.copy(GRASS_A).lerp(GRASS_B, smoothstep(0.35, 0.7, n)).lerp(GRASS_DARK, noise2(x * 0.5, z * 0.5) * 0.35)
    c.multiplyScalar(0.92 + rand() * 0.16)
    mesh.setColorAt(placed, c)
    placed++
  }
  mesh.count = placed
  mesh.computeBoundingSphere()
  return mesh
}

function buildFlowers(count: number, drifts: Drift[], stemGeo: BufferGeometry, headGeo: BufferGeometry, stemMat: MeshLambertMaterial, headMat: MeshLambertMaterial) {
  const rand = mulberry32(7)
  const stems = new InstancedMesh(stemGeo, stemMat, count)
  const heads = new InstancedMesh(headGeo, headMat, count)
  const o = new Object3D()
  const c = new Color()

  // share the flower budget between nearby drifts, more to close and strong ones
  const near = drifts
    .map((d) => {
      const dist = Math.hypot(d.x, d.z)
      return { d, w: dist > 48 ? 0 : d.rx * d.rz * d.strength / (1 + dist * 0.08) }
    })
    .filter((e) => e.w > 0)
  const sumW = near.reduce((s, e) => s + e.w, 0)
  const scatter = Math.floor(count * 0.12)
  let placed = 0

  const put = (x: number, z: number, kind: FlowerKind) => {
    if (placed >= count || !canGrow(x, z)) return
    const h = 0.24 + rand() * 0.22
    o.position.set(x, surfaceY(x, z) - 0.02, z)
    o.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25)
    o.scale.setScalar(h)
    o.updateMatrix()
    stems.setMatrixAt(placed, o.matrix)
    heads.setMatrixAt(placed, o.matrix)
    const pal = FLOWER_COLOURS[kind]
    c.set(pal[Math.floor(rand() * pal.length)]).multiplyScalar(0.9 + rand() * 0.2)
    heads.setColorAt(placed, c)
    placed++
  }

  for (const { d, w } of near) {
    const n = Math.round(((count - scatter) * w) / sumW)
    let tries = 0
    for (let k = 0; k < n && tries < n * 4; tries++) {
      const u = (rand() * 2 - 1) * d.rx
      const v = (rand() * 2 - 1) * d.rz
      const x = d.x + u * d.cos - v * d.sin
      const z = d.z + u * d.sin + v * d.cos
      if (rand() > driftWeight(d, x, z) * 1.6) continue
      put(x, z, d.kind)
      k++
    }
  }
  // a sprinkle of single flowers everywhere near the room
  const kinds = Object.keys(FLOWER_COLOURS) as FlowerKind[]
  for (let tries = 0; placed < count && tries < scatter * 4; tries++) {
    const r = 1.8 + rand() * 26
    const a = rand() * Math.PI * 2
    put(Math.cos(a) * r, Math.sin(a) * r, kinds[Math.floor(rand() * kinds.length)])
  }

  stems.count = heads.count = placed
  stems.computeBoundingSphere()
  heads.computeBoundingSphere()
  return { stems, heads }
}

// ---------------------------------------------------------------- component

export function Flora({ drifts, grassCount, flowerCount }: { drifts: Drift[]; grassCount: number; flowerCount: number }) {
  const materials = useMemo(
    () => ({
      grass: patchMeadowMaterial(new MeshLambertMaterial({ vertexColors: true }), 1),
      stem: patchMeadowMaterial(new MeshLambertMaterial({ color: '#4f9a35' }), 1),
      head: patchMeadowMaterial(new MeshLambertMaterial({ vertexColors: true }), 1),
    }),
    [],
  )
  const geometries = useMemo(() => ({ tuft: tuftGeometry(), stem: stemGeometry(), head: blossomGeometry() }), [])

  const grass = useMemo(() => buildGrass(grassCount, geometries.tuft, materials.grass), [grassCount, geometries, materials])
  const flowers = useMemo(
    () => buildFlowers(flowerCount, drifts, geometries.stem, geometries.head, materials.stem, materials.head),
    [flowerCount, drifts, geometries, materials],
  )

  useEffect(() => () => grass.dispose(), [grass])
  useEffect(() => registerFlowers(flowers.stems, flowers.heads), [flowers])
  useFrame((_, dt) => stepPicked(Math.min(dt, 0.05)))
  useEffect(() => () => { flowers.stems.dispose(); flowers.heads.dispose() }, [flowers])

  return (
    <group name="Meadow_Flora">
      <primitive object={grass} receiveShadow />
      <primitive object={flowers.stems} receiveShadow />
      <primitive object={flowers.heads} receiveShadow />
    </group>
  )
}
