// Every clickable thing in the room, in one place: which GLB nodes it covers
// (scene-manifest.json → interactions), what clicking it does, and the phase
// that builds the real action. Adding an interaction is one entry here.
//
// Until an action's phase is built, clicking opens the shared info panel with
// a clearly marked placeholder. The words in the built panels come from Chi's
// own files in content/; what she hasn't written yet shows as a placeholder.

import { interactionState } from '../interaction/store'
import { LADYBUGS } from '../play/store'

export type ActionId =
  | 'postcard'
  | 'killerSudoku'
  | 'workPage'
  | 'bookReviews'
  | 'photoMode'
  | 'openProfileLink'
  | 'colourWheel'
  | 'cozyMode'
  | 'butterfliesTakeFlight'
  | 'quoteOfTheDay'
  | 'travelMap'
  | 'plushSquish'
  | 'ladybug'
  | 'vase'
  | 'chat'
  | 'closet'
  | 'drawerSurprise'

export type Interaction = {
  id: string
  /** Panel title (a plain description of the object, not a story). */
  title: string
  /** GLB node names: groups or meshes; every mesh under them is clickable. */
  nodes: string[]
  action: ActionId
  phase: number | 'later'
  /**
   * Split one entry into items that highlight and open on their own (one
   * postcard, one cube): returns the item key for a mesh name, or null.
   */
  item?: (meshName: string) => string | null
  /** Panel title for one item. */
  itemTitle?: (item: string) => string
  /** Mesh whose texture is shown as the panel's picture (per item if a function). */
  picture?: string | ((item: string) => string)
  /** Only clickable at night (the lamps). */
  nightOnly?: boolean
  /** Glide the camera to face the object when clicked (default true). */
  focus?: boolean
  /**
   * World direction the object's front faces, for the focus glide to come in
   * head-on (y tilts the view to look slightly down). Without it: straight off
   * the wall it hangs on, or from the room's open side.
   */
  facing?: [number, number, number]
  /** Focus distance in metres, where the default framing would be blocked. */
  distance?: number
  /** Where the content for the real action will come from (shown in the placeholder). */
  content?: string
  /** No hover glow (the avatar: her click target is an invisible capsule). */
  glow?: boolean
  /** Loads after the room (the avatar), so picking starts without it. */
  optional?: boolean
  /** Only clickable while this is true (the book spines: once the shelf is open). */
  when?: () => boolean
  /** How it reacts to a click: a quick pop (default), or a soft squish. */
  bounce?: 'pop' | 'squish'
}

/** Split CamelCase into words: "CableCar" → "Cable Car". */
const words = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2')

