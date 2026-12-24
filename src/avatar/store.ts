// The avatar's shared state: where she's going, what she's saying, and which
// clip the chat or tour wants. The scene (Avatar.tsx) does the moving and
// animating; the UI (chat panel, tour controls) only sends requests here.

import { useSyncExternalStore } from 'react'
import { Vector3 } from 'three'

export type Clip = 'idle' | 'walk' | 'run' | 'talk' | 'wave' | 'dance' | 'sit_chair' | 'sit_to_stand' | 'sit_floor'

/**
 * The actions the plan asks for, mapped to the clips she has. Stand-ins chosen
 * by Chi until the real clips exist: `think` is idle, `point` adds nothing (she
 * keeps talking), `read` sits cross-legged.
 * Ask for actions, not clips, so a new clip only means changing this table.
 */
export const ACTION_CLIP = {
  think: 'idle',
  point: null,
  read: 'sit_floor',
  wave: 'wave',
} as const satisfies Record<string, Clip | null>
export type Action = keyof typeof ACTION_CLIP

export type Bubble = { text: string; until: number } | null

export type Seat = {
  /** Which way she faces, and how far she's lifted onto the seat. */
  heading: number
  lift: number
  clip: 'sit_chair' | 'sit_floor'
  /** From where she stood to where she sits (world metres): a seat she can't walk onto. */
  slide?: { x: number; z: number }
  /** Reading a book there. */
  reading?: boolean
}
/** Where each sitting clip puts her body, against standing on the same spot (x to her left, y up, z forward). */
export const SEATED_BODY = {
  sit_chair: { x: 0.17, y: -0.2, z: -0.44 },
  sit_floor: { x: 0, y: -0.58, z: 0.03 },
} as const

type State = {
  /** Where she's headed (null: standing still). Avatar.tsx turns it into a path. */
  /** `quiet`: no arrival bubble (the tour says its own lines). `stroll`: walk however far it is. */
  target: { x: number; z: number; id: number; quiet: boolean; stroll: boolean } | null
  /** A clip held while she stands (chat: 'talk', or null for idle). */
  hold: Clip | null
  /** A clip played once through while she stands (null: none, or it's over). Walking off ends it. */
  performing: 'wave' | 'dance' | null
  /** The visitor asked for a dance (Dance.tsx runs it). */
  dancing: boolean
  /** "…" while the AI writes a reply. */
  thinking: boolean
  bubble: Bubble
  /** Lines still to come after this bubble, one at a time. */
  queue: string[]
  /** Sitting on something (null: standing). */
  seat: Seat | null
  /** Bumped when she arrives at a target, with that target's id. */
  arrived: number
  /** Turn to face this point when standing (the camera, or a tour stop). */
  faceTo: { x: number; z: number } | null
}

let state: State = { target: null, hold: null, performing: null, dancing: false, thinking: false, bubble: null, queue: [], seat: null, arrived: -1, faceTo: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

/** Where she waits when the site opens: just out from the fake front door, on the cottage's left side. */
export const AVATAR_START = { x: -2.1, z: 1.15 }
/** Live position of her feet and heading (written every frame by Avatar.tsx). */
export const avatarPose = { position: new Vector3(AVATAR_START.x, 0, AVATAR_START.z), heading: -Math.PI / 2, moving: false, ready: false }

let nextId = 0
/** Send her to (x, z); returns an id that `arrived` will equal when she gets there. */
export function walkTo(x: number, z: number, quiet = false, stroll = false) {
  const id = ++nextId
  set({ target: { x, z, id, quiet, stroll }, faceTo: null, seat: null, performing: null })
  return id
}
/** Stop right here (and get up). Counts as being sent somewhere, so whatever had her walking lets go; returns its id. */
export function stayHere() {
  set({ target: null, faceTo: null, seat: null, performing: null })
  return ++nextId
}
/** The id of the last place she was sent, by anyone. */
export const lastWalkId = () => nextId
export const stopWalking = () => set({ target: null })
/** Long enough to read: about 15 characters a second, plus a moment. */
export const readingSeconds = (text: string, min = 3) => Math.max(min, text.length / 15 + 1.5)
/** Show a speech bubble; by default for as long as it takes to read. */
export const say = (text: string, seconds = readingSeconds(text)) => sayLines([text], seconds)
/** Say lines one after another, each for as long as it takes to read; the last can stay longer. */
export function sayLines(lines: string[], lastSeconds?: number) {
  lastLineSeconds = lastSeconds
  showLine(lines)
}
let lastLineSeconds: number | undefined
function showLine([text, ...queue]: string[]) {
  const seconds = (queue.length ? undefined : lastLineSeconds) ?? readingSeconds(text)
  set({ bubble: { text, until: performance.now() + seconds * 1000 }, queue })
}
/** On to the next line now; false when this was the last one. */
export function nextLine() {
  if (!state.queue.length) return false
  showLine(state.queue)
  return true
}
export const clearBubble = () => set({ bubble: null, queue: [] })
export const holdClip = (clip: Clip | null) => set({ hold: clip })
/** Hold an action's clip while she stands; an action with no clip leaves the current one. */
export function holdAction(action: Action) {
  const clip = ACTION_CLIP[action]
  if (clip) holdClip(clip)
}
/** Play a clip once where she stands; null stops it. */
export const perform = (performing: State['performing']) => set({ performing })
export const setDancing = (dancing: boolean) => set({ dancing })
/** Sit down where she stands (null: stand up). `walkTo` also gets her up. */
export const setSeat = (seat: State['seat']) => set({ seat })
export const setThinking = (thinking: boolean) => set({ thinking })
/** Face a point while standing; null goes back to facing the camera. */
export const faceTowards = (x: number | null, z = 0) => set({ faceTo: x === null ? null : { x, z } })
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
