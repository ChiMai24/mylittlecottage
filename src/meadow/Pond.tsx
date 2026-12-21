// A small pond beside the room: faceted water that gently ripples and
// reflects the sky, a broken ring of stones, and a few lily pads.

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DodecahedronGeometry,
  DoubleSide,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
} from 'three'
import { POND, WATER_Y } from './field'
import { mulberry32, noise2 } from './noise'

const SX = 1 / 0.78 // the pond is stretched along x (see pondSdf)

/** Pond edge radius at angle a, matching pondSdf. */
const edgeR = (a: number) => POND.r * (1 + 0.16 * Math.sin(a * 3 + 0.7) + 0.08 * Math.sin(a * 5 + 2.1))

function waterGeometry() {
  const rand = mulberry32(5)
  const RINGS = 7
  const SEGS = 30
  const pos: number[] = [POND.x, WATER_Y, POND.z]
  for (let r = 1; r <= RINGS; r++) {
    for (let s = 0; s < SEGS; s++) {
      const a = (s / SEGS) * Math.PI * 2 + (r % 2) * (Math.PI / SEGS)
      // the last ring reaches under the bank so no gap shows at the edge
      const k = r === RINGS ? 1.22 : (r / RINGS) * 1.02 + (rand() - 0.5) * 0.05
      const rr = edgeR(a) * k
      pos.push(POND.x + Math.cos(a) * rr * SX, WATER_Y, POND.z + Math.sin(a) * rr)
    }
  }
  const idx: number[] = []
  for (let s = 0; s < SEGS; s++) idx.push(0, 1 + ((s + 1) % SEGS), 1 + s)
  for (let r = 1; r < RINGS; r++) {
    const a0 = 1 + (r - 1) * SEGS
    const b0 = 1 + r * SEGS
    for (let s = 0; s < SEGS; s++) {
      const s1 = (s + 1) % SEGS
      idx.push(a0 + s, a0 + s1, b0 + s, a0 + s1, b0 + s1, b0 + s)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  return g
}

function rockGeometry() {
  const g = new DodecahedronGeometry(1, 0)
  const p = g.getAttribute('position')
  const rand = mulberry32(3)
  // squash and roughen so each stone looks hand-placed
  const seen = new Map<string, [number, number, number]>()
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`
    if (!seen.has(key)) seen.set(key, [0.85 + rand() * 0.3, 0.85 + rand() * 0.3, 0.85 + rand() * 0.3])
    const [a, b, c] = seen.get(key)!
    p.setXYZ(i, p.getX(i) * a, p.getY(i) * b * (p.getY(i) < 0 ? 0.6 : 1), p.getZ(i) * c)
  }
  g.computeVertexNormals()
  return g
}

const STONES = ['#b8b0a0', '#a39d90', '#c9c1ad', '#8f8c84', '#b3a48a']

export function Pond() {
  const water = useRef<Mesh>(null)
  const geometry = useMemo(waterGeometry, [])
  const base = useMemo(() => Float32Array.from(geometry.getAttribute('position').array), [geometry])

  const rocks = useMemo(() => {
    const rand = mulberry32(11)
    const geo = rockGeometry()
    const mat = new MeshLambertMaterial({ flatShading: true })
    const items: { x: number; z: number; s: number; a: number }[] = []
    for (let a = 0; a < Math.PI * 2; a += 0.17 + rand() * 0.08) {
      if (noise2(Math.cos(a) * 2 + 4, Math.sin(a) * 2) < 0.32) continue // leave gaps where grass meets water
      const r = edgeR(a) + 0.05 + rand() * 0.12
      items.push({ x: POND.x + Math.cos(a) * r * SX, z: POND.z + Math.sin(a) * r, s: 0.14 + rand() * 0.2, a })
    }
    const mesh = new InstancedMesh(geo, mat, items.length)
    const o = new Object3D()
    const c = new Color()
    items.forEach((it, i) => {
      o.position.set(it.x, WATER_Y + 0.04, it.z)
      o.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4)
      o.scale.set(it.s * (1 + rand() * 0.5), it.s * (0.6 + rand() * 0.4), it.s * (1 + rand() * 0.3))
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
      mesh.setColorAt(i, c.set(STONES[Math.floor(rand() * STONES.length)]))
    })
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }, [])

  const lilies = useMemo(() => {
    const rand = mulberry32(21)
    const pad = new CircleGeometry(0.22, 7, 0.35, Math.PI * 2 - 0.5)
    pad.rotateX(-Math.PI / 2)
    const out: { x: number; z: number; s: number; r: number; flower: boolean }[] = []
    for (let i = 0; i < 6; i++) {
      const a = rand() * Math.PI * 2
      const r = edgeR(a) * (0.35 + rand() * 0.45)
      out.push({ x: POND.x + Math.cos(a) * r * SX, z: POND.z + Math.sin(a) * r, s: 0.7 + rand() * 0.7, r: rand() * 6, flower: i % 3 === 0 })
    }
    return { pad, out }
  }, [])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const p = geometry.getAttribute('position') as BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3]
      const z = base[i * 3 + 2]
      p.setY(i, WATER_Y + 0.018 * Math.sin(t * 1.1 + x * 1.9 + z * 0.4) + 0.012 * Math.sin(t * 0.8 - z * 2.3))
    }
    p.needsUpdate = true
  })

  return (
    <group name="Meadow_Pond">
      <mesh ref={water} geometry={geometry} receiveShadow>
        <meshStandardMaterial
          color="#2f8fb8"
          roughness={0.08}
          metalness={0.1}
          flatShading
          transparent
          opacity={0.9}
          envMapIntensity={1.3}
        />
      </mesh>
      <primitive object={rocks} />
      {lilies.out.map((l, i) => (
        <group key={i} position={[l.x, WATER_Y + 0.025, l.z]} rotation={[0, l.r, 0]} scale={l.s}>
          <mesh geometry={lilies.pad} material={LILY} receiveShadow />
          {l.flower && (
            <mesh position={[0.05, 0.04, 0.02]} material={LILY_FLOWER}>
              <coneGeometry args={[0.07, 0.07, 5]} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  )
}

const LILY = new MeshLambertMaterial({ color: '#5fae45', side: DoubleSide, flatShading: true })
const LILY_FLOWER = new MeshStandardMaterial({ color: '#f6a3c9', flatShading: true, roughness: 0.8 })
