// The visitor's sound settings: on or off, and how loud the music and the
// room's sounds are. Remembered in their own browser.

import { useSyncExternalStore } from 'react'
import { load, save } from '../play/store'

type Settings = { on: boolean; music: number; sounds: number }
const KEY = 'chi-room:sound'
const level = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 1

let state = load<Settings>(KEY, { on: true, music: 0.6, sounds: 0.7 }, (v) => {
  const s = v as Settings
  return typeof s === 'object' && typeof s.on === 'boolean' && level(s.music) && level(s.sounds)
})
const listeners = new Set<() => void>()

export const soundSettings = () => state
export function setSound(patch: Partial<Settings>) {
  state = { ...state, ...patch }
  save(KEY, state)
  listeners.forEach((l) => l())
}
export const onSoundChange = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export const useSound = () => useSyncExternalStore(onSoundChange, soundSettings)
