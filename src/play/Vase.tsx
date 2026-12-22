// The vase by the window: a little low-poly vase on the bedside cart that
// appears with the first flower a visitor picks in the meadow and holds their
// bouquet (its colours are saved in their browser).

import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, InstancedMesh, LatheGeometry, MeshStandardMaterial, Object3D, Vector2 } from 'three'
import { blossomGeometry, stemGeometry } from '../meadow/Flora'
import { mulberry32 } from '../meadow/noise'
import { patchRoomMaterial } from '../scene/roomMaterials'
import { usePlay, VASE_HOLDS } from './store'

/** On the cart, on the window's side of the green lamp. */
const AT = [0.062, 0.731, -1.945] as const
const NECK = 0.098

export function Vase() {
  const { bouquet } = usePlay()
  const stems = useRef<InstancedMesh>(null)
  const heads = useRef<InstancedMesh>(null)
  const { vase, stem, head, glaze, green, petals } = useMemo(() => {
    const make = (o: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
      const m = new MeshStandardMaterial(o)
      patchRoomMaterial(m)
      return m
    }
    const profile = [[0, 0], [0.024, 0], [0.034, 0.022], [0.036, 0.045], [0.026, 0.075], [0.018, 0.09], [0.022, 0.102], [0.017, 0.1], [0.013, 0.088]]
    return {
      vase: new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 10),
      stem: stemGeometry(),
      head: blossomGeometry(),
      glaze: make({ color: '#f6dfe6', roughness: 0.35, flatShading: true }),
      green: make({ color: '#4f9a35', roughness: 0.9 }),
      petals: make({ vertexColors: true, roughness: 0.9 }),
    }
  }, [])

  useLayoutEffect(() => {
    if (!stems.current || !heads.current) return
    const o = new Object3D()
    const c = new Color()
    bouquet.forEach((colour, i) => {
      // the same flower always stands the same way: later ones fill in around the first
      const rand = mulberry32(100 + i)
      const a = i * 2.4
      const lean = 0.12 + 0.42 * Math.sqrt(i / VASE_HOLDS) + rand() * 0.08
      o.position.set(Math.cos(a) * 0.007, NECK - 0.03, Math.sin(a) * 0.007)
      o.rotation.set(Math.sin(a) * lean, rand() * 6, -Math.cos(a) * lean, 'ZXY')
      o.scale.setScalar(0.105 + rand() * 0.045 - 0.02 * (i / VASE_HOLDS))
      o.updateMatrix()
      stems.current!.setMatrixAt(i, o.matrix)
      heads.current!.setMatrixAt(i, o.matrix)
      heads.current!.setColorAt(i, c.set(colour))
    })
    for (const m of [stems.current, heads.current]) {
      m.count = bouquet.length
      m.instanceMatrix.needsUpdate = true
    }
    if (heads.current.instanceColor) heads.current.instanceColor.needsUpdate = true
  }, [bouquet])

  return (
    <group name="FlowerVase" position={AT} visible={bouquet.length > 0}>
      <mesh name="FlowerVase_Body" geometry={vase} material={glaze} receiveShadow />
      {/* a roomy click target round the vase and its flowers */}
      <mesh name="FlowerVase_Hit" userData={{ noGlow: true }} position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.075, 0.045, 0.26, 8]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <instancedMesh ref={stems} args={[stem, green, VASE_HOLDS]} frustumCulled={false} raycast={() => {}} userData={{ noGlow: true }} />
      <instancedMesh ref={heads} args={[head, petals, VASE_HOLDS]} frustumCulled={false} raycast={() => {}} userData={{ noGlow: true }} />
    </group>
  )
}
