// Killer sudoku (the plush lion): fill the grid so every row, column and box
// holds 1–9, and each dashed cage adds up to its little number with no digit
// twice. Notes, checking, undo, a timer and three levels. The game is saved in
// the visitor's browser, so they can leave and come back to it.

import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { playSound } from '../../audio/sfx'
import { boxOf, colOf, rowOf, type Difficulty, type Puzzle } from '../../games/killer'
import { load, save } from '../../play/store'
import { Paper, Petals } from './Paper'

const GAME_KEY = 'chi-room:sudoku'
const BEST_KEY = 'chi-room:sudoku-best'
const LEVELS: Difficulty[] = ['easy', 'medium', 'hard']
const TINTS = ['#fdeaf1', '#fff6d8', '#e6f4ea', '#e8eefb', '#f3e9fa']

type Cells = { digits: number[]; notes: number[] } // notes: bit masks
type Game = Cells & { puzzle: Puzzle; seconds: number; past: Cells[]; checked: number[]; done: boolean }
type Act =
  | { do: 'start'; puzzle: Puzzle }
  | { do: 'digit'; cell: number; digit: number; note: boolean }
  | { do: 'clear'; cell: number }
  | { do: 'undo' | 'check' | 'tick' }

const fresh = (puzzle: Puzzle): Game => ({ puzzle, digits: Array(81).fill(0), notes: Array(81).fill(0), seconds: 0, past: [], checked: [], done: false })

const validGame = (v: unknown) => {
  const g = v as Game
  return Array.isArray(g?.digits) && g.digits.length === 81 && g.notes?.length === 81 && g.puzzle?.solution?.length === 81 && Array.isArray(g.puzzle.cages) && LEVELS.includes(g.puzzle.difficulty)
}

const peers = Array.from({ length: 81 }, (_, a) =>
  Array.from({ length: 81 }, (_, b) => b).filter((b) => b !== a && (rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b))),
)
const cageAt = (p: Puzzle, cell: number) => p.cages.find((g) => g.cells.includes(cell))!

const swap = (list: number[], at: number, value: number) => list.map((v, i) => (i === at ? value : v))

