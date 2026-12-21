// A hand-cut stone base under the room, with two steps up to its open front,
// so the room reads as a little diorama sitting in the field.

import { useMemo } from 'react'
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, MeshLambertMaterial } from 'three'
import { patchCottageGlow } from '../scene/cottageGlow'
import { BASE, STEPS } from './field'
import { mulberry32 } from './noise'

const STONE = ['#cdbf9f', '#c2b392', '#d8cbad', '#b9a987', '#c8bb9c'].map((c) => new Color(c))
const MOSS = new Color('#8fae55')

/** A box with its corners nudged about, flat-shaded, each face a slightly different stone. */
function stoneBlock(w: number, h: number, d: number, segs: [number, number, number], seed: number, jitter = 0.03, mossTop = 0) {
  const rand = mulberry32(seed)
  const box = new BoxGeometry(w, h, d, ...segs)
  const p = box.getAttribute('position')
  const shared = new Map<string, [number, number, number]>()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`
    if (!shared.has(key)) shared.set(key, [(rand() - 0.5) * jitter, (rand() - 0.5) * jitter * 0.6, (rand() - 0.5) * jitter])
    const [jx, jy, jz] = shared.get(key)!
    p.setXYZ(i, x + jx, y + jy, z + jz)
  }
  const g = box.toNonIndexed() as BufferGeometry
  g.computeVertexNormals()
  const n = g.getAttribute('normal')
  const col = new Float32Array(g.getAttribute('position').count * 3)
  const c = new Color()
  for (let f = 0; f < col.length / 9; f++) {
    c.copy(STONE[Math.floor(rand() * STONE.length)])
    if (mossTop && n.getY(f * 3) > 0.7 && rand() < mossTop) c.lerp(MOSS, 0.55 + rand() * 0.3)
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], f * 9 + k * 3)
  }
  g.setAttribute('color', new BufferAttribute(col, 3))
  return g
}

export function Plinth() {
  const parts = useMemo(() => {
    const baseH = BASE.top - BASE.bottom
    const baseD = BASE.zFront - BASE.zBack
    const z0 = STEPS.zStart
    const d = STEPS.depth
    return [
      {
        geo: stoneBlock(BASE.x * 2, baseH, baseD, [9, 2, 14], 1, 0.06, 0.35),
        pos: [0, BASE.bottom + baseH / 2, BASE.zBack + baseD / 2] as const,
      },
      { geo: stoneBlock(STEPS.x * 2, 0.45, d, [4, 1, 2], 2, 0.04, 0.15), pos: [0, -0.15 - 0.225, z0 + d / 2] as const },
      { geo: stoneBlock(STEPS.x * 2 + 0.12, 0.4, d, [4, 1, 2], 3, 0.04, 0.25), pos: [0, -0.32 - 0.2, z0 + d * 1.5] as const },
    ]
  }, [])
  const material = useMemo(() => patchCottageGlow(new MeshLambertMaterial({ vertexColors: true, flatShading: true })), [])
  return (
    <group name="Meadow_Plinth">
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geo} material={material} position={p.pos} castShadow receiveShadow />
      ))}
    </group>
  )
}
