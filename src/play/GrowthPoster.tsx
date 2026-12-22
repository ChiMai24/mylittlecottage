// The growth poster: on a click the brain bends its knees and presses its
// barbell, and the small print underneath changes to a new encouraging line
// (content/quotes.md). The poster is redrawn on a canvas: the body is moved,
// the legs stretch or squash to follow, and the text is replaced.

import { useFrame, useThree } from '@react-three/fiber'
import { useRef, useSyncExternalStore } from 'react'
import { CanvasTexture, type Mesh, type MeshStandardMaterial } from 'three'
import { QUOTES } from '../content/objects'

const W = 820
const H = 1230
/** Bands of the print, as fractions of its height. */
const BLANK = [0.24, 0.254] as const // plain paper between the title and the barbell
const BODY = [0.254, 0.608] as const // barbell, brain and belt
const LEGS = [0.608, 0.722] as const // the part that stretches; shoes stay put
const SHOES = [0.722, 0.768] as const
const TEXT = [0.775, 0.93] as const // the small print
const SECONDS = 2.2
/** The camera is still gliding over when the poster is clicked, so the brain waits a moment before lifting. */
const WAIT = 0.6

// "quote of the day": everyone starts on the day's line, then clicks move on
let index = Math.floor(Date.now() / 86_400_000) - 1
let lifts = 0
const listeners = new Set<() => void>()
export function liftBrain() {
  index++
  lifts++
  listeners.forEach((l) => l())
}
const quote = () => (QUOTES.length ? QUOTES[((index % QUOTES.length) + QUOTES.length) % QUOTES.length] : '')
export const useQuote = () =>
  useSyncExternalStore((cb) => {
    listeners.add(cb)
    return () => listeners.delete(cb)
  }, quote)

const smooth = (a: number, b: number, t: number) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
/** How far the body is raised (fraction of the print's height) at time t: a squat, a press, a wobbly hold, and down. */
const raised = (t: number) =>
  -0.03 * (smooth(0, 0.4, t) - smooth(0.45, 0.8, t)) + (0.015 + 0.0012 * Math.sin(t * 38)) * (smooth(0.45, 0.8, t) - smooth(1.7, SECONDS, t))

export function GrowthPoster() {
  const scene = useThree((s) => s.scene)
  const seen = useRef(lifts)
  const art = useRef<{ ctx: CanvasRenderingContext2D; image: CanvasImageSource & { width: number; height: number }; texture: CanvasTexture } | null>(null)
  const lift = useRef<{ t: number; from: string | null; to: string } | null>(null)
  const shown = useRef<string | null>(null)

  const setUp = () => {
    const mat = (scene.getObjectByName('Poster_Growth_Print') as Mesh | undefined)?.material as MeshStandardMaterial | undefined
    const map = mat?.map
    if (!mat || !map?.image) return null
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = map.colorSpace
    texture.flipY = map.flipY
    texture.channel = map.channel
    texture.anisotropy = map.anisotropy
    const image = map.image as CanvasImageSource & { width: number; height: number }
    mat.map = texture
    return { ctx: canvas.getContext('2d')!, image, texture }
  }

  const draw = (up: number, from: string | null, to: string, mix: number) => {
    const { ctx, image, texture } = art.current!
    const band = (src: readonly [number, number], y0: number, y1: number) =>
      ctx.drawImage(image, 0, src[0] * image.height, image.width, (src[1] - src[0]) * image.height, 0, y0 * H, W, (y1 - y0) * H)
    ctx.drawImage(image, 0, 0, W, H)
    band(BLANK, BODY[0], SHOES[0])
    band(LEGS, LEGS[0] - up, LEGS[1])
    band(BODY, BODY[0] - up, BODY[1] - up)
    if (from !== null || mix > 0) {
      band([0.77, 0.783], TEXT[0], TEXT[1])
      if (from !== null) write(ctx, from, 1 - mix)
      write(ctx, to, mix)
    }
    texture.needsUpdate = true
  }

  useFrame((_, dt) => {
    if (seen.current !== lifts) {
      seen.current = lifts
      art.current ??= setUp()
      if (art.current) lift.current = { t: -WAIT, from: shown.current, to: quote() }
    }
    const l = lift.current
    if (!l) return
    l.t = Math.min(SECONDS, l.t + Math.min(dt, 0.05))
    // the first time, the poster's own line fades to blank paper as the new one appears
    draw(raised(l.t), l.from, l.to, smooth(0.7, 1.3, l.t))
    if (l.t >= SECONDS) {
      shown.current = l.to
      lift.current = null
    }
  })
  return null
}

/** The line in the poster's own style: centred serif, up to three lines. */
function write(ctx: CanvasRenderingContext2D, text: string, alpha: number) {
  if (alpha <= 0) return
  const size = 0.03 * H
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = '#2c2b33'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `${size}px 'Playfair Display', 'Book Antiqua', Palatino, Georgia, serif`
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > W * 0.62 && line) {
      lines.push(line)
      line = word
    } else line = next
  }
  lines.push(line)
  const mid = ((0.795 + 0.912) / 2) * H
  lines.forEach((l, i) => ctx.fillText(l, W / 2, mid + (i - (lines.length - 1) / 2) * size * 1.25))
  ctx.restore()
}