function reduce(g: Game | null, a: Act): Game | null {
  if (a.do === 'start') return fresh(a.puzzle)
  if (!g) return g
  const remember = (next: Cells): Game => {
    const done = next.digits.every((d, i) => d === g.puzzle.solution[i])
    return { ...g, ...next, past: [...g.past.slice(-199), { digits: g.digits, notes: g.notes }], checked: [], done }
  }
  switch (a.do) {
    case 'tick':
      return g.done ? g : { ...g, seconds: g.seconds + 1 }
    case 'undo': {
      const last = g.past[g.past.length - 1]
      return last && !g.done ? { ...g, ...last, past: g.past.slice(0, -1), checked: [] } : g
    }
    case 'check':
      return { ...g, checked: g.digits.flatMap((d, i) => (d && d !== g.puzzle.solution[i] ? [i] : [])) }
    case 'clear':
      if (g.done || (!g.digits[a.cell] && !g.notes[a.cell])) return g
      return remember({ digits: swap(g.digits, a.cell, 0), notes: swap(g.notes, a.cell, 0) })
    case 'digit': {
      if (g.done) return g
      const bit = 1 << a.digit
      if (a.note) return g.digits[a.cell] ? g : remember({ digits: g.digits, notes: swap(g.notes, a.cell, g.notes[a.cell] ^ bit) })
      const same = g.digits[a.cell] === a.digit
      // a placed digit crosses itself off the notes it rules out
      const ruledOut = new Set(same ? [] : [...peers[a.cell], ...cageAt(g.puzzle, a.cell).cells])
      return remember({
        digits: swap(g.digits, a.cell, same ? 0 : a.digit),
        notes: g.notes.map((n, i) => (i === a.cell ? 0 : ruledOut.has(i) ? n & ~bit : n)),
      })
    }
  }
  return g
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function SudokuPanel() {
  const [game, act] = useReducer(reduce, null, () => {
    const g = load<Game | null>(GAME_KEY, null, validGame)
    return g && { ...g, past: [], checked: [] }
  })
  const [making, setMaking] = useState<Difficulty | null>(null)
  const [failed, setFailed] = useState(false)
  /** The level asked for while a game is under way: check first, so nobody loses one by a stray click. */
  const [asking, setAsking] = useState<Difficulty | null>(null)
  const [cell, setCell] = useState(40)
  const [noting, setNoting] = useState(false)
  const [said, setSaid] = useState('')
  const [best, setBest] = useState<Partial<Record<Difficulty, number>>>(() => load(BEST_KEY, {}, (v) => typeof v === 'object'))
  const board = useRef<HTMLDivElement>(null)
  const worker = useRef<Worker | null>(null)

  const start = (level: Difficulty) => {
    setMaking(level)
    setAsking(null)
    setFailed(false)
    setSaid('')
    worker.current?.terminate()
    const w = new Worker(new URL('../../games/killerWorker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    w.onmessage = (e: MessageEvent<Puzzle>) => {
      act({ do: 'start', puzzle: e.data })
      setMaking(null)
      w.terminate()
      board.current?.focus()
    }
    w.onerror = () => {
      setMaking(null)
      setFailed(true)
    }
    w.postMessage(level)
  }
  // the sound of whatever just changed on the paper
  const before = useRef(game)
  useEffect(() => {
    const was = before.current
    before.current = game
    if (!game || !was || was === game) return
    if (game.puzzle !== was.puzzle) playSound('paper')
    else if (game.done && !was.done) playSound('win')
    else if (game.checked !== was.checked && game.checked.length) playSound('notYet')
    else if (game.digits !== was.digits || game.notes !== was.notes) playSound(game.digits.some((d, i) => d && d !== was.digits[i]) || game.notes.some((n, i) => n & ~was.notes[i]) ? 'pencil' : 'erase')
  }, [game])

  useEffect(() => {
    if (!game) start('easy')
    board.current?.focus()
    return () => worker.current?.terminate()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // the clock runs only while the game is open and on screen
  const running = !!game && !game.done && !making
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => !document.hidden && act({ do: 'tick' }), 1000)
    return () => clearInterval(id)
  }, [running])

  useEffect(() => {
    if (game) save(GAME_KEY, { ...game, past: [], checked: [] })
  }, [game])

  const wasDone = useRef(!!game?.done)
  useEffect(() => {
    if (game?.done && !wasDone.current) {
      const { difficulty } = game.puzzle
      const record = !best[difficulty] || game.seconds < best[difficulty]!
      if (record) {
        const next = { ...best, [difficulty]: game.seconds }
        setBest(next)
        save(BEST_KEY, next)
      }
      setSaid(`Solved in ${clock(game.seconds)}!${record ? ' Your best time so far.' : ''}`)
    }
    wasDone.current = !!game?.done
  }, [game?.done]) // eslint-disable-line react-hooks/exhaustive-deps

  const put = (digit: number) => {
    setSaid('')
    act({ do: 'digit', cell, digit, note: noting })
  }
  const check = () => {
    if (!game) return
    act({ do: 'check' })
    const wrong = game.digits.filter((d, i) => d && d !== game.puzzle.solution[i]).length
    setSaid(wrong ? `${wrong} ${wrong === 1 ? "digit isn't" : "digits aren't"} right yet.` : 'So far, so good!')
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return
    e.stopPropagation() // arrows and letters are for the board, not the camera
    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() === 'z') act({ do: 'undo' })
      return
    }
    const step = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (step) {
      e.preventDefault()
      const across = Math.abs(step) === 1
      setCell((c) => (across ? rowOf(c) * 9 + ((colOf(c) + step + 9) % 9) : (c + step + 81) % 81))
    } else if (/^[1-9]$/.test(e.key)) put(+e.key)
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') act({ do: 'clear', cell })
    else if (e.key.toLowerCase() === 'n') setNoting((n) => !n)
  }

  const left = (d: number) => 9 - (game?.digits.filter((x) => x === d).length ?? 0)

  return (
    <Paper title="Killer sudoku" className="sudoku-panel">
      <div className="sudoku-top">
        <div className="segmented" role="group" aria-label="New game">
          {LEVELS.map((l) => (
            <button key={l} className={`segmented-option${(making ?? game?.puzzle.difficulty) === l ? ' is-selected' : ''}`} onClick={() => (game && !game.done && !failed && game.digits.some(Boolean) ? setAsking(l) : start(l))} title={`New ${l} game`}>
              {l[0].toUpperCase() + l.slice(1)}
            </button>
          ))}
        </div>
        <span className="sudoku-clock" aria-label="Time">
          {clock(game?.seconds ?? 0)}
        </span>
      </div>
      {asking && (
        <div className="sudoku-ask">
          <span>Start a new {asking} puzzle? This one will be gone.</span>
          <button className="hud-button" onClick={() => start(asking)}>
            New puzzle
          </button>
          <button className="hud-button" onClick={() => setAsking(null)}>
            Keep playing
          </button>
        </div>
      )}
      <div
        ref={board}
        className="sudoku-board"
        tabIndex={0}
        onKeyDown={onKey}
        role="application"
        aria-label="Sudoku board. Move with the arrow keys, type a digit, N for notes, Backspace to clear."
      >
        {game && <Board game={game} cell={cell} onPick={setCell} />}
        {making && <div className="sudoku-making">Making a new {making} puzzle…</div>}
        {failed && <div className="sudoku-making">That didn't work. Please pick a level again.</div>}
        {game?.done && !making && <Petals />}
      </div>
      <p className="visually-hidden" aria-live="polite">
        {game && `Row ${rowOf(cell) + 1}, column ${colOf(cell) + 1}: ${game.digits[cell] || 'empty'}. Cage of ${cageAt(game.puzzle, cell).sum}.`}
      </p>
      <p className="sudoku-said" aria-live="polite">
        {said || (game?.done ? `Solved in ${clock(game.seconds)}!` : 'Each dashed cage adds up to its number, with no digit twice.')}
      </p>
      <div className="sudoku-pad" data-quiet onMouseDown={(e) => e.preventDefault() /* keep the board focused for typing */}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <button key={d} className={`sudoku-key${noting ? ' is-note' : ''}`} disabled={left(d) <= 0 && !noting} onClick={() => put(d)} aria-label={`${noting ? 'Note ' : ''}${d}`}>
            {d}
          </button>
        ))}
      </div>
      <div className="sudoku-tools" onMouseDown={(e) => e.preventDefault()}>
        <button className={`hud-button${noting ? ' is-on' : ''}`} aria-pressed={noting} onClick={() => setNoting(!noting)}>
          Notes {noting ? 'on' : 'off'}
        </button>
        <button className="hud-button" onClick={() => act({ do: 'clear', cell })}>
          Erase
        </button>
        <button className="hud-button" onClick={() => act({ do: 'undo' })} disabled={!game?.past.length || game.done}>
          Undo
        </button>
        <button className="hud-button" onClick={check} disabled={!game || game.done}>
          Check
        </button>
      </div>
      {Object.keys(best).length > 0 && (
        <p className="sudoku-best">
          Best times: {LEVELS.filter((l) => best[l]).map((l) => `${l} ${clock(best[l]!)}`).join(' · ')}
        </p>
      )}
    </Paper>
  )
}

