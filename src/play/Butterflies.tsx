// "Butterflies take flight": four butterflies are cut out of the print on the
// butterfly poster. On a click they stir, lift off (leaving plain pink paper
// behind), flutter round the room and drift out through the window. When the
// last one has gone, the print is whole again.
//
// Cutting out: the pink background is flood-filled, so each butterfly is one
// connected island of everything else; its two halves become wings hinged
// along its body.

import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from 'three'
import { patchRoomMaterial } from '../scene/roomMaterials'

/** Working size of the print, and where it hangs (metres): left edge z, top y, and its width. */
const W = 750
const H = 1125
const PRINT = { x: 1.333, z: -0.18, y: 2.12, width: 0.6 }
const METRES = PRINT.width / W
/** Head and tail of each butterfly, and a patch of background, in working pixels. */
const BUTTERFLIES: { head: [number, number]; tail: [number, number] }[] = [
  { head: [379, 486], tail: [429, 539] }, // magenta
  { head: [491, 701], tail: [528, 758] }, // orange
  { head: [240, 720], tail: [212, 750] }, // small and white
  { head: [235, 419], tail: [212, 368] }, // cream
]
const BACKGROUND: [number, number] = [75, 360]
const TOLERANCE = 42

const FLY_SECONDS = 15
const STAGGER = 0.9
const STIR = 1.1

let wanted = 0
/** Set them off (ignored while they're already flying). */
export const releaseButterflies = () => {
  wanted++
}

type Cut = { texture: Texture; geometry: [BufferGeometry, BufferGeometry]; centre: [number, number]; axis: [number, number] }

/** Cut the butterflies out of the print; also returns the print without them. */
function cutOut(image: CanvasImageSource): { cuts: Cut[]; bare: HTMLCanvasElement } | null {
  const bare = document.createElement('canvas')
  bare.width = W
  bare.height = H
  const ctx = bare.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0, W, H)
  const px = ctx.getImageData(0, 0, W, H)
  const d = px.data
  const at = BACKGROUND[1] * W + BACKGROUND[0]
  const bg = [0, 1, 2].map((k) => {
    let sum = 0
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) sum += d[(at + j * W + i) * 4 + k]
    return sum / 81
  })
  // 1 = background; islands get 2, 3, ...
  const label = new Uint8Array(W * H)
  const fill = (start: number, mark: number, ok: (p: number) => boolean) => {
    const stack = [start]
    const cells: number[] = []
    label[start] = mark
    while (stack.length) {
      const p = stack.pop()!
      cells.push(p)
      const x = p % W
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
        if (q < 0 || q >= W * H || label[q] || !ok(q)) continue
        label[q] = mark
        stack.push(q)
      }
    }
    return cells
  }
  const isPink = (p: number) => Math.hypot(d[p * 4] - bg[0], d[p * 4 + 1] - bg[1], d[p * 4 + 2] - bg[2]) < TOLERANCE
  fill(at, 1, isPink)

  const cuts: Cut[] = []
  BUTTERFLIES.forEach(({ head, tail }, n) => {
    const c: [number, number] = [(head[0] + tail[0]) / 2, (head[1] + tail[1]) / 2]
    const seed = Math.round(c[1]) * W + Math.round(c[0])
    if (label[seed]) return
    const cells = fill(seed, n + 2, () => true)
    if (cells.length > W * H * 0.2) return // leaked into something else: leave this one be
    const len = Math.hypot(head[0] - tail[0], head[1] - tail[1])
    const a: [number, number] = [(head[0] - tail[0]) / len, (head[1] - tail[1]) / len]
    const right: [number, number] = [-a[1], a[0]]
    let [x0, x1, y0, y1] = [W, 0, H, 0]
    const reach = { left: 0, right: 0, front: 0, back: 0 }
    for (const p of cells) {
      const x = p % W
      const y = (p / W) | 0
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
      const s = (x - c[0]) * right[0] + (y - c[1]) * right[1]
      const t = (x - c[0]) * a[0] + (y - c[1]) * a[1]
      reach.right = Math.max(reach.right, s)
      reach.left = Math.max(reach.left, -s)
      reach.front = Math.max(reach.front, t)
      reach.back = Math.max(reach.back, -t)
    }
    const w = x1 - x0 + 1
    const h = y1 - y0 + 1
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const out = new ImageData(w, h)
    for (const p of cells) {
      const q = ((((p / W) | 0) - y0) * w + (p % W) - x0) * 4
      for (let k = 0; k < 4; k++) out.data[q + k] = d[p * 4 + k]
      out.data[q + 3] = 255
    }
    canvas.getContext('2d')!.putImageData(out, 0, 0)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.flipY = false

    // each wing: a flat piece from the body out to the wing tip (x sideways, z towards the head)
    const wing = (side: 1 | -1) => {
      const s1 = side === 1 ? reach.right : reach.left
      const corners = [
        [0, -reach.back],
        [s1, -reach.back],
        [s1, reach.front],
        [0, reach.front],
      ]
      const pos: number[] = []
      const uv: number[] = []
      for (const [s, t] of corners) {
        pos.push(-side * s * METRES, 0, t * METRES)
        uv.push((c[0] + right[0] * s * side + a[0] * t - x0) / w, (c[1] + right[1] * s * side + a[1] * t - y0) / h)
      }
      const g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
      g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
      g.setIndex(side === 1 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2])
      g.computeVertexNormals()
      return g
    }
    cuts.push({ texture, geometry: [wing(-1), wing(1)], centre: c, axis: a })
  })

  // paint over the gaps they leave, a little past their outlines
  for (let y = 2; y < H - 2; y++)
    for (let x = 2; x < W - 2; x++) {
      const p = y * W + x
      const near = [p, p - 2, p + 2, p - 2 * W, p + 2 * W].some((q) => label[q] > 1)
      if (!near) continue
      const grain = (Math.random() - 0.5) * 7
      for (let k = 0; k < 3; k++) d[p * 4 + k] = bg[k] + grain
    }
  ctx.putImageData(px, 0, 0)
  return cuts.length ? { cuts, bare } : null
}

