// Which piece plays when. To use another track, put its file in
// public/audio/music/ (mp3, m4a, aac or ogg), change its name here and record
// where it's from in public/audio/CREDITS.md.

import type { MoodName } from '../mood/moods'

export type TrackId = MoodName | 'reading'

export const TRACKS: Record<TrackId, { file: string; volume: number }> = {
  morning: { file: 'day.aac', volume: 0.8 },
  dawn: { file: 'dawn.aac', volume: 0.8 },
  night: { file: 'night.aac', volume: 0.7 },
  /** Cozy mode on the bean bag, at any time of day (a little quieter at night). */
  reading: { file: 'reading.aac', volume: 0.75 },
}
/** Quiet between one play of a piece and the next (seconds). */
export const PAUSE_BETWEEN = 7
