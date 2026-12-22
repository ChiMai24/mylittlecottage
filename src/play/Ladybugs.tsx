// Five tiny ladybugs hidden around the room. Clicking one sends it flying off;
// finding all five unlocks Chi's note (content/ladybug-note.md). Each sits on
// a real surface, found by a ray when the room loads, and the one on the wall
// belongs to its wall, so it slides away with it.

import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Raycaster, SphereGeometry, Vector3 } from 'three'
import { patchRoomMaterial } from '../scene/roomMaterials'
import { LADYBUGS, playState, type LadybugId } from './store'

/** A ray to each hiding place: the object it lands on, where from, and which way. `turn`: which way the bug points. */
const HIDING: Record<LadybugId, { on: string; from: [number, number, number]; dir: [number, number, number]; turn: number }> = {
  monitor: { on: 'Monitor', from: [1.17, 2, -1.5], dir: [0, -1, 0], turn: 1.2 },
  boots: { on: 'ShoeRack', from: [-1.3, 2, 1.8], dir: [0, -1, 0], turn: 2.4 },
  pillow: { on: 'XOPillow', from: [0.52, 2, -2.23], dir: [0, -1, 0], turn: 0.4 },
  frame: { on: 'Poster_OliveYou', from: [0, 1.47, -0.589], dir: [-1, 0, 0], turn: 0.3 },
  books: { on: 'SideTableSet', from: [1.21, 2, 0.9], dir: [0, -1, 0], turn: 4 },
}
const LENGTH = 0.019
const FLY_SECONDS = 1.8

/** One low-poly ladybug, its belly at the origin, facing +z, one unit long. */
function bugGeometry() {
  const pos: number[] = []
  const col: number[] = []
  const red = new Color('#e0302a')
  const black = new Color('#231a1c')
  const white = new Color('#fff4ec')
  const dome = (r: [number, number, number], c: [number, number, number], colour: (x: number, y: number, z: number) => Color) => {
    const g = new SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed()
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i += 3) {
      const m = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)])
      const mid = [0, 1, 2].map((k) => (m[0][k] + m[1][k] + m[2][k]) / 3)
      const shade = colour(mid[0], mid[1], mid[2])
      for (const v of m) {
        pos.push(v[0] * r[0] + c[0], v[1] * r[1] + c[1], v[2] * r[2] + c[2])
        col.push(shade.r, shade.g, shade.b)
      }
    }
  }
  const spots = [[0.5, 0.35], [0.55, -0.3], [0.3, -0.75]]
  dome([0.4, 0.34, 0.46], [0, 0, -0.06], (x, _y, z) => (Math.abs(x) < 0.09 || spots.some(([sx, sz]) => Math.hypot(Math.abs(x) - sx, z - sz) < 0.24) ? black : red))
  dome([0.22, 0.22, 0.17], [0, 0, 0.38], () => black)
  for (const s of [-1, 1]) dome([0.06, 0.06, 0.05], [s * 0.12, 0.13, 0.46], () => white)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

type Bug = { id: LadybugId; group: Group; body: Mesh; hit: Mesh; home: Vector3; out: Vector3; flying: number }

export function Ladybugs() {
  const scene = useThree((s) => s.scene)
  const holder = useRef<Group>(null)
  const placed = useRef(false)

  const bugs = useMemo(() => {
    const geometry = bugGeometry()
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, flatShading: true })
    patchRoomMaterial(material)
    const hidden = new MeshBasicMaterial({ visible: false })
    const target = new SphereGeometry(0.03, 8, 6)
    return LADYBUGS.map((id): Bug => {
      const group = new Group()
      group.name = `Ladybug_${id}`
      const body = new Mesh(geometry, material)
      body.scale.setScalar(LENGTH)
      body.raycast = () => {}
      const hit = new Mesh(target, hidden) // a bit bigger than the bug: it's tiny
      hit.name = `LadybugHit_${id}`
      group.add(body, hit)
      return { id, group, body, hit, home: new Vector3(), out: new Vector3(0, 1, 0), flying: 0 }
    })
  }, [])

  const place = () => {
    if (!scene.getObjectByName('Furniture') || !holder.current) return
    scene.updateMatrixWorld(true)
    const ray = new Raycaster()
    for (const b of bugs) {
      const h = HIDING[b.id]
      const on = scene.getObjectByName(h.on)
      ray.set(new Vector3(...h.from), new Vector3(...h.dir))
      const land = on && ray.intersectObject(on, true).find((i) => i.face && !/glass/i.test(i.object.name))
      if (!on || !land) continue
      b.out.copy(land.face!.normal).transformDirection(land.object.matrixWorld)
      b.group.position.copy(land.point)
      b.group.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.out).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), h.turn))
      holder.current.add(b.group)
      const wall = scene.getObjectByName('Wall_Left')
      for (let o: typeof on | null = on; o; o = o.parent) if (o === wall) wall!.attach(b.group)
      b.home.copy(b.group.position)
      b.group.visible = !playState().found.includes(b.id)
    }
    placed.current = true
  }

  useFrame(({ clock }, dt) => {
    if (!placed.current) return place()
    const { found } = playState()
    const t = clock.elapsedTime
    bugs.forEach((b, i) => {
      if (found.includes(b.id)) {
        if (!b.group.visible) return
        // off it goes, in a widening spiral
        b.flying = Math.min(1, b.flying + Math.min(dt, 0.05) / FLY_SECONDS)
        const f = b.flying
        b.body.position.set(Math.sin(f * 14) * 0.07 * f, 0.04 + f * f * 0.5, Math.cos(f * 14) * 0.07 * f)
        b.body.rotation.y = f * 14
        b.body.scale.setScalar(LENGTH * (1 + f) * (f > 0.8 ? (1 - f) * 5 : 1))
        if (f >= 1) b.group.visible = false
      } else {
        if (!b.group.visible || b.flying) {
          b.flying = 0
          b.group.visible = true
          b.body.position.set(0, 0, 0)
          b.body.scale.setScalar(LENGTH)
        }
        // now and then a wiggle, so a sharp eye can spot it
        const w = (t + i * 2.3) % 7
        b.body.rotation.y = w < 0.7 ? Math.sin(w * 27) * 0.28 : 0
      }
    })
  })

  return <group ref={holder} name="Ladybugs" />
}
