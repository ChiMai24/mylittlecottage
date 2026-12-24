// What Chi does once a tour is over: she walks out to the pond, sits on her
// chair for a while, then wanders the bank and stands looking at the water,
// and sits down again, until a visitor sends her somewhere or starts the tour.
// Chatting with her pauses it (she stays where she is, sitting or standing).

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { chatState } from '../chat/store'
import { POND, POND_CHAIR, pondSdf } from '../meadow/field'
import { chairY, SEAT_HEIGHT } from '../meadow/PondChair'
import { avatarGroundY } from './ground'
import { avatarPose, avatarState, faceTowards, lastWalkId, SEATED_BODY, setSeat, walkTo } from './store'
import { tourActive } from './tour'

const between = (a: number, b: number) => a + Math.random() * (b - a)
/** Seconds spent sitting, and looking at the water between strolls. */
const SIT = [30, 55] as const
const LOOK = [8, 16] as const
const SIT_OFFSET = SEATED_BODY.sit_chair
/** Her seat height in the sitting clip. */
const CLIP_SEAT = 0.33

/** Where she stands to sit down: her hips end up on the middle of the seat. */
const SIT_SPOT = (() => {
  const { x, z, heading: h } = POND_CHAIR
  return {
    x: x - (SIT_OFFSET.x * Math.cos(h) + SIT_OFFSET.z * Math.sin(h)),
    z: z - (-SIT_OFFSET.x * Math.sin(h) + SIT_OFFSET.z * Math.cos(h)),
  }
})()

/** A spot on the bank, about half a metre from the water and not behind the chair. */
function bankSpot() {
  const here = avatarPose.position
  for (let tries = 0; tries < 40; tries++) {
    // stay on this side of the pond: up to a third of the way round from where she is
    const a = Math.atan2(here.z - POND.z, here.x - POND.x) + between(0.4, 2) * (Math.random() < 0.5 ? -1 : 1)
    let r = 1
    while (pondSdf(POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r) < 0.55) r += 0.05
    const x = POND.x + Math.cos(a) * r
    const z = POND.z + Math.sin(a) * r
    if (Math.hypot(x - POND_CHAIR.x, z - POND_CHAIR.z) > 1) return { x, z }
  }
  return SIT_SPOT
}

let requested = -1
/** Send her to the pond as soon as she's finished what she's saying. */
export const goToPond = () => {
  requested = lastWalkId()
}

let living = false
/** Is she on her way to the pond, or spending her time there? */
export const atPond = () => living || requested >= 0

export function PondLife() {
  const life = useRef({ on: false, walkId: -1, doing: 'walk' as 'walk' | 'sit' | 'look', next: 'sit' as 'sit' | 'look', until: 0, looks: 0 })

  useFrame(() => {
    const l = life.current
    const s = avatarState()
    const now = performance.now()
    living = l.on

    if (requested >= 0) {
      // a visitor (or a new tour) got to her first
      if (requested !== lastWalkId() || tourActive()) requested = -1
      else if (!s.bubble && !chatState().open) {
        requested = -1
        Object.assign(l, { on: true, looks: 0 })
        go('sit')
      }
      return
    }
    if (!l.on) return
    if (l.walkId !== lastWalkId() || tourActive()) {
      l.on = false // someone else sent her off
      return
    }

    const chatting = chatState().open
    if (l.doing === 'walk') {
      if (s.arrived === l.walkId) {
        if (l.next === 'sit') {
          // the seat's height on this slope, against where her feet are
          const lift = chairY() + SEAT_HEIGHT - CLIP_SEAT - avatarGroundY(SIT_SPOT.x, SIT_SPOT.z)
          setSeat({ heading: POND_CHAIR.heading, lift, clip: 'sit_chair' })
        } else if (!chatting) faceTowards(POND.x, POND.z)
        l.doing = l.next
        const [a, b] = l.next === 'sit' ? SIT : LOOK
        l.until = now + between(a, b) * 1000
      } else if (!s.target && !chatting) go(l.next) // stopped for a chat on the way: carry on
      return
    }
    // standing, she turns to the visitor while they chat, then back to the water
    if (l.doing === 'look') {
      if (chatting && s.faceTo) faceTowards(null)
      else if (!chatting && !s.faceTo) faceTowards(POND.x, POND.z)
    }
    if (chatting) l.until = Math.max(l.until, now + 4000)
    else if (now > l.until) {
      if (l.doing === 'sit') {
        l.looks = 1 + Math.floor(Math.random() * 2)
        go('look')
      } else go(--l.looks > 0 ? 'look' : 'sit')
    }

    function go(next: 'sit' | 'look') {
      const spot = next === 'sit' ? SIT_SPOT : bankSpot()
      l.next = next
      l.doing = 'walk'
      l.walkId = walkTo(spot.x, spot.z, true, true)
    }
  })
  return null
}
