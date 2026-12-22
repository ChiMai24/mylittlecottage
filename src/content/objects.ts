// What Chi wrote for each object in the room, from content/ (bundled at build
// time). Empty fields come through as '' and the panels show a marked
// placeholder for them: nothing about Chi is ever made up.

import booksMd from '../../content/books.md?raw'
import ladybugMd from '../../content/ladybug-note.md?raw'
import links from '../../content/links.json'
import postcardsMd from '../../content/postcards.md?raw'
import quotesMd from '../../content/quotes.md?raw'
import stampMd from '../../content/postcard-stamp.md?raw'
import travelMd from '../../content/travel-map.md?raw'
import workMd from '../../content/work.md?raw'
import { parseSections, withoutComments } from './sections'

export type PostcardText = { id: string; place: string; when: string; story: string; funFact: string; pin: string }
export const POSTCARDS: PostcardText[] = parseSections(postcardsMd, ['place', 'when', 'story', 'fun fact', 'pin']).sections.map(({ title, fields: f }) => ({
  id: title,
  place: f.place ?? '',
  when: f.when ?? '',
  story: f.story ?? '',
  funFact: f['fun fact'] ?? '',
  pin: f.pin ?? '',
}))

export type Book = { spine: string; title: string; author: string; rating: number | null; review: string; quote: string; cover: string }
export const BOOKS: Book[] = parseSections(booksMd, ['spine', 'author', 'rating', 'review', 'quote', 'cover']).sections.map(({ title, fields: f }) => {
  const [shelf, book] = (f.spine ?? '').match(/\d+/g) ?? []
  const rating = parseFloat(f.rating ?? '')
  return {
    spine: `${shelf}-${book}`,
    title: title === '?' ? '' : title,
    author: f.author ?? '',
    rating: Number.isFinite(rating) ? Math.min(5, Math.max(0, rating)) : null,
    review: f.review ?? '',
    quote: f.quote ?? '',
    cover: f.cover ?? '',
  }
})
/** The books visitors can open: the ones with a title. */
export const NAMED_BOOKS = BOOKS.filter((b) => b.title)

/** Only web addresses and files of our own: never `javascript:` and the like. */
export const safeLink = (link: string) => (/^https?:\/\//i.test(link) ? link : /^[\w][\w./ -]*$/.test(link) ? `/work/${link}` : '')

export type WorkItem = { title: string; kind: string; summary: string; image: string; link: string; button: string }
const work = parseSections(workMd, ['intro', 'kind', 'summary', 'image', 'link', 'button'])
export const WORK_INTRO = work.top.fields.intro ?? ''
export const WORK: WorkItem[] = work.sections.map(({ title, fields: f }) => ({
  title,
  kind: f.kind ?? '',
  summary: f.summary ?? '',
  image: f.image ?? '',
  link: safeLink(f.link ?? ''),
  button: f.button || 'Have a look',
}))

/** A social cube's profile address, or '' while it's missing. */
export const profileLink = (cube: string) => {
  const link = (links as Record<string, string>)[cube.toLowerCase()]?.trim() ?? ''
  return /^https:\/\//i.test(link) ? link : ''
}

export const LADYBUG_NOTE = withoutComments(ladybugMd).trim()

const stamp = parseSections(stampMd, ['room', 'message']).top.fields
export const STAMP = { room: stamp.room || "Chi's Room", message: stamp.message ?? '' }

export const QUOTES = withoutComments(quotesMd)
  .split(/\r?\n/)
  .filter((l) => l.trim().startsWith('- '))
  .map((l) => l.trim().slice(2).trim())

export type Pin = { name: string; lat: number; lon: number; note: string }
export const PINS: Pin[] = parseSections(travelMd, ['at', 'note']).sections.flatMap(({ title, fields: f }) => {
  const [lat, lon] = (f.at ?? '').split(',').map(Number)
  return Number.isFinite(lat) && Number.isFinite(lon) ? [{ name: title, lat, lon, note: f.note ?? '' }] : []
})
