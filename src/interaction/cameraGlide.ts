// One place that moves the camera by script: focus glides (objects, the avatar
// for chat, tour stops) and the tour's follow-cam. Orbit controls are paused
// while a glide runs, and stay paused while something holds them (the tour).

import { useFrame, useThree } from '@react-three/fiber'
import { Box3, Vector3, type PerspectiveCamera } from 'three'

type Controls = { target: Vector3; enabled: boolean; update: () => void }
type Glide = { fromPos: Vector3; fromTarget: Vector3; toPos: Vector3; toTarget: Vector3; t: number; seconds: number; onDone?: () => void }

let request: Omit<Glide, 'fromPos' | 'fromTarget' | 't'> | null = null
let follow: (() => Vector3) | null = null
let holds = 0
let bounds: Box3 | null = null

/** While set, scripted moves (glides and the follow-cam) keep the camera inside this box (the tour: inside the room). */
export function keepCameraIn(box: Box3 | null) {
  bounds = box
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/** Glide the camera to look from `toPos` at `toTarget`. */
export function glideCamera(toPos: Vector3, toTarget: Vector3, seconds = 1.1, onDone?: () => void) {
  request = { toPos, toTarget, seconds, onDone }
}

/** While set, the camera and its orbit point drift along to keep this point (the avatar) in view. */
export function followCamera(target: (() => Vector3) | null) {
  follow = target
}

/** Keep the orbit controls paused (the tour) until released. */
export function holdControls(on: boolean) {
  holds = Math.max(0, holds + (on ? 1 : -1))
}

/**
 * Where to put the camera to frame a point: `dist` metres along `dir` from it,
 * shifted so it sits left of the desktop side panel, or above the phone sheet.
 */
export function frameView(centre: Vector3, dir: Vector3, dist: number, camera: PerspectiveCamera, panel = true) {
  const toTarget = centre.clone()
  const toPos = centre.clone().addScaledVector(dir.clone().normalize(), dist)
  if (panel) {
    const halfFov = ((camera.fov * Math.PI) / 180) / 2
    const phone = window.innerWidth < 700
    const right = new Vector3().subVectors(toTarget, toPos).cross(camera.up).normalize()
    const offset = phone
      ? new Vector3(0, -Math.tan(halfFov) * dist * 0.4, 0)
      : right.multiplyScalar(Math.tan(halfFov) * camera.aspect * dist * 0.3)
    toTarget.add(offset)
    toPos.add(offset)
  }
  toPos.y = Math.max(toPos.y, 0.25)
  return { toPos, toTarget }
}

const glideState = { current: null as Glide | null }
let wasBusy = false

/** Is a scripted camera move running? */
export const cameraBusy = () => !!glideState.current || !!request || holds > 0

export function CameraGlide() {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as unknown as Controls | null

  useFrame((_, dt) => {
    if (!controls) return
    if (request) {
      glideState.current = { ...request, fromPos: camera.position.clone(), fromTarget: controls.target.clone(), t: 0 }
      request = null
    }
    const g = glideState.current
    if (g) {
      g.t = Math.min(1, g.t + Math.min(dt, 0.05) / g.seconds)
      const k = easeInOut(g.t)
      camera.position.lerpVectors(g.fromPos, g.toPos, k)
      controls.target.lerpVectors(g.fromTarget, g.toTarget, k)
      camera.lookAt(controls.target)
      if (g.t >= 1) {
        glideState.current = null
        g.onDone?.()
      }
    } else if (follow) {
      // ease the orbit point toward the followed point, carrying the camera along
      const want = follow()
      const step = new Vector3().subVectors(want, controls.target).multiplyScalar(1 - Math.exp(-dt * 2.5))
      controls.target.add(step)
      camera.position.add(step)
      camera.lookAt(controls.target)
    }
    if (bounds && (g || follow) && !bounds.containsPoint(camera.position)) {
      bounds.clampPoint(camera.position, camera.position)
      camera.lookAt(controls.target)
    }
    // pause the orbit controls only on our own changes (the door fly-in pauses them too)
    const busy = !!glideState.current || holds > 0
    if (busy !== wasBusy) {
      wasBusy = busy
      controls.enabled = !busy
      if (!busy) controls.update()
    }
  })
  return null
}
