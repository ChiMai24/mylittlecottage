// A jigsaw of a postcard: 9 or 16 interlocking pieces to drag onto the board.
// A piece let go near its place snaps in. Works with a mouse or a finger.

import { useEffect, useMemo, useRef, useState } from 'react'
import { playSound } from '../../audio/sfx'
import { Petals } from './Paper'

type Piece = { id: number; col: number; row: number; x: number; y: number; placed: boolean }

/** Units of the drawing: the card's longer side. */
const LONG = 600
const SNAP = 0.28 // of a piece's size

/** One edge of a piece from (0,0) to (length,0): a flat side, or a knob to the left (+1) or right (-1) of the way. */
function edge(length: number, knob: number, point: (along: number, out: number) => string) {
  if (!knob) return `L${point(length, 0)}`
  const n = knob * length * 0.24
  return [
    `C${point(length * 0.2, 0)} ${point(length * 0.45, -n * 0.18)} ${point(length * 0.4, n * 0.3)}`,
    `C${point(length * 0.28, n * 0.95)} ${point(length * 0.72, n * 0.95)} ${point(length * 0.6, n * 0.3)}`,
    `C${point(length * 0.55, -n * 0.18)} ${point(length * 0.8, 0)} ${point(length, 0)}`,
  ].join('')
}

/** The outline of a piece whose top-left corner is at (0, 0). Knobs: +1 sticks out, -1 goes in, 0 is flat. */
function outline(w: number, h: number, [top, right, bottom, left]: number[]) {
  const p = (x: number, y: number) => `${x.toFixed(1)},${y.toFixed(1)} `
  return (
    `M${p(0, 0)}` +
    edge(w, top, (a, o) => p(a, -o)) +
    edge(h, right, (a, o) => p(w + o, a)) +
    edge(w, bottom, (a, o) => p(w - a, h + o)) +
    edge(h, left, (a, o) => p(-o, h - a)) +
    'Z'
  )
}

