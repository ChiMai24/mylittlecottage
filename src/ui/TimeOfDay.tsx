// Time-of-day switch: Auto follows the visitor's local time (the default);
// Day, Dawn and Night pick a mood by hand, cross-fading to it.

import type { MoodName } from '../mood/moods'
import { pinMood, useMoodName, usePinnedMood } from '../mood/store'

const OPTIONS: { mood: MoodName | null; label: string; title: string }[] = [
  { mood: null, label: 'Auto', title: 'Follow your local time' },
  { mood: 'morning', label: 'Day', title: 'Daytime sun through the window' },
  { mood: 'dawn', label: 'Dawn', title: 'Golden evening light' },
  { mood: 'night', label: 'Night', title: 'Lamps and fairy lights' },
]

export function TimeOfDay() {
  const pinned = usePinnedMood()
  const current = useMoodName()
  return (
    <div className="segmented" role="radiogroup" aria-label="Time of day">
      {OPTIONS.map((o) => {
        const selected = o.mood === pinned
        // in Auto, quietly mark which mood the clock chose
        const following = pinned === null && o.mood === current
        return (
          <button
            key={o.label}
            role="radio"
            aria-checked={selected}
            className={`segmented-option${selected ? ' is-selected' : ''}${following ? ' is-following' : ''}`}
            title={o.title}
            onClick={() => pinMood(o.mood)}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
