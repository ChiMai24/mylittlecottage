// Lines the avatar says, read from Chi's own files in content/ (bundled at
// build time). Placeholders in [square brackets] show as they are, so a missing
// line is obvious rather than made up.

import arrivalMd from '../../content/arrival-bubbles.md?raw'
import tourMd from '../../content/tour.md?raw'

/** `## heading` sections → their non-empty lines. */
function sections(md: string) {
  const out: Record<string, string[]> = {}
  let key: string | null = null
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim()
    const h = line.match(/^##\s+(.+)$/)
    if (h) {
      key = h[1].trim().toLowerCase()
      out[key] = []
    } else if (key && line && !line.startsWith('#')) out[key].push(line)
  }
  return out
}

const tour = sections(tourMd)

export const TOUR_STOP_IDS = ['introduction', 'bed', 'postcards', 'desk', 'beanbag', 'bookshelf'] as const
export type TourStopId = (typeof TOUR_STOP_IDS)[number]

/** One speech bubble per line, said one after another (`sayLines`). */
export const tourLines = (id: TourStopId | 'greeting' | 'end') => (tour[id]?.length ? tour[id] : null) ?? [`[Placeholder: Chi writes the "${id}" line]`]

export const ARRIVAL_BUBBLES = arrivalMd
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l.startsWith('- '))
  .map((l) => l.slice(2).trim())
  .filter(Boolean)
