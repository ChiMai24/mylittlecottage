// The avatar's shared state: where she's going, what she's saying, and which
// clip the chat or tour wants. The scene (Avatar.tsx) does the moving and
// animating; the UI (chat panel, tour controls) only sends requests here.

import { useSyncExternalStore } from 'react'
import { Vector3 } from 'three'

export type Clip = 'idle' | 'walk' | 'run' | 'talk' | 'gesture' | 'sit_chair' | 'sit_to_stand' | 'sit_floor'

/**
 * The actions the plan asks for, mapped to the clips she has. Stand-ins chosen
 * by Chi until the real clips exist: `think` is idle, `point` adds nothing (she
 * keeps talking), `read` sits cross-legged, `wave` is the hand-on-hip gesture.
 * Ask for actions, not clips, so a new clip only means changing this table.
 */
export const ACTION_CLIP = {
  think: 'idle',
  point: null,
  read: 'sit_floor',
  wave: 'gesture',
} as const satisfies Record<string, Clip | null>
export type Action = keyof typeof ACTION_CLIP

export type Bubble = { text: string; until: number } | null

type State = {
  /** Where she's headed (null: standing still). Avatar.tsx turns it into a path. */
  /** `quiet`: no arrival gesture or bubble (the tour says its own lines). */
  target: { x: number; z: number; id: number; quiet: boolean } | null
  /** A clip held while she stands (chat: 'talk', or null for idle). */
  hold: Clip | null
  /** "…" while the AI writes a reply. */
  thinking: boolean
  bubble: Bubble
  /** Bumped when she arrives at a target, with that target's id. */
  arrived: number
  /** Turn to face this point when standing (the camera, or a tour stop). */
  faceTo: { x: number; z: number } | null
}

let state: State = { target: null, hold: null, thinking: false, bubble: null, arrived: -1, faceTo: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

/** Live position of her feet and heading (written every frame by Avatar.tsx). */
export const avatarPose = { position: new Vector3(2.2, 0, 3.6), heading: 0, moving: false, ready: false }

let nextId = 0
/** Send her to (x, z); returns an id that `arrived` will equal when she gets there. */
export function walkTo(x: number, z: number, quiet = false) {
  const id = ++nextId
  set({ target: { x, z, id, quiet }, faceTo: null })
  return id
}
export const stopWalking = () => set({ target: null })
/** Long enough to read: about 15 characters a second, plus a moment. */
export const readingSeconds = (text: string, min = 3) => Math.max(min, text.length / 15 + 1.5)
/** Show a speech bubble; by default for as long as it takes to read. */
export const say = (text: string, seconds = readingSeconds(text)) =>
  set({ bubble: { text, until: performance.now() + seconds * 1000 } })
export const clearBubble = () => set({ bubble: null })
export const holdClip = (clip: Clip | null) => set({ hold: clip })
/** Hold an action's clip while she stands; an action with no clip leaves the current one. */
export function holdAction(action: Action) {
  const clip = ACTION_CLIP[action]
  if (clip) holdClip(clip)
}
export const setThinking = (thinking: boolean) => set({ thinking })
export const faceTowards = (x: number, z: number) => set({ faceTo: { x, z } })
export const markArrived = (id: number) => set({ target: null, arrived: id })

export const avatarState = () => state
export function useAvatar() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}
