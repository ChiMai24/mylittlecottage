// Runs the guided tour in the scene: walks the avatar to each stop (the camera
// following), then turns her to the stop, frames them both, and shows the
// stop's line until the visitor presses Next. Ends facing the visitor with
// "Click me if you want to chat!".

import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { Vector3, type PerspectiveCamera } from 'three'
import { tourLines } from '../content/lines'
import { followCamera, frameView, glideCamera, holdControls } from '../interaction/cameraGlide'
import { avatarPose, avatarState, clearBubble, faceTowards, holdClip, readingSeconds, say, stopWalking, walkTo } from './store'
import { endTour, setTourPhase, TOUR_STOPS, tourState } from './tour'

const LINE_SECONDS = 600 // a tour line stays up until Next

/**
 * A raised three-quarter view of her and what she's showing: from the side of
 * the line between them, leaning toward the room's open front, far enough back
 * that both fit across the screen (narrow phone screens need more distance).
 */
function frameStop(lookAt: [number, number, number], camera: PerspectiveCamera, view?: [number, number, number]): [Vector3, Vector3] {
  const look = new Vector3(...lookAt)
  const her = avatarPose.position.clone().setY(avatarPose.position.y + 1.0)
  const centre = her.clone().lerp(look, 0.5)
  const across = new Vector3(look.x - her.x, 0, look.z - her.z)
  const span = across.length()
  const side = new Vector3(-across.z, 0, across.x).normalize()
  if (side.z < 0) side.negate() // the side facing the open front
  const dir = view ? new Vector3(...view) : side.multiplyScalar(0.6).add(new Vector3(0, 0, 0.8)).normalize().setY(0.6)
  const tanV = Math.tan(((camera.fov * Math.PI) / 180) / 2)
  const tanH = tanV * camera.aspect
  const dist = Math.max(2.4, Math.max((span / 2 + 0.6) / tanH, 1.1 / tanV) * 1.3)
  const { toPos, toTarget } = frameView(centre, dir, dist, camera, false)
  return [toPos, toTarget]
}

export function TourDriver() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const run = useRef({ active: false, walkId: -1, walkFor: -1, shownFor: '', endingAt: 0 })
  const head = useRef(new Vector3())

  useFrame(() => {
    const t = tourState()
    const r = run.current

    // start and stop
    if (t.active && !r.active) {
      r.active = true
      r.walkFor = -1
      r.shownFor = ''
      holdControls(true)
    }
    if (!t.active && r.active) {
      r.active = false
      followCamera(null)
      holdControls(false)
      holdClip(null)
      if (r.endingAt === 0) {
        stopWalking()
        clearBubble()
      }
      r.endingAt = 0
      return
    }
    if (!t.active) return

    const stop = TOUR_STOPS[t.stop]
    if (t.phase === 'walking') {
      if (r.walkFor !== t.stop) {
        r.walkFor = t.stop
        clearBubble()
        holdClip(null)
        r.walkId = walkTo(stop.stand[0], stop.stand[1], true)
        followCamera(() => head.current.copy(avatarPose.position).setY(avatarPose.position.y + 1.0))
      }
      if (avatarState().arrived === r.walkId) {
        followCamera(null)
        setTourPhase('talking')
        faceTowards(stop.look[0], stop.look[2])
        // frame her and the thing she's showing, from the room's open side
        glideCamera(...frameStop(stop.look, camera, stop.view), 1.4)
      }
      return
    }

    if (t.phase === 'talking') {
      const key = `${t.stop}:${t.line}`
      if (r.shownFor !== key) {
        r.shownFor = key
        say(tourLines(stop.id)[t.line], LINE_SECONDS)
        holdClip('talk')
        setTimeout(() => {
          if (tourState().phase === 'talking') holdClip(null)
        }, 2600)
      }
      return
    }

    if (t.phase === 'ending' && r.endingAt === 0) {
      // turn to the visitor, frame her, and invite a chat
      r.endingAt = performance.now()
      const her = avatarPose.position.clone().setY(avatarPose.position.y + 1.1)
      const dir = new Vector3().subVectors(camera.position, her).setY(0).normalize().setY(0.25)
      const { toPos, toTarget } = frameView(her, dir, 2.4, camera, false)
      glideCamera(toPos, toTarget, 1.4, () => endTour())
      faceTowards(toPos.x, toPos.z)
      say(tourLines('end')[0], readingSeconds(tourLines('end')[0], 6))
      holdClip('talk')
      setTimeout(() => holdClip(null), 2000)
    }
  })

  return null
}
