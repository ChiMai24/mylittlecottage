// Sims-style cutaway: when the camera swings round to the left or right of the
// room, or a side wall stands between the camera and what it's looking at,
// that wall (and everything hung on it) slides down into the floor, and it
// rises again when the camera leaves.
//
// The sun's shadow doesn't change while a wall is down: a shadow-only stand-in
// box keeps casting the wall's shadow, so the room stays lit only through the
// window, matching the bake (which is done with both walls up).

import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BoxGeometry, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three'

/** How far a wall sinks (it's 3.10 m tall; its top ends just under the floor surface). */
const SLIDE = 3.2
const SLIDE_SECONDS = 0.9
/** Camera bearing round the room (degrees from straight in front) that lowers / raises a wall. */
const DOWN_AT = 40
const UP_AT = 32
/** The wall's outer face; the camera must be beyond it for the wall to be in the way. */
const OUTER_X = 1.47
/** Wall extent along z and its height (Wall_*_Body bounds). */
const WALL_Z: [number, number] = [-2.31, 2.25]
const WALL_TOP = 3.1

/**
 * Does the wall stand between the camera and the point it orbits? (Zoomed in
 * close, a wall can block the view without the camera being far round to its side.)
 * `slack` widens the wall a little, so a lowered wall doesn't pop up at the edge.
 */
function blocksView(cam: Vector3, target: Vector3, sign: number, slack: number) {
  const x = sign * 1.41
  if ((cam.x - x) * sign <= 0 || (target.x - x) * sign >= 0) return false // not on opposite sides
  const k = (x - cam.x) / (target.x - cam.x)
  const z = cam.z + (target.z - cam.z) * k
  const y = cam.y + (target.y - cam.y) * k
  return z > WALL_Z[0] - slack && z < WALL_Z[1] + slack && y < WALL_TOP + slack
}

/** Shadow-only layer: drawn into the sun's shadow map, never on screen. */
export const SHADOW_ONLY_LAYER = 1

type Side = { name: 'Wall_Left' | 'Wall_Right'; sign: -1 | 1 }
const SIDES: Side[] = [
  { name: 'Wall_Left', sign: -1 },
  { name: 'Wall_Right', sign: 1 },
]

type WallState = { node: Object3D | null; baseY: number; t: number; down: boolean }

const ease = (t: number) => t * t * (3 - 2 * t)

export function SlidingWalls({ shadows }: { shadows: boolean }) {
  const scene = useThree((s) => s.scene)
  const gl = useThree((s) => s.gl)
  const walls = useRef<WallState[]>(SIDES.map(() => ({ node: null, baseY: 0, t: 0, down: false })))

  const controls = useThree((s) => s.controls) as unknown as { target: Vector3 } | null
  useFrame(({ camera }, dt) => {
    const target = controls?.target
    const bearing = (Math.atan2(camera.position.x, camera.position.z) * 180) / Math.PI
    let moving = false
    SIDES.forEach((side, i) => {
      const w = walls.current[i]
      if (!w.node) {
        w.node = scene.getObjectByName(side.name) ?? null
        if (!w.node) return
        w.baseY = w.node.position.y
      }
      // positive when the camera is round on this wall's side
      const toward = bearing * side.sign
      const outside = camera.position.x * side.sign > OUTER_X
      const inTheWay = (slack: number) => !!target && blocksView(camera.position, target, side.sign, slack)
      if (!w.down && outside && (toward > DOWN_AT || inTheWay(-0.15))) w.down = true
      else if (w.down && (!outside || (toward < UP_AT && !inTheWay(0.3)))) w.down = false

      const goal = w.down ? 1 : 0
      if (w.t === goal) return
      w.t = goal > w.t ? Math.min(1, w.t + dt / SLIDE_SECONDS) : Math.max(0, w.t - dt / SLIDE_SECONDS)
      w.node.position.y = w.baseY - SLIDE * ease(w.t)
      w.node.visible = w.t < 1 // fully down: skip drawing it (and its lamp, bulbs, shadows)
      moving = true
    })
    // the night lamps' shadow maps are static; redraw them while a wall moves
    if (moving) gl.shadowMap.needsUpdate = true
  })

  return (
    <group name="WallShadowStandIns">
      {SIDES.map((s) => (
        <ShadowStandIn key={s.name} x={s.sign * 1.41} enabled={shadows} />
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