type Flyer = {
  group: Group
  wings: [Mesh, Mesh]
  curve: CatmullRomCurve3
  rest: Quaternion
  delay: number
  beat: number
  phase: number
}

const between = (a: number, b: number) => a + Math.random() * (b - a)

/** Off the wall, once round the room under the garlands, and out through one of the window's panes. */
function flightPath(start: Vector3, n: number) {
  const v = (x: number, y: number, z: number) => new Vector3(x + between(-0.12, 0.12), y + between(-0.15, 0.15), z + between(-0.15, 0.15))
  const pane = [0.19, 0.41, 0.63][n % 3]
  const loop = [v(0.35, 1.75, 0.9), v(-0.35, 1.95, 1.2), v(-0.8, 2.05, 0.3), v(-0.65, 1.85, -0.9), v(0.0, 2.05, -1.3), v(0.65, 1.9, -0.6), v(0.35, 1.7, 0.25), v(-0.25, 1.75, -0.5)]
  return new CatmullRomCurve3(
    [
      start,
      start.clone().add(new Vector3(-0.22, 0.04, 0)),
      ...loop,
      new Vector3(pane, 1.75, -1.75),
      new Vector3(pane, 1.8, -2.6),
      new Vector3(pane + between(-0.8, 0.8), 2.5, -4.5),
      new Vector3(pane + between(-3, 3), 4, -8.5),
    ],
    false,
    'centripetal',
  )
}

