// The cottage's fake front door (Wall_Left_Door, outside the left wall) is a
// click target: hovering it brightens it a little and says "Come in"; clicking
// glides the camera round to the door and through it into the room. On the way
// in, the cutaway lowers the left wall, so the camera passes over it, and the
// wall rises again behind once the camera is inside.
//
// The click target is an invisible box over the door (testing a box is far
// cheaper than the wall's meshes), parented to Wall_Left so it moves with it.

import { Html } from '@react-three/drei'
import { createPortal, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useRef, useState } from 'react'
import { playSound } from '../audio/sfx'
import { tourActive } from '../avatar/tour'
import { cameraBusy } from '../interaction/cameraGlide'
import { Box3, CatmullRomCurve3, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three'

/** Where the camera ends up inside (just right of the left wall, so it rises again) and what it looks at: the whole room. */
const END_CAMERA = new Vector3(-0.7, 1.8, 2.15)
const END_TARGET = new Vector3(0.1, 0.95, -0.9)
/** The door's hover lift. */
const HOVER_GLOW = '#fff4dc'
const HOVER_INTENSITY = 0.14

type Controls = { target: Vector3; enabled: boolean; update: () => void }
type Door = { wall: Object3D; mesh: Mesh; baseY: number; centre: Vector3; size: Vector3; local: Vector3 }
type Flight = { cam: CatmullRomCurve3; look: CatmullRomCurve3; t: number; seconds: number; onDone?: () => void }

let flyRequest: { onDone?: () => void } | null = null
/** Fly the camera through the front door into the room (the tour going inside). */
export function flyThroughDoor(onDone?: () => void) {
  flyRequest = { onDone }
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export function DoorFlyIn() {
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as Controls | null
  const [door, setDoor] = useState<Door | null>(null)
  const [hovered, setHovered] = useState(false)
  const flight = useRef<Flight | null>(null)

  // find the door once the room has loaded
  useFrame(() => {
    if (door) return
    const wall = scene.getObjectByName('Wall_Left')
    const mesh = scene.getObjectByName('Wall_Left_Door') as Mesh | undefined
    if (!wall || !mesh) return
    wall.updateMatrixWorld(true)
    const box = new Box3().setFromObject(mesh)
    const centre = box.getCenter(new Vector3())
    const size = box.getSize(new Vector3())
    setDoor({ wall, mesh, baseY: wall.position.y, centre, size, local: wall.worldToLocal(centre.clone()) })
  })

  /** The door is only clickable while its wall is fully up (not mid-slide or sunk under the meadow). */
  const doorShown = () => !!door && door.wall.visible && Math.abs(door.wall.position.y - door.baseY) < 0.01

  const glow = (on: boolean) => {
    if (!door) return
    for (const m of [door.mesh.material].flat() as MeshStandardMaterial[]) {
      if (!m.isMeshStandardMaterial) continue
      m.emissive.set(on ? HOVER_GLOW : '#000000')
      m.emissiveIntensity = on ? HOVER_INTENSITY : 1
    }
  }
  const hover = (on: boolean) => {
    setHovered(on)
    glow(on)
    document.body.style.cursor = on ? 'pointer' : ''
  }

  const flyIn = (onDone?: () => void) => {
    if (!door || !controls) return onDone?.()
    const d = door.centre
    const start = camera.position.clone()
    // straight out from the door, then through the doorway, then into the room
    const approach = new Vector3(d.x - 1.9, 1.55, d.z)
    const doorway = new Vector3(d.x + 0.3, 1.55, d.z)
    const points = [start]
    // coming from the far side of the cottage: swing round its front or back corner, not through it
    if (start.x > d.x - 1) points.push(new Vector3(-4.2, Math.max(2.0, Math.min(start.y, 4)), start.z >= -0.5 ? 4.6 : -4.8))
    points.push(approach, doorway, END_CAMERA.clone())
    const cam = new CatmullRomCurve3(points, false, 'centripetal')
    const look = new CatmullRomCurve3(
      [controls.target.clone(), new Vector3(d.x + 1.6, 1.35, d.z), new Vector3(d.x + 2.6, 1.2, d.z - 0.6), END_TARGET.clone()],
      false,
      'centripetal',
    )
    const seconds = Math.min(4, Math.max(2.2, 1.4 + cam.getLength() * 0.11))
    flight.current = { cam, look, t: 0, seconds, onDone }
    controls.enabled = false
    hover(false)
  }

  useFrame((_, dt) => {
    if (flyRequest && door && controls) {
      const { onDone } = flyRequest
      flyRequest = null
      flyIn(onDone)
    }
    const f = flight.current
    if (!f || !controls) return
    f.t = Math.min(1, f.t + Math.min(dt, 0.05) / f.seconds)
    const k = easeInOut(f.t)
    f.cam.getPointAt(k, camera.position)
    f.look.getPointAt(k, controls.target)
    camera.lookAt(controls.target)
    if (f.t >= 1) {
      flight.current = null
      controls.enabled = !cameraBusy() // the tour keeps them paused
      controls.update()
      f.onDone?.()
    }
  })

  if (!door) return null
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || !doorShown() || flight.current || tourActive()) return // a drag to orbit, or the wall is down
    e.stopPropagation()
    playSound('door')
    flyIn()
  }
  return createPortal(
    <group position={door.local}>
      <mesh
        name="DoorHitArea"
        onClick={onClick}
        onPointerOver={(e) => {
          if (!doorShown() || flight.current || tourActive()) return
          e.stopPropagation()
          hover(true)
        }}
        onPointerOut={() => hovered && hover(false)}
      >
        <boxGeometry args={[Math.max(door.size.x, 0.1) + 0.04, door.size.y, door.size.z]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      {hovered && (
        <Html position={[-0.25, door.size.y / 2 + 0.18, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="door-tip">Come in</div>
        </Html>
      )}
    </group>,
    door.wall,
  )
}
