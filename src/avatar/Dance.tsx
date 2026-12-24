// "Make Chi dance": she dances once through (about 50 s) right where she's
// standing, in the room or outside, facing the visitor (Chi's request: she never
// walks to a better spot first). The camera glides round to face her, from an
// angle with nothing in the way. It ends when the dance is over, with the
// button, or when a visitor chats with her, sends her somewhere, sits down to
// read with her or starts the tour. If she was spending time by the pond, she
// goes back there.

import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { Raycaster, Vector3, type Object3D, type PerspectiveCamera } from 'three'
import { chatState } from '../chat/store'
import { glideCamera } from '../interaction/cameraGlide'
import { BASE } from '../meadow/field'
import { playState } from '../play/store'
import { avatarGroundY, insideRoom } from './ground'
import { atPond, goToPond } from './PondLife'
import { avatarPose, avatarState, clearBubble, lastWalkId, perform, setDancing, stayHere } from './store'
import { tourActive } from './tour'

/** How far off the camera watches from: outside, and in the room (nearest first is best). */
const DISTANCE = 4
const ROOM_DISTANCES = [3.3, 2.6, 2]
/** In the room: turned this far from straight on, and this high (metres). */
const ROOM_ANGLES = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8]
const ROOM_HEIGHTS = [1.35, 1.9]
/** The parts of her that should be in clear view (heights above her feet), most important first. */
const SEEN = [1.2, 0.75, 0.3]

/** Is (x, z) over the cottage, grown by `margin`? */
const overCottage = (x: number, z: number, margin: number) => Math.abs(x) < BASE.x + margin && z > BASE.zBack - margin && z < BASE.zFront + margin

const ray = new Raycaster()
/** From the room's open side, at the first angle where no furniture hides her (or the one that hides least). */
function roomView(her: Vector3, furniture: Object3D | undefined) {
  let best = new Vector3(her.x, her.y + ROOM_HEIGHTS[0], her.z + ROOM_DISTANCES[0])
  let most = -1
  for (const dist of ROOM_DISTANCES)
    for (const height of ROOM_HEIGHTS)
      for (const angle of ROOM_ANGLES) {
        const from = new Vector3(her.x + Math.sin(angle) * dist, her.y + height, her.z + Math.cos(angle) * dist)
        if (Math.abs(from.x) > 0.95) continue // in a wall, or outside one
        let seen = 0
        for (const h of SEEN) {
          const to = new Vector3(her.x, her.y + h, her.z).sub(from)
          ray.set(from, to.clone().normalize())
          ray.far = to.length() - 0.25
          if (furniture && ray.intersectObject(furniture, true).length) break
          seen++
        }
        if (seen === SEEN.length) return from
        if (seen > most) {
          most = seen
          best = from
        }
      }
  return best
}

/** Outside: from the visitor's side if the cottage isn't in the way, else swung round it. */
function outdoorView(her: Vector3, camera: PerspectiveCamera) {
  const start = Math.atan2(camera.position.x - her.x, camera.position.z - her.z)
  // she can stand right by the wall, so only what's a step away from her counts
  const clear = (a: number) => {
    for (let d = 0.6; d <= DISTANCE; d += 0.2) if (overCottage(her.x + Math.sin(a) * d, her.z + Math.cos(a) * d, 0.1)) return false
    return true
  }
  let angle = start
  for (let turn = 0; turn <= Math.PI; turn += 0.15) {
    const side = [start + turn, start - turn].find(clear)
    if (side !== undefined) {
      angle = side
      break
    }
  }
  const from = new Vector3(her.x + Math.sin(angle) * DISTANCE, 0, her.z + Math.cos(angle) * DISTANCE)
  from.y = Math.max(her.y + 1.3, avatarGroundY(from.x, from.z) + 0.5)
  return from
}

export function Dance() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const scene = useThree((s) => s.scene)
  const run = useRef({ on: false, stayId: -1, started: false, pond: false })

  useFrame(() => {
    const r = run.current
    const s = avatarState()
    const stop = () => {
      r.on = false
      if (s.dancing) setDancing(false)
      if (s.performing === 'dance') perform(null)
    }

    if (s.dancing && !r.on) {
      if (!avatarPose.ready || tourActive()) return setDancing(false)
      const pond = atPond()
      clearBubble()
      Object.assign(r, { on: true, started: false, pond, stayId: stayHere() })
      return
    }
    if (!r.on) return

    // a visitor has something else in mind for her
    if (r.stayId !== lastWalkId() || tourActive() || chatState().open || playState().mode === 'cozy') return stop()

    if (s.dancing && !r.started) {
      if (avatarPose.moving) return // halfway through the magic door: let her come out
      r.started = true
      perform('dance')
      const her = avatarPose.position
      const from = insideRoom(her.x, her.z) ? roomView(her, scene.getObjectByName('Furniture')) : outdoorView(her, camera)
      glideCamera(from, new Vector3(her.x, her.y + 0.75, her.z), 1.6)
    } else if (!s.dancing || s.performing !== 'dance') {
      // the button, or the dance is over
      stop()
      if (r.pond) goToPond()
    }
  })
  return null
}