export function Jigsaw({ picture, aspect, onSolved }: { picture: string; aspect: number; onSolved: () => void }) {
  const [side, setSide] = useState(3)
  const [round, setRound] = useState(0)
  const [pieces, setPieces] = useState<Piece[]>([])
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null)
  const svg = useRef<SVGSVGElement>(null)

  const W = aspect >= 1 ? LONG : LONG * aspect
  const H = aspect >= 1 ? LONG / aspect : LONG
  const pw = W / side
  const ph = H / side
  // the loose pieces wait beside the board on wide screens, and under it on tall ones
  const [wide] = useState(() => window.innerWidth > window.innerHeight)
  const view = wide ? { w: W * 2.05, h: H * 1.12 } : { w: W * 1.12, h: H * 1.95 }
  const board = { x: W * 0.06, y: H * 0.06 }

  const shapes = useMemo(() => {
    // each inner line's knobs point a random way; the two pieces along it share it
    const flip = () => (Math.random() < 0.5 ? 1 : -1)
    const across = Array.from({ length: side }, () => Array.from({ length: side - 1 }, flip)) // right of (col,row)
    const down = Array.from({ length: side - 1 }, () => Array.from({ length: side }, flip)) // below (col,row)
    return Array.from({ length: side * side }, (_, i) => {
      const col = i % side
      const row = (i / side) | 0
      return outline(pw, ph, [
        row ? -down[row - 1][col] : 0,
        col < side - 1 ? across[row][col] : 0,
        row < side - 1 ? down[row][col] : 0,
        col ? -across[row][col - 1] : 0,
      ])
    })
  }, [side, pw, ph, round])

  // scatter the pieces over the waiting area, in a loose shuffled grid
  useEffect(() => {
    const n = side * side
    const order = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5)
    const area = wide ? { x: W * 1.16, y: H * 0.05, w: W * 0.84, h: H * 1.02 } : { x: W * 0.06, y: H * 1.14, w: W, h: H * 0.76 }
    const cols = Math.ceil(Math.sqrt((n * area.w) / pw / (area.h / ph)))
    const rows = Math.ceil(n / cols)
    setPieces(
      order.map((id, k) => ({
        id,
        col: id % side,
        row: (id / side) | 0,
        x: area.x + ((k % cols) / Math.max(1, cols - 1)) * (area.w - pw) + (Math.random() - 0.5) * pw * 0.12,
        y: area.y + (((k / cols) | 0) / Math.max(1, rows - 1)) * (area.h - ph) + (Math.random() - 0.5) * ph * 0.12,
        placed: false,
      })),
    )
  }, [side, round]) // eslint-disable-line react-hooks/exhaustive-deps

  const solved = pieces.length > 0 && pieces.every((p) => p.placed)
  useEffect(() => {
    if (!solved) return
    playSound('win')
    onSolved()
  }, [solved]) // eslint-disable-line react-hooks/exhaustive-deps

  const point = (e: React.PointerEvent) => {
    const box = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - box.left) / box.width) * view.w, y: ((e.clientY - box.top) / box.height) * view.h }
  }
  const grab = (e: React.PointerEvent, p: Piece) => {
    if (p.placed) return
    const at = point(e)
    drag.current = { id: p.id, dx: at.x - p.x, dy: at.y - p.y }
    svg.current!.setPointerCapture(e.pointerId)
    setPieces((all) => [...all.filter((q) => q.id !== p.id), p]) // on top of the others
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const at = point(e)
    const x = Math.min(Math.max(at.x - d.dx, -pw * 0.3), view.w - pw * 0.7)
    const y = Math.min(Math.max(at.y - d.dy, -ph * 0.3), view.h - ph * 0.7)
    setPieces((all) => all.map((p) => (p.id === d.id ? { ...p, x, y } : p)))
  }
  const placed = pieces.filter((p) => p.placed).length
  useEffect(() => {
    if (placed && !solved) playSound('place')
  }, [placed, solved])
  const drop = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    setPieces((all) => {
      const p = all.find((q) => q.id === d.id)!
      const home = { x: board.x + p.col * pw, y: board.y + p.row * ph }
      if (Math.hypot(p.x - home.x, p.y - home.y) > SNAP * Math.min(pw, ph)) return all
      // placed pieces go to the back, so loose ones can't get stuck under them
      return [{ ...p, ...home, placed: true }, ...all.filter((q) => q.id !== d.id)]
    })
  }

  return (
    <div className="jigsaw">
      <svg
        key={`${side}-${round}`}
        ref={svg}
        viewBox={`0 0 ${view.w} ${view.h}`}
        style={{ aspectRatio: `${view.w} / ${view.h}` }}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={drop}
        role="group"
        aria-label={`Jigsaw with ${side * side} pieces, ${pieces.filter((p) => p.placed).length} placed`}
      >
        <defs>
          {shapes.map((d, i) => (
            <clipPath key={i} id={`piece-${i}`}>
              <path d={d} />
            </clipPath>
          ))}
        </defs>
        <rect x={board.x} y={board.y} width={W} height={H} rx={4} className="jigsaw-board" />
        <image href={picture} x={board.x} y={board.y} width={W} height={H} opacity={0.12} preserveAspectRatio="none" />
        {pieces.map((p) => (
          <g key={p.id} data-piece={p.id} transform={`translate(${p.x} ${p.y})`} className={p.placed ? 'jigsaw-piece is-placed' : 'jigsaw-piece'} onPointerDown={(e) => grab(e, p)}>
            <g clipPath={`url(#piece-${p.id})`}>
              <image href={picture} x={-p.col * pw} y={-p.row * ph} width={W} height={H} preserveAspectRatio="none" />
            </g>
            <path d={shapes[p.id]} className="jigsaw-line" />
          </g>
        ))}
      </svg>
      {solved && <Petals />}
      <div className="jigsaw-bar">
        <span>{solved ? 'All done!' : 'Drag the pieces onto the card'}</span>
        <button className="hud-button" onClick={() => setRound((r) => r + 1)}>
          Shuffle
        </button>
        {[3, 4].map((n) => (
          <button key={n} className={`hud-button${side === n ? ' is-on' : ''}`} aria-pressed={side === n} onClick={() => setSide(n)}>
            {n * n} pieces
          </button>
        ))}
      </div>
    </div>
  )
}
