// The guided tour's state, shared by the tour controls (UI) and TourDriver
// (scene). Every view is one Chi framed herself: where the camera stands, what
// it looks at, and where she stands, facing the camera (clear floor, checked
// against the furniture). Two stops can share a view: she just goes on talking.
// Her lines come from content/tour.md, one bubble at a time.

import { useSyncExternalStore } from 'react'
import { TOUR_STOP_IDS, type TourStopId } from '../content/lines'
import { nextLine } from './store'

type P3 = [number, number, number]
export type TourView = {
  camera: P3
  look: P3
  /** Where she stands (x, z). */
  stand: [number, number]
  /** Seen from out in front, through the lowered front wall. Every other view is inside the room. */
  fromFront?: boolean
}
export type TourStop = { id: TourStopId; title: string; view: TourView }

const WIDE: TourView = { camera: [0.07, 1.62, 4.2], look: [-0.02, 1.03, 0.04], stand: [0.03, 0], fromFront: true }
const BED: TourView = { camera: [1.06, 1.11, 0.22], look: [-0.46, 1.09, -1.51], stand: [-0.03, -1.7] }
const DESK: TourView = { camera: [-0.95, 1.13, -0.05], look: [0.61, 1.0, -1.6], stand: [0.07, -1.68] }
const BEANBAG: TourView = { camera: [-0.2, 1.25, 2.15], look: [0.47, 0.86, 0.09], stand: [-0.06, 0.34] }
const BOOKSHELF: TourView = { camera: [-0.9, 1.21, 1.92], look: [0.9, 1.07, 1.05], stand: [0.6, 1.01] }

export const TOUR_STOPS: TourStop[] = [
  { id: 'introduction', title: 'My room', view: WIDE },
  { id: 'bed', title: 'Bed and lion', view: BED },
  { id: 'postcards', title: 'The postcards', view: BED },
  { id: 'desk', title: 'The desk', view: DESK },
  { id: 'beanbag', title: 'The bean bag', view: BEANBAG },
  { id: 'bookshelf', title: 'The bookshelf', view: BOOKSHELF }, // and the goodbye
]
if (TOUR_STOPS.map((s) => s.id).join() !== TOUR_STOP_IDS.join()) console.warn('tour stops and content/tour.md headings differ')

/** `entering`: walking in through the front door, the camera flying in after her. */
export type TourPhase = 'entering' | 'walking' | 'talking' | 'ending'
type State = { active: boolean; stop: number; phase: TourPhase }

let state: State = { active: false, stop: 0, phase: 'walking' }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export const tourState = () => state
export const tourActive = () => state.active
export const startTour = () => set({ active: true, stop: 0, phase: 'entering' })
export const endTour = () => set({ active: false })
export const setTourPhase = (phase: TourPhase) => set({ phase })

/** Her next line if she has more to say here, or on to the next stop, or the goodbye. */
export function nextStep() {
  if (!state.active || state.phase !== 'talking' || nextLine()) return
  if (state.stop + 1 < TOUR_STOPS.length) set({ stop: state.stop + 1, phase: 'walking' })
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
