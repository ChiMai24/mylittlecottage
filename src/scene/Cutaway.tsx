// Cottage cutaway: from the meadow the room is a closed stone cottage. When the
// camera comes within about 10 m of the room, the roof lifts away and fades, the
// front wall slides down into the ground, and so does the side wall on the
// camera's side (with everything hung on it). Past about 11 m they all come
// back. The back wall never moves.
//
// The sun's shadow inside doesn't change while a side wall is down: a
// shadow-only stand-in box keeps casting that wall's shadow, so the room stays
// lit only through the window, matching the bake (done with both side walls
// up and the roof and front wall left out).

import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BoxGeometry, Mesh, MeshBasicMaterial, Object3D, Vector3, type Material, type MeshStandardMaterial } from 'three'

/** Room centre the cutaway distance is measured from. */
const CENTRE = new Vector3(0, 1.5, 0)
/** Closer than this the cottage opens; it closes again only beyond FAR (hysteresis). */
const NEAR = 10
const FAR = 11
/** Camera x beyond which the side wall on that side hides, and back inside which it returns. */
const SIDE_HIDE_X = 1.0
const SIDE_SHOW_X = 0.85

/** Walls sink this far (they're 3.10 m tall; the top ends just under the floor). */
const SLIDE = 3.2
/** The roof rises this far as it fades. */
const LIFT = 1.5
const SECONDS = 0.9

/** Shadow-only layer: drawn into the sun's shadow map, never on screen. */
export const SHADOW_ONLY_LAYER = 1

type PartName = 'Roof' | 'Wall_Front' | 'Wall_Left' | 'Wall_Right'
type Part = {
  name: PartName
  /** -1 / +1 for the side walls: hides only when the camera is on that side. */
  side?: -1 | 1
  node: Object3D | null
  baseY: number
  /** 0 = in place, 1 = fully hidden. */
  t: number
  hidden: boolean
  /** The roof's materials, faded out as it lifts. */
  fade?: MeshStandardMaterial[]
}

const PARTS: Pick<Part, 'name' | 'side'>[] = [
  { name: 'Roof' },
  { name: 'Wall_Front' },
  { name: 'Wall_Left', side: -1 },
  { name: 'Wall_Right', side: 1 },
]

const ease = (t: number) => t * t * (3 - 2 * t)

let wallsHeld: 'all' | 'sides' | null = null
/**
 * Keep walls up whatever the camera does (the tour); the roof still lifts away.
 * `sides` leaves the front wall to the usual rule, for the view in from the front.
 */
export const holdWallsUp = (which: 'all' | 'sides' | null) => {
  wallsHeld = which
}

/** The roof fades by dithering (alpha hash), so it stays in the opaque pass and never sorts wrongly. */
function fadeMaterials(node: Object3D) {
  const set = new Set<MeshStandardMaterial>()
  node.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Material[]) {
      const std = m as MeshStandardMaterial
      if (!std.alphaHash) {
        std.alphaHash = true
        std.needsUpdate = true
      }
      set.add(std)
    }
  })
  return [...set]
}

export function Cutaway({ shadows }: { shadows: boolean }) {
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const parts = useRef<Part[]>(PARTS.map((p) => ({ ...p, node: null, baseY: 0, t: 0, hidden: false })))
  const open = useRef(false)

  useFrame(({ camera }, dt) => {
    const dist = camera.position.distanceTo(CENTRE)
    if (!open.current && dist < NEAR) open.current = true
    else if (open.current && dist > FAR) open.current = false

    let moving = false
    for (const p of parts.current) {
      if (!p.node) {
        p.node = scene.getObjectByName(p.name) ?? null
        if (!p.node) continue
        p.baseY = p.node.position.y
        if (p.name === 'Roof') p.fade = fadeMaterials(p.node)
      }
      // the material patch may swap the roof's materials (when lightmaps arrive); keep fading the current ones
      if (p.fade && p.t > 0 && p.t < 1) p.fade = fadeMaterials(p.node)

      if (p.side ? wallsHeld : p.name === 'Wall_Front' && wallsHeld === 'all') p.hidden = false
      else if (!p.side) p.hidden = open.current
      else {
        const x = camera.position.x * p.side // positive on this wall's side
        if (!p.hidden && open.current && x > SIDE_HIDE_X) p.hidden = true
        else if (p.hidden && (!open.current || x < SIDE_SHOW_X)) p.hidden = false
      }

      const goal = p.hidden ? 1 : 0
      if (p.t === goal) continue
      p.t = goal > p.t ? Math.min(1, p.t + dt / SECONDS) : Math.max(0, p.t - dt / SECONDS)
      const k = ease(p.t)
      if (p.fade) {
        p.node.position.y = p.baseY + LIFT * k
        for (const m of p.fade) m.opacity = 1 - k
      } else {
        p.node.position.y = p.baseY - SLIDE * k
      }
      p.node.visible = p.t < 1 // fully hidden: skip drawing it (and its lights, bulbs, shadows)
      moving = true
    }
    // the shadow maps are static; redraw them while anything moves
    if (moving) gl.shadowMap.needsUpdate = true
  })

  return (
    <group name="WallShadowStandIns">
      {([-1, 1] as const).map((sign) => (
        <ShadowStandIn key={sign} x={sign * 1.41} enabled={shadows} />
      ))}
    </group>
  )
}

/** A box the size of a side wall that only casts the sun's shadow. */
function ShadowStandIn({ x, enabled }: { x: number; enabled: boolean }) {
  const mesh = useMemo(() => {
    // Wall_*_Body bounds: 0.12 m thick, y 0–3.1, z −2.31–2.25
    const m = new Mesh(new BoxGeometry(0.12, 3.1, 4.56), new MeshBasicMaterial())
    m.position.set(x, 1.55, -0.03)
    m.layers.set(SHADOW_ONLY_LAYER)
    m.name = `ShadowStandIn_${x < 0 ? 'Left' : 'Right'}`
    return m
  }, [x])
  mesh.castShadow = enabled
  return <primitive object={mesh} />
}