const S = 60 // one cell, in drawing units
const INSET = 5

/** Dashed outlines just inside each cage, and a pastel tint so neighbouring cages are easy to tell apart. */
function drawCages(p: Puzzle) {
  const cageOf = new Array<number>(81)
  p.cages.forEach((g, i) => g.cells.forEach((c) => (cageOf[c] = i)))
  const tint: number[] = []
  let lines = ''
  p.cages.forEach((g, i) => {
    const taken = new Set<number>()
    for (const c of g.cells) {
      const r = rowOf(c)
      const k = colOf(c)
      const same = (dr: number, dk: number) => r + dr >= 0 && r + dr < 9 && k + dk >= 0 && k + dk < 9 && cageOf[(r + dr) * 9 + k + dk] === i
      for (const [dr, dk] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const rr = r + dr
        const kk = k + dk
        if (rr < 0 || rr > 8 || kk < 0 || kk > 8) continue
        const other = cageOf[rr * 9 + kk]
        if (other !== i && tint[other] !== undefined) taken.add(tint[other])
      }
      const x = k * S
      const y = r * S
      const [up, down, lf, rt] = [same(-1, 0), same(1, 0), same(0, -1), same(0, 1)]
      const x0 = x + (lf ? 0 : INSET)
      const x1 = x + S - (rt ? 0 : INSET)
      const y0 = y + (up ? 0 : INSET)
      const y1 = y + S - (down ? 0 : INSET)
      if (!up) lines += `M${x0} ${y + INSET}H${x1}`
      if (!down) lines += `M${x0} ${y + S - INSET}H${x1}`
      if (!lf) lines += `M${x + INSET} ${y0}V${y1}`
      if (!rt) lines += `M${x + S - INSET} ${y0}V${y1}`
      // inner corners, where the cage turns
      if (up && lf && !same(-1, -1)) lines += `M${x} ${y + INSET}H${x + INSET}V${y}`
      if (up && rt && !same(-1, 1)) lines += `M${x + S} ${y + INSET}H${x + S - INSET}V${y}`
      if (down && lf && !same(1, -1)) lines += `M${x} ${y + S - INSET}H${x + INSET}V${y + S}`
      if (down && rt && !same(1, 1)) lines += `M${x + S} ${y + S - INSET}H${x + S - INSET}V${y + S}`
    }
    tint[i] = TINTS.findIndex((_, t) => !taken.has(t))
    if (tint[i] < 0) tint[i] = i % TINTS.length
  })
  return { cageOf, lines, tint }
}

