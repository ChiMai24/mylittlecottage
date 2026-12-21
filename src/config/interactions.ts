// Every clickable thing in the room, in one place: which GLB nodes it covers
// (scene-manifest.json → interactions), what clicking it does, and the phase
// that builds the real action. Adding an interaction is one entry here.
//
// Until an action's phase is built, clicking opens the shared info panel with
// a clearly marked placeholder, so nothing about Chi is made up.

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
    content: 'content/postcards.md',
  },
  { id: 'lion', title: 'Plush lion', nodes: ['PlushLion'], action: 'killerSudoku', phase: 5 },
  // the desk and bookshelf stand against the right wall, so their fronts face -x;
  // the monitor is seen from close in, over the desk chair's back (chair top 0.9 m, screen 0.7-1.09 m)
  { id: 'monitor', title: 'Monitor', nodes: ['Monitor'], action: 'workPage', phase: 5, facing: [-1, 0.75, 0], distance: 1.15, content: 'content/work.md' },
  { id: 'bookshelf', title: 'Bookshelf', nodes: ['Bookshelf'], action: 'bookReviews', phase: 5, facing: [-1, 0.2, 0], distance: 1.5, content: 'content/books.md' },
  { id: 'camera', title: 'Camera', nodes: ['Camera'], action: 'photoMode', phase: 5, content: 'content/postcard-stamp.md' },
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
  // no camera glide: Chi's avatar will walk over and sit here with a book (Phase 4/5)
  { id: 'beanBag', title: 'Bean bag', nodes: ['BeanBag'], action: 'cozyMode', phase: 5, focus: false },
  {
    id: 'butterflyPoster',
    title: 'Butterfly poster',
    nodes: ['Poster_Butterflies'],
    action: 'butterfliesTakeFlight',
    phase: 5,
    picture: 'Poster_Butterflies_Print',
  },
  { id: 'growthPoster', title: 'Growth poster', nodes: ['Poster_Growth'], action: 'quoteOfTheDay', phase: 5, picture: 'Poster_Growth_Print' },
  { id: 'magnets', title: 'Travel magnets', nodes: ['Magnets'], action: 'travelMap', phase: 5 },
  {
    id: 'plushies',
    title: 'Plushies',
    nodes: ['Plushies'],
    action: 'plushSquish',
    phase: 5,
    item: (m) => m.match(/^Plush(\w+)$/)?.[1] ?? null,
    itemTitle: (item) => words(item),
  },
  { id: 'xoPillow', title: 'XO pillow', nodes: ['XOPillow'], action: 'plushSquish', phase: 5 },
  // the avatar: clicking her opens the chat (clicking the floor or meadow sends her walking, in Interactions.tsx)
  { id: 'avatar', title: 'Chat with Chi', nodes: ['AvatarHit'], action: 'chat', phase: 4, glow: false, optional: true },
  // later: listed so they're one switch away, not clickable yet
  { id: 'clothingRack', title: 'Clothing rack', nodes: ['ClothingRack'], action: 'closet', phase: 'later' },
  { id: 'desk', title: 'Desk', nodes: ['Desk'], action: 'drawerSurprise', phase: 'later' },
]

/** Phases whose clicks are live now (the rest wait for their phase). */
const LIVE_PHASES = new Set<Interaction['phase']>([2, 4, 5])
export const isClickable = (i: Interaction) => LIVE_PHASES.has(i.phase)

/** What the info panel says until each action is built (Phase 5). */
export const ACTION_PLACEHOLDER: Record<ActionId, string> = {
  postcard: 'The postcard enlarges, flips over and tells its story.',
  killerSudoku: 'A killer sudoku to play.',
  workPage: "A page of Chi's projects, shown on the screen.",
  bookReviews: "Chi's favourite books, with reviews.",
  photoMode: 'Photo mode: frame a shot of the room and save it as a postcard.',
  openProfileLink: "Opens Chi's profile.",
  colourWheel: 'Change the lamp colour.',
  cozyMode: 'Cozy mode: Chi’s avatar walks over to read a book here, the lights dim, and rain and reading music start.',
  butterfliesTakeFlight: 'The butterflies flutter off the poster, loop the room and drift out of the window.',
  quoteOfTheDay: 'The brain does a little lift and a new encouraging line appears.',
  travelMap: 'A hand-drawn map with a pin for each magnet, linked to the matching postcards.',
  plushSquish: 'A squish, a bounce and a squeak.',
  chat: 'Chat with an AI version of Chi.',
  closet: 'The closet opens.',
  drawerSurprise: 'A drawer slides open to reveal a keepsake.',
}
