// The guided tour's state, shared by the tour controls (UI) and TourDriver
// (scene). Stops: where she stands (clear floor, checked against the furniture)
// and the point she turns to and the camera frames. Her lines come from
// content/tour.md.

import { useSyncExternalStore } from 'react'
import { TOUR_STOP_IDS, tourLines, type TourStopId } from '../content/lines'

/** `view`: the camera's direction from the stop, where the automatic three-quarter view is blocked. */
export type TourStop = { id: TourStopId; title: string; stand: [number, number]; look: [number, number, number]; view?: [number, number, number] }

export const TOUR_STOPS: TourStop[] = [
  { id: 'window', title: 'The window', stand: [0.0, -1.2], look: [0.41, 1.6, -2.25] },
  { id: 'bed', title: 'Bed and lion', stand: [0.02, -0.95], look: [-0.59, 0.75, -1.83] },
  // seen from the front-left: from the right, the floor lamp hides the desk
  { id: 'desk', title: 'The desk', stand: [0.15, -0.9], look: [1.2, 0.95, -1.55], view: [-0.55, 0.6, 1] },
  // the shelves face into the room (-x): look at them from the room side
  { id: 'bookshelf', title: 'The bookshelf', stand: [0.45, 1.55], look: [1.17, 1.0, 1.6], view: [-1, 0.5, 0.35] },
  // from the right: a camera on the left would lower the left wall, postcards and all
  { id: 'postcards', title: 'The postcards', stand: [0.0, -0.4], look: [-1.35, 1.42, -0.78], view: [1, 0.55, 0.45] },
  { id: 'beanbag', title: 'The bean bag', stand: [0.05, 0.25], look: [0.88, 0.45, 0.12] },
]
if (TOUR_STOPS.map((s) => s.id).join() !== TOUR_STOP_IDS.join()) console.warn('tour stops and content/tour.md headings differ')

export type TourPhase = 'walking' | 'talking' | 'ending'
type State = { active: boolean; stop: number; line: number; phase: TourPhase }

let state: State = { active: false, stop: 0, line: 0, phase: 'walking' }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export const tourState = () => state
export const tourActive = () => state.active
export const startTour = () => set({ active: true, stop: 0, line: 0, phase: 'walking' })
export const endTour = () => set({ active: false })
export const setTourPhase = (phase: TourPhase) => set({ phase })

/** Next line at this stop, or on to the next stop, or the goodbye. */
export function nextStep() {
  if (!state.active || state.phase !== 'talking') return
  const lines = tourLines(TOUR_STOPS[state.stop].id)
  if (state.line + 1 < lines.length) set({ line: state.line + 1 })
  else if (state.stop + 1 < TOUR_STOPS.length) set({ stop: state.stop + 1, line: 0, phase: 'walking' })
  else set({ phase: 'ending' })
}

export function useTour() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}