export const INTERACTIONS: Interaction[] = [
  {
    id: 'postcards',
    title: 'Postcards',
    nodes: ['Postcards'],
    action: 'postcard',
    phase: 5,
    item: (m) => m.match(/^Postcard_(\w+?)_(Card|Print)$/)?.[1] ?? null,
    itemTitle: (item) => `${words(item)} postcard`,
    picture: (item) => `Postcard_${item}_Print`,
    focus: false, // the card itself comes to the visitor
    content: 'content/postcards.md',
  },
  { id: 'lion', title: 'Plush lion', nodes: ['PlushLion'], action: 'killerSudoku', phase: 5, bounce: 'squish' },
  // the desk and bookshelf stand against the right wall, so their fronts face -x.
  // MonitorPage, BookSpines and PhotoMode move the camera themselves (focus: false).
  { id: 'monitor', title: 'My work', nodes: ['Monitor'], action: 'workPage', phase: 5, focus: false, content: 'content/work.md' },
  { id: 'bookshelf', title: 'Bookshelf', nodes: ['Bookshelf'], action: 'bookReviews', phase: 5, focus: false, content: 'content/books.md' },
  {
    id: 'books',
    title: 'Bookshelf',
    nodes: ['BookSpines'],
    action: 'bookReviews',
    phase: 5,
    focus: false,
    item: (m) => m.match(/^Spine_(\d-\d)$/)?.[1] ?? null,
    when: () => interactionState().open?.interaction.action === 'bookReviews',
    content: 'content/books.md',
  },
  { id: 'camera', title: 'Camera', nodes: ['Camera'], action: 'photoMode', phase: 5, focus: false, content: 'content/postcard-stamp.md' },
  {
    id: 'socialCubes',
    title: 'Social cubes',
    nodes: ['SocialCubes'],
    action: 'openProfileLink',
    phase: 5,
    item: (m) => m.match(/^Cube_(\w+)$/)?.[1] ?? null,
    itemTitle: (item) => ({ Linkedin: 'LinkedIn', Tiktok: 'TikTok', Youtube: 'YouTube' })[item] ?? item,
    facing: [-1, 0.15, 0],
    content: 'content/links.json',
  },
  { id: 'floorLamp', title: 'Floor lamp', nodes: ['FloorLamp'], action: 'colourWheel', phase: 2, nightOnly: true, focus: false },
  { id: 'greenLamp', title: 'Green table lamp', nodes: ['GreenTableLamp'], action: 'colourWheel', phase: 2, nightOnly: true, focus: false },
  // CozyMode sends Chi here with a book and moves the camera
  { id: 'beanBag', title: 'Bean bag', nodes: ['BeanBag'], action: 'cozyMode', phase: 5, focus: false },
  {
    id: 'butterflyPoster',
    title: 'Butterfly poster',
    nodes: ['Poster_Butterflies'],
    action: 'butterfliesTakeFlight',
    phase: 5,
    distance: 2.1,
  },
  { id: 'growthPoster', title: 'Growth poster', nodes: ['Poster_Growth'], action: 'quoteOfTheDay', phase: 5, distance: 1.5, content: 'content/quotes.md' },
  { id: 'magnets', title: 'Travel magnets', nodes: ['Magnets'], action: 'travelMap', phase: 5, content: 'content/travel-map.md' },
  {
    id: 'plushies',
    title: 'Plushies',
    nodes: ['Plushies'],
    action: 'plushSquish',
    phase: 5,
    item: (m) => m.match(/^Plush(\w+)$/)?.[1] ?? null,
    itemTitle: (item) => words(item),
    focus: false,
    bounce: 'squish',
  },
  { id: 'xoPillow', title: 'XO pillow', nodes: ['XOPillow'], action: 'plushSquish', phase: 5, focus: false, bounce: 'squish' },
  {
    id: 'ladybugs',
    title: 'A note from Chi',
    nodes: ['Ladybugs', ...LADYBUGS.map((b) => `Ladybug_${b}`)],
    action: 'ladybug',
    phase: 5,
    item: (m) => m.match(/^LadybugHit_(\w+)$/)?.[1] ?? null,
    focus: false,
    glow: false,
    optional: true,
    content: 'content/ladybug-note.md',
  },
  { id: 'vase', title: 'Your bouquet', nodes: ['FlowerVase'], action: 'vase', phase: 5 },
  // the avatar: clicking her opens the chat (clicking the floor or meadow sends her walking, in Interactions.tsx)
  { id: 'avatar', title: 'Chat with Chi', nodes: ['AvatarHit'], action: 'chat', phase: 4, glow: false, optional: true },
  // later: listed so they're one switch away, not clickable yet
  { id: 'clothingRack', title: 'Clothing rack', nodes: ['ClothingRack'], action: 'closet', phase: 'later' },
  { id: 'desk', title: 'Desk', nodes: ['Desk'], action: 'drawerSurprise', phase: 'later' },
]

/** Phases whose clicks are live now (the rest wait for their phase). */
const LIVE_PHASES = new Set<Interaction['phase']>([2, 4, 5])
export const isClickable = (i: Interaction) => LIVE_PHASES.has(i.phase)

/** What the info panel says for the ones that come later. */
export const ACTION_PLACEHOLDER: Partial<Record<ActionId, string>> = {
  closet: 'The closet opens.',
  drawerSurprise: 'A drawer slides open to reveal a keepsake.',
}