function Board({ game, cell, onPick }: { game: Game; cell: number; onPick: (c: number) => void }) {
  const { puzzle, digits, notes, checked } = game
  const { cageOf, lines, tint } = useMemo(() => drawCages(puzzle), [puzzle])
  // digits that clash with another, and full cages with the wrong total
  const clash = useMemo(() => {
    const bad = new Set<number>()
    digits.forEach((d, i) => {
      if (d && (peers[i].some((p) => digits[p] === d) || puzzle.cages[cageOf[i]].cells.some((p) => p !== i && digits[p] === d))) bad.add(i)
    })
    return bad
  }, [digits, puzzle, cageOf])
  const offSum = puzzle.cages.map((g) => g.cells.every((c) => digits[c]) && g.cells.reduce((s, c) => s + digits[c], 0) !== g.sum)
  const chosen = digits[cell]

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const k = Math.min(8, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * 9)))
    const r = Math.min(8, Math.max(0, Math.floor(((e.clientY - box.top) / box.height) * 9)))
    onPick(r * 9 + k)
  }

  return (
    <svg viewBox={`-2 -2 ${S * 9 + 4} ${S * 9 + 4}`} onPointerDown={pick} aria-hidden="true">
      {digits.map((d, i) => {
        const near = rowOf(i) === rowOf(cell) || colOf(i) === colOf(cell) || boxOf(i) === boxOf(cell)
        return (
          <g key={i} transform={`translate(${colOf(i) * S} ${rowOf(i) * S})`}>
            <rect width={S} height={S} fill={TINTS[tint[cageOf[i]]]} />
            {near && <rect width={S} height={S} fill="rgba(160,120,80,0.09)" />}
            {!!chosen && d === chosen && i !== cell && <rect width={S} height={S} fill="rgba(233,143,184,0.28)" />}
            {i === cell && <rect width={S} height={S} fill="rgba(233,143,184,0.5)" />}
            {d ? (
              <text x={S / 2} y={S / 2 + 13} className={`sudoku-digit${checked.includes(i) ? ' is-wrong' : clash.has(i) ? ' is-clash' : ''}`}>
                {d}
              </text>
            ) : (
              notes[i] > 0 &&
              [1, 2, 3, 4, 5, 6, 7, 8, 9].map(
                (n) =>
                  notes[i] & (1 << n) && (
                    <text key={n} x={14 + ((n - 1) % 3) * 16} y={26 + (((n - 1) / 3) | 0) * 13.5} className="sudoku-note">
                      {n}
                    </text>
                  ),
              )
            )}
          </g>
        )
      })}
      {Array.from({ length: 10 }, (_, i) => (
        <path key={i} d={`M${i * S} 0V${S * 9}M0 ${i * S}H${S * 9}`} className={i % 3 ? 'sudoku-thin' : 'sudoku-thick'} />
      ))}
      <path d={lines} className="sudoku-cages" />
      {puzzle.cages.map((g, i) => {
        const c = Math.min(...g.cells)
        const w = g.sum > 9 ? 19 : 11
        return (
          <g key={i} transform={`translate(${colOf(c) * S + 3} ${rowOf(c) * S + 3})`}>
            <rect width={w} height={14} fill={TINTS[tint[i]]} />
            <text x={1} y={12} className={`sudoku-sum${offSum[i] ? ' is-wrong' : ''}`}>
              {g.sum}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
