// Fairy-light glow: tiny warm bulbs that twinkle on the two rose garlands, the
// ivy garland, the flower fairy lights and along the bookshelf's front frame.
// Drawn as glowing instanced dots (bloom does the rest) plus two shared soft
// lights, so dozens of bulbs stay cheap. Bulbs on a wall are children of that
// wall, so they slide with it.

import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { Fragment, useMemo, useState } from 'react'
import { Color, DoubleSide, IcosahedronGeometry, Raycaster, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PointLight, Vector3 } from 'three'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import { mulberry32 } from '../meadow/noise'
import { mood } from '../mood/store'

const BULB = new Color('#ffd98c') // dim warm yellow-white

type Strand = {
  mesh?: string
  parent: string | null
  count: number
  spacing: number
  points?: Vector3[]
  /** Push each point along +X onto this mesh's surface (so bulbs sit on it, not in front of it). */
  snapTo?: string
}

/**
 * Guide points in front of the bookshelf's front frame: up both side posts
 * (z ≈ 1.20–1.25 and 1.985–2.005) and along the top rail (y ≈ 1.72). The scan
 * mesh is uneven, so each one is snapped onto the frame when built.
 */
function bookshelfFrame(): Vector3[] {
  const x = 0.9
  const pts: Vector3[] = []
  for (let y = 0.12; y <= 1.66; y += 0.13) {
    pts.push(new Vector3(x, y, 1.225), new Vector3(x, y, 1.995))
  }
  for (let z = 1.31; z <= 1.92; z += 0.12) pts.push(new Vector3(x, 1.72, z))
  return pts
}

const STRANDS: Strand[] = [
  { mesh: 'RoseGarland_Mesh', parent: null, count: 26, spacing: 0.06 },
  { mesh: 'RoseGarlandCorner_Mesh', parent: null, count: 22, spacing: 0.08 },
  { mesh: 'IvyVine', parent: 'Wall_Right', count: 30, spacing: 0.1 },
  { mesh: 'FairyLights_Mesh', parent: 'Wall_Left', count: 18, spacing: 0.08 },
  { parent: null, count: 0, spacing: 0, points: bookshelfFrame(), snapTo: 'Bookshelf_Mesh' },
]

/** Spread-out points on a mesh's surface, in world space. */
function samplePoints(mesh: Mesh, count: number, spacing: number, seed: number) {
  const rand = mulberry32(seed)
  const sampler = new MeshSurfaceSampler(mesh)
  // seeded, so the bulbs sit in the same places every visit (missing from @types/three)
  ;(sampler as unknown as { setRandomGenerator(fn: () => number): void }).setRandomGenerator(rand)
  sampler.build()
  mesh.updateWorldMatrix(true, false)
  const out: Vector3[] = []
  const p = new Vector3()
  for (let i = 0; i < count * 40 && out.length < count; i++) {
    sampler.sample(p)
    p.applyMatrix4(mesh.matrixWorld)
    if (out.every((q) => q.distanceToSquared(p) > spacing * spacing)) out.push(p.clone())
  }
  return out
}

const BULB_RADIUS = 0.011
const ALONG_X = new Vector3(1, 0, 0)

/** The frame's front is at x ≈ 1.04–1.13; deeper hits are the shelf's back panel. */
const FRAME_DEEPEST_X = 1.15
/** Nearby spots to try when the ray slips through a gap in the scan mesh (metres). */
const NUDGES = [0, 0.01, -0.01, 0.02, -0.02, 0.03, -0.03, 0.045, -0.045]

/**
 * Moves each point along +X until it rests on the mesh's front surface. If the
 * ray slips through a gap or reaches the back panel, nearby spots (up to 4.5 cm
 * away in y and z) are tried; points with no good spot are dropped.
 */
