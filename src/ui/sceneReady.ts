// Tells the loading screen when the room has actually been drawn (models
// loaded, shaders compiled, a few frames on screen), so it never fades out
// onto a blank canvas.

import { useSyncExternalStore } from 'react'

let ready = false
const listeners = new Set<() => void>()

export function markSceneReady() {
  if (ready) return
  ready = true
  listeners.forEach((l) => l())
}

export function useSceneReady() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => ready,
  )
}