export function Butterflies() {
  const scene = useThree((s) => s.scene)
  const holder = useRef<Group>(null)
  const flight = useRef<{ t: number; flyers: Flyer[]; restore: () => void } | null>(null)
  const seen = useRef(wanted)
  const cut = useRef<ReturnType<typeof cutOut>>(null)
  const tools = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), p: new Vector3(), ahead: new Vector3(), x: new Vector3(), y: new Vector3(), z: new Vector3() }), [])

  const start = () => {
    const print = scene.getObjectByName('Poster_Butterflies_Print') as Mesh | undefined
    const mat = print?.material as MeshStandardMaterial | undefined
    const whole = mat?.map
    if (!mat || !whole?.image || !holder.current) return
    cut.current ??= cutOut(whole.image as CanvasImageSource)
    if (!cut.current) return
    const bare = new CanvasTexture(cut.current.bare)
    bare.colorSpace = whole.colorSpace
    bare.flipY = whole.flipY
    bare.channel = whole.channel
    bare.anisotropy = whole.anisotropy
    mat.map = bare
    const flyers = cut.current.cuts.map(({ texture, geometry, centre, axis }, n): Flyer => {
      const material = new MeshStandardMaterial({ map: texture, alphaTest: 0.5, side: DoubleSide, roughness: 0.95 })
      patchRoomMaterial(material)
      const group = new Group()
      const wings: [Mesh, Mesh] = [new Mesh(geometry[0], material), new Mesh(geometry[1], material)]
      wings.forEach((w) => (w.raycast = () => {}))
      group.add(...wings)
      const at = new Vector3(PRINT.x, PRINT.y - centre[1] * METRES, PRINT.z + centre[0] * METRES)
      // flat on the poster: wings facing the room, head the way it's printed
      const up = new Vector3(-1, 0, 0)
      const head = new Vector3(0, -axis[1], axis[0]).normalize()
      const rest = new Quaternion().setFromRotationMatrix(tools.m.makeBasis(new Vector3().crossVectors(up, head), up, head))
      group.position.copy(at)
      group.quaternion.copy(rest)
      holder.current!.add(group)
      return { group, wings, curve: flightPath(at, n), rest, delay: n * STAGGER, beat: between(15, 19), phase: between(0, 6) }
    })
    flight.current = {
      t: 0,
      flyers,
      restore: () => {
        mat.map = whole
        bare.dispose()
        for (const f of flyers) {
          f.group.removeFromParent()
          ;(f.wings[0].material as MeshStandardMaterial).dispose()
        }
      },
    }
  }

  useFrame((_, dt) => {
    if (seen.current !== wanted) {
      seen.current = wanted
      if (!flight.current) start()
    }
    const f = flight.current
    if (!f) return
    f.t += Math.min(dt, 0.05)
    let flying = false
    for (const b of f.flyers) {
      const t = f.t - b.delay
      if (t < 0) {
        flying = true
        continue
      }
      const u = Math.min(1, Math.max(0, (t - STIR) / FLY_SECONDS))
      if (u < 1) flying = true
      b.group.visible = u < 1
      // wings: slow stretches on the paper, then a quick beat
      const beat = t < STIR ? 0.45 * (1 - Math.cos((t / STIR) * Math.PI * 4)) * 0.5 : 0.35 + 0.75 * Math.sin(t * b.beat + b.phase)
      b.wings[0].rotation.z = beat
      b.wings[1].rotation.z = -beat
      if (t < STIR) continue
      const e = u * u * (3 - 2 * u) * 0.35 + u * 0.65 // eases off the wall, then steady
      b.curve.getPointAt(e, tools.p)
      b.curve.getPointAt(Math.min(1, e + 0.012), tools.ahead)
      const loose = Math.min(1, (t - STIR) / 1.4)
      const bob = 0.05 * loose
      b.group.position.copy(tools.p)
      b.group.position.y += bob * Math.sin(t * 5.2 + b.phase) + bob * 0.6 * Math.sin(t * 8.7)
      b.group.position.x += bob * 0.7 * Math.sin(t * 3.9 + b.phase)
      tools.z.subVectors(tools.ahead, tools.p)
      if (tools.z.lengthSq() < 1e-8) tools.z.set(0, 0.2, -1)
      tools.z.y = tools.z.y * 0.6 + tools.z.length() * 0.25 // nose a little up, as butterflies fly
      tools.z.normalize()
      tools.x.crossVectors(tools.y.set(0.25 * Math.sin(t * 2 + b.phase), 1, 0), tools.z).normalize()
      tools.y.crossVectors(tools.z, tools.x)
      tools.q.setFromRotationMatrix(tools.m.makeBasis(tools.x, tools.y, tools.z))
      b.group.quaternion.slerpQuaternions(b.rest, tools.q, loose * loose * (3 - 2 * loose))
      b.group.scale.setScalar((1 - 0.45 * loose) * Math.min(1, (1 - u) * 12))
    }
    if (!flying) {
      f.restore()
      flight.current = null
    }
  })

  return <group ref={holder} name="FlyingButterflies" />
}
