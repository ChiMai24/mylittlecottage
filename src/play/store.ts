// What visitors do in the room beyond opening panels: the mode they're in
// (cozy reading or taking photos), the flowers they've picked, the ladybugs
// they've found, and the little notes at the bottom of the screen. The bouquet
// and the ladybugs are remembered in the visitor's own browser.

import { useSyncExternalStore } from 'react'

export type Mode = 'cozy' | 'photo'
export const LADYBUGS = ['monitor', 'boots', 'pillow', 'frame', 'books'] as const
export type LadybugId = (typeof LADYBUGS)[number]
/** The vase holds this many; later flowers take the oldest ones' places. */
export const VASE_HOLDS = 24

type State = {
  mode: Mode | null
  /** Colours of the flowers in the vase, oldest first. */
  bouquet: string[]
  /** Ladybugs found so far. */
  found: LadybugId[]
  toast: { id: number; text: string } | null
}

const BOUQUET_KEY = 'chi-room:bouquet'
const LADYBUG_KEY = 'chi-room:ladybugs'

/** Saved progress; anything unreadable (or storage that's turned off) starts afresh. */
export function load<T>(key: string, fallback: T, valid: (v: unknown) => boolean): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null')
    return v !== null && valid(v) ? (v as T) : fallback
  } catch {
    return fallback
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // private browsing or full storage: play on without saving
  }
}

const isColours = (v: unknown) => Array.isArray(v) && v.every((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))
const isBugs = (v: unknown) => Array.isArray(v) && v.every((b) => LADYBUGS.includes(b))

let state: State = {
  mode: null,
  bouquet: load<string[]>(BOUQUET_KEY, [], isColours).slice(-VASE_HOLDS),
  found: load<LadybugId[]>(LADYBUG_KEY, [], isBugs),
  toast: null,
}
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export const playState = () => state
export function usePlay() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

export const setMode = (mode: Mode | null) => {
  if (mode !== state.mode) set({ mode })
}

let toastId = 0
/** A short note at the bottom of the screen; it fades by itself. */
export function toast(text: string, seconds = 3.5) {
  const id = ++toastId
  set({ toast: { id, text } })
  setTimeout(() => state.toast?.id === id && set({ toast: null }), seconds * 1000)
}

export function addFlower(colour: string) {
  const first = state.bouquet.length === 0
  const bouquet = [...state.bouquet, colour].slice(-VASE_HOLDS)
  set({ bouquet })
  save(BOUQUET_KEY, bouquet)
  if (first) toast("Picked! It's in the vase by the window.", 5)
  else toast(bouquet.length === VASE_HOLDS ? 'The vase is full, so the oldest flower made room.' : `${bouquet.length} flowers in the vase`)
}
export function emptyVase() {
  set({ bouquet: [] })
  save(BOUQUET_KEY, [])
}

/** Returns true when that was the last one. */
export function findLadybug(id: LadybugId) {
  if (state.found.includes(id)) return false
  const found = [...state.found, id]
  set({ found })
  save(LADYBUG_KEY, found)
  const left = LADYBUGS.length - found.length
  if (left) toast(`You found a ladybug! ${left} more ${left === 1 ? 'is' : 'are'} hiding in the room.`, 4.5)
  else set({ toast: null })
  return !left
}
export function hideLadybugsAgain() {
  set({ found: [] })
  save(LADYBUG_KEY, [])
}
