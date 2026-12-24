// Runs the guided tour in the scene.
//
// Entering: if she's outside, she walks in through the magic front door while
// the camera flies in through it after her.
// Introduction: the camera pulls back to a wide view of the whole room from
// the front (the front wall is down for it) and she stands in the middle.
// Every other stop: the camera glides to the stop's view as she walks there.
// From then on every wall stays up and the camera stays inside the room.
// When she arrives she turns to the camera and says the stop's lines one after
// another; the last stays until the visitor presses Next.
// She says goodbye where she is, at the bookshelf, and the visitor is free to
// look around at once. Then she heads out to the pond (PondLife.tsx).

import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { Box3, Vector3, type PerspectiveCamera } from 'three'
import { tourLines } from '../content/lines'
import { followCamera, glideCamera, holdControls, keepCameraIn } from '../interaction/cameraGlide'
import { holdWallsUp } from '../scene/Cutaway'
import { flyThroughDoor } from '../scene/DoorFlyIn'
import { insideRoom } from './ground'
import { DOOR_INSIDE, DOOR_OUTSIDE } from './navigation'
import { goToPond } from './PondLife'
import { avatarPose, avatarState, clearBubble, holdClip, perform, sayLines, stopWalking, walkTo } from './store'
import { endTour, setTourPhase, TOUR_STOPS, tourState, type TourView } from './tour'

const STAYS = 600 // seconds: a stop's last line stays up until Next
const GLIDE = 1.8
/** Closer than this to the door outside, the camera stops following and flies in through it. */
const FLY_FROM = 1.3
/** When she starts at the door, she steps in this long after the camera sets off, so it sees her go in. */
const STEP_IN_DELAY = 1500

/** Inside the room, a little in from the walls: the camera stays in it after the introduction. */
const ROOM_BOX = new Box3(new Vector3(-1.26, 0.3, -2.15), new Vector3(1.26, 2.6, 2.16))

const cameraFor = (view: TourView): [Vector3, Vector3] => [new Vector3(...view.camera), new Vector3(...view.look)]

/** The site's field of view (App.tsx), and the widest the tour goes. */
const FOV = 40
const WIDEST = 75
/**
 * On narrow screens (phones held upright) the tour widens the lens so the
 * object and Chi beside it both fit across. The room is too small and full of
 * furniture for the camera to step back instead.
 */
function tourFov(aspect: number) {
  const half = Math.tan(((FOV / 2) * Math.PI) / 180) * Math.max(1, 1.5 / aspect)
  return Math.min(WIDEST, (Math.atan(half) * 360) / Math.PI)
}

export function TourDriver() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const fresh = { active: false, walkId: -1, stop: -1, view: null as TourView | null, framed: false, flying: false, flown: false, walkAt: 0, saidBye: false }
  const run = useRef(fresh)
  const head = useRef(new Vector3())

  useFrame((_, dt) => {
    const t = tourState()
    const r = run.current

    // the wider lens on phones stays on until she has finished her goodbye
    const touring = t.active ? t.phase !== 'entering' : r.saidBye && !!avatarState().bubble
    const fov = touring ? tourFov(camera.aspect) : FOV
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov += (fov - camera.fov) * Math.min(1, dt * 3)
      camera.updateProjectionMatrix()
    }

    // start and stop
    if (t.active && !r.active) {
      Object.assign(r, fresh, { active: true })
      holdControls(true)
      clearBubble()
      holdClip(null)
    }
    if (!t.active) {
      if (!r.active) return
      r.active = false
      followCamera(null)
      holdControls(false)
      holdWallsUp(null)
      keepCameraIn(null)
      if (!r.saidBye) {
        stopWalking()
        clearBubble()
      }
      goToPond()
      return
    }

    if (t.phase === 'entering') {
      const p = avatarPose.position
      const now = performance.now()
      const nearDoor = Math.hypot(p.x - DOOR_OUTSIDE.x, p.z - DOOR_OUTSIDE.z) < FLY_FROM
      if (r.walkId < 0 && r.walkAt === 0) {
        if (insideRoom(p.x, p.z)) {
          // already inside: straight to the first stop
          setTourPhase('walking')
          return
        }
        if (nearDoor) r.walkAt = now + STEP_IN_DELAY // waiting at the door: the camera sets off first
        else {
          // out in the meadow: follow her to the door
          r.walkId = walkTo(DOOR_INSIDE.x, DOOR_INSIDE.z, true)
          followCamera(() => head.current.copy(p).setY(p.y + 1.0))
        }
      }
      if (r.walkId < 0 && r.walkAt > 0 && now >= r.walkAt) r.walkId = walkTo(DOOR_INSIDE.x, DOOR_INSIDE.z, true)
      if (!r.flying && nearDoor) {
        r.flying = true
        followCamera(null)
        flyThroughDoor(() => (r.flown = true))
      }
      if (r.flown && r.walkId >= 0 && avatarState().arrived === r.walkId) setTourPhase('walking')
      return
    }

    const stop = TOUR_STOPS[t.stop]
    if (t.phase === 'walking') {
      if (r.stop !== t.stop) {
        r.stop = t.stop
        if (r.view !== stop.view) {
          r.view = stop.view
          r.framed = false
          clearBubble()
          r.walkId = walkTo(...stop.view.stand, true) // standing, she turns to the camera
          if (stop.view.fromFront) {
            holdWallsUp('sides')
            glideCamera(...cameraFor(stop.view), GLIDE, () => (r.framed = true))
          } else {
            // the front wall rises, and the camera is kept in, once it's inside
            const keepIn = () => {
              holdWallsUp('all')
              keepCameraIn(ROOM_BOX)
            }
            if (ROOM_BOX.containsPoint(camera.position)) keepIn()
            glideCamera(...cameraFor(stop.view), GLIDE, () => {
              keepIn()
              r.framed = true
            })
          }
        }
      }
      if (r.framed && avatarState().arrived === r.walkId) {
        setTourPhase('talking')
        sayLines(tourLines(stop.id), STAYS)
      }
      return
    }

    if (t.phase === 'ending' && !r.saidBye) {
      r.saidBye = true
      perform('wave')
      sayLines(tourLines('end'))
      endTour()
    }
  })

  return null
}