function snapOnto(points: Vector3[], mesh: Mesh) {
  mesh.updateWorldMatrix(true, false)
  const ray = new Raycaster()
  ray.far = 1
  // scan-style meshes don't always wind their faces outward: let the rays hit either side
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  const sides = materials.map((m) => m.side)
  materials.forEach((m) => (m.side = DoubleSide))
  const out: Vector3[] = []
  const from = new Vector3()
  for (const p of points) {
    let found: Vector3 | null = null
    search: for (const dy of NUDGES) {
      for (const dz of NUDGES) {
        ray.set(from.set(p.x, p.y + dy, p.z + dz), ALONG_X)
        const hit = ray.intersectObject(mesh, false)[0]
        if (hit && hit.point.x <= FRAME_DEEPEST_X) {
          found = hit.point
          break search
        }
      }
    }
    // bulb centre just off the surface, so it reads as resting against the wood
    if (found) out.push(found.clone().addScaledVector(ALONG_X, -BULB_RADIUS * 0.6))
  }
  materials.forEach((m, i) => (m.side = sides[i]))
  return out
}

type Built = { mesh: InstancedMesh; parent: Object3D; phases: Float32Array }

export function FairyLights() {
  const scene = useThree((s) => s.scene)
  const [built, setBuilt] = useState<Built[] | null>(null)
  const material = useMemo(() => new MeshBasicMaterial({ toneMapped: false }), [])
  const geometry = useMemo(() => new IcosahedronGeometry(BULB_RADIUS, 0), [])

  // build once the room is in the scene
  useFrame(() => {
    if (built) return
    const room = scene.getObjectByName('Room')
    if (!room || !scene.getObjectByName('Bookshelf_Mesh')) return
    const out: Built[] = []
    STRANDS.forEach((s, k) => {
      const parent = (s.parent && scene.getObjectByName(s.parent)) || room
      let pts = s.points
      if (!pts && s.mesh) {
        const m = scene.getObjectByName(s.mesh) as Mesh | undefined
        if (!m?.isMesh) return
        pts = samplePoints(m, s.count, s.spacing, 100 + k)
      }
      if (pts && s.snapTo) {
        const target = scene.getObjectByName(s.snapTo) as Mesh | undefined
        pts = target?.isMesh ? snapOnto(pts, target) : []
      }
      if (!pts?.length) return
      parent.updateWorldMatrix(true, false)
      const mesh = new InstancedMesh(geometry, material, pts.length)
      mesh.name = `FairyBulbs_${s.mesh ?? 'Bookshelf'}`
      const o = new Object3D()
      const phases = new Float32Array(pts.length)
      const rand = mulberry32(900 + k)
      pts.forEach((wp, i) => {
        o.position.copy(parent.worldToLocal(wp.clone()))
        o.updateMatrix()
        mesh.setMatrixAt(i, o.matrix)
        mesh.setColorAt(i, BULB)
        phases[i] = rand() * 100
      })
      mesh.frustumCulled = false
      out.push({ mesh, parent, phases })
    })
    setBuilt(out)
  })

  // gentle twinkle, brightness from the mood
  const c = useMemo(() => new Color(), [])
  useFrame(({ clock }) => {
    if (!built) return
    const on = mood.current.fairy
    const t = clock.elapsedTime
    for (const b of built) {
      b.mesh.visible = on > 0.01
      if (!b.mesh.visible) continue
      for (let i = 0; i < b.phases.length; i++) {
        const ph = b.phases[i]
        const tw = 0.7 + 0.3 * Math.sin(t * (1.3 + (ph % 1.7)) + ph)
        b.mesh.setColorAt(i, c.copy(BULB).multiplyScalar((0.3 + 2.4 * on) * tw))
      }
      b.mesh.instanceColor!.needsUpdate = true
    }
  })

  return (
    <group name="FairyLights">
      {built?.map((b) => <Fragment key={b.mesh.name}>{createPortal(<primitive object={b.mesh} />, b.parent)}</Fragment>)}
      <SharedGlow position={[1.05, 1.3, 1.1]} />
    </group>
  )
}

/** One soft warm light standing in for a whole strand of bulbs. */
function SharedGlow({ position }: { position: [number, number, number] }) {
  const light = useMemo(() => new PointLight(BULB, 0, 2.2, 2), [])
  useFrame(() => {
    const on = mood.current.fairy
    light.intensity = 0.35 * on
    // it stays in the scene at zero strength by day: a light coming or going makes every
    // room material recompile, which froze the view for a second as cozy mode began
  })
  return <primitive object={light} position={position} />
}
