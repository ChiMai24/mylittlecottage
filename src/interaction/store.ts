// Shared interaction state: what the pointer is over (for the outline glow and
// cursor) and which object's panel is open. Plain module state with
// subscribe/snapshot, so both the 3D scene and the React panels can read it.

import { useSyncExternalStore } from 'react'
import type { Mesh } from 'three'
import type { Interaction } from '../config/interactions'

export type Picked = {
  interaction: Interaction
  /** The item within the entry (one postcard, one cube), if it splits into items. */
  item: string | null
  /** The meshes that light up and bounce together. */
  meshes: Mesh[]
}

export type OpenPanel = Picked & {
  title: string
  /** Data URL of the object's own picture (postcard or poster print), if it has one. */
  picture: string | null
}

type State = { hovered: Picked | null; open: OpenPanel | null }

let state: State = { hovered: null, open: null }
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const interactionState = () => state

export function setHovered(hovered: Picked | null) {
  const same =
    hovered?.interaction === state.hovered?.interaction && hovered?.item === state.hovered?.item
  if (same) return
  state = { ...state, hovered }
  emit()
}

export function openPanel(open: OpenPanel | null) {
  state = { ...state, open }
  emit()
}

export const closePanel = () => openPanel(null)

export function useInteraction() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}
