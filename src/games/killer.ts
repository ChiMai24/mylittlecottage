// Killer sudoku: a solver and a generator. Every puzzle has exactly one
// solution: the generator cuts a solved grid into cages, counts solutions, and
// splits cages where two solutions disagree until only one is left.
// Runs in a worker (killerWorker.ts), so making a hard one never freezes the room.

export type Difficulty = 'easy' | 'medium' | 'hard'
export type Cage = { sum: number; cells: number[] }
export type Puzzle = { difficulty: Difficulty; cages: Cage[]; solution: number[] }

export const rowOf = (c: number) => (c / 9) | 0
export const colOf = (c: number) => c % 9
export const boxOf = (c: number) => ((rowOf(c) / 3) | 0) * 3 + ((colOf(c) / 3) | 0)

const ALL = 0b1111111110 // bits 1–9
const bits = (m: number) => {
  let n = 0
  for (; m; m &= m - 1) n++
  return n
}

/** COMBOS[size][sum]: every set of different digits of that size and sum, as bit masks. */
const COMBOS: number[][][] = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []))
for (let m = 0; m <= ALL; m += 2) {
  let sum = 0
  for (let d = 1; d <= 9; d++) if (m & (1 << d)) sum += d
  COMBOS[bits(m)][sum].push(m)
}

/** Cells joined up, down, left and right. */
const NEIGHBOURS: number[][] = Array.from({ length: 81 }, (_, c) => {
  const out: number[] = []
  if (rowOf(c) > 0) out.push(c - 9)
  if (rowOf(c) < 8) out.push(c + 9)
  if (colOf(c) > 0) out.push(c - 1)
  if (colOf(c) < 8) out.push(c + 1)
  return out
})

/** Up to `limit` solutions, or null when it takes more than `budget` steps to tell. */
export function solve(cages: Cage[], limit = 2, budget = 60_000): number[][] | null {
  const row = new Int32Array(9)
  const col = new Int32Array(9)
  const box = new Int32Array(9)
  const used = new Int32Array(cages.length)
  const left = cages.map((g) => g.sum)
  const open = cages.map((g) => g.cells.length)
  const cageOf = new Int32Array(81)
  cages.forEach((g, i) => g.cells.forEach((c) => (cageOf[c] = i)))
  const grid = new Array<number>(81).fill(0)
  const found: number[][] = []
  let steps = 0

  /** Digits a cage can still take: those in some combination that fits what's left. */
  const cageDigits = (i: number) => {
    let m = 0
    if (left[i] > 0 && left[i] <= 45) for (const c of COMBOS[open[i]][left[i]]) if (!(c & used[i])) m |= c
    return m
  }

  const search = (filled: number): boolean => {
    if (++steps > budget) return false
    if (filled === 81) {
      found.push([...grid])
      return found.length < limit
    }
    const allowed = cages.map((_, i) => (open[i] ? cageDigits(i) : 0))
    let best = -1
    let bestMask = 0
    let bestCount = 10
    for (let c = 0; c < 81 && bestCount > 1; c++) {
      if (grid[c]) continue
      const m = allowed[cageOf[c]] & ~(row[rowOf(c)] | col[colOf(c)] | box[boxOf(c)])
      const n = bits(m)
      if (n < bestCount) {
        best = c
        bestMask = m
        bestCount = n
        if (!n) return true // a dead end
      }
    }
    const i = cageOf[best]
    for (let d = 1; d <= 9; d++) {
      const b = 1 << d
      if (!(bestMask & b)) continue
      grid[best] = d
      row[rowOf(best)] |= b
      col[colOf(best)] |= b
      box[boxOf(best)] |= b
      used[i] |= b
      left[i] -= d
      open[i]--
      const go = search(filled + 1)
      grid[best] = 0
      row[rowOf(best)] &= ~b
      col[colOf(best)] &= ~b
      box[boxOf(best)] &= ~b
      used[i] &= ~b
      left[i] += d
      open[i]++
      if (!go) return false
    }
    return true
  }
  search(0)
  return steps > budget ? null : found
}

const shuffled = <T>(list: T[], rand: () => number) => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** A random full grid: the basic pattern with its digits, rows, columns and bands shuffled. */
function solvedGrid(rand: () => number) {
  const order = () => shuffled([0, 1, 2], rand).flatMap((b) => shuffled([0, 1, 2], rand).map((k) => b * 3 + k))
  const rows = order()
  const cols = order()
  const digits = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], rand)
  const flip = rand() < 0.5
  return Array.from({ length: 81 }, (_, c) => {
    const r = rows[flip ? colOf(c) : rowOf(c)]
    const k = cols[flip ? rowOf(c) : colOf(c)]
    return digits[(r * 3 + ((r / 3) | 0) + k) % 9]
  })
}

/** How often each cage size comes up, and how many one-cell cages (given digits) a puzzle may have. */
const LEVELS: Record<Difficulty, { sizes: [size: number, weight: number][]; givens: [min: number, max: number] }> = {
  easy: { sizes: [[2, 0.65], [3, 0.35]], givens: [7, 14] },
  medium: { sizes: [[2, 0.4], [3, 0.42], [4, 0.18]], givens: [1, 6] },
  hard: { sizes: [[2, 0.25], [3, 0.4], [4, 0.25], [5, 0.1]], givens: [0, 2] },
}

function cutCages(solution: number[], level: Difficulty, rand: () => number) {
  const { sizes, givens } = LEVELS[level]
  const biggest = sizes[sizes.length - 1][0]
  const taken = new Array<boolean>(81).fill(false)
  const cages: number[][] = []
  const order = shuffled([...Array(81).keys()], rand)
  for (const c of order.slice(0, givens[0])) {
    taken[c] = true
    cages.push([c])
  }
  for (const start of order) {
    if (taken[start]) continue
    let r = rand()
    const size = (sizes.find(([, w]) => (r -= w) < 0) ?? sizes[0])[0]
    const cage = [start]
    taken[start] = true
    while (cage.length < size) {
      const next = shuffled(
        cage.flatMap((c) => NEIGHBOURS[c]).filter((c) => !taken[c] && !cage.some((k) => solution[k] === solution[c])),
        rand,
      )[0]
      if (next === undefined) break
      cage.push(next)
      taken[next] = true
    }
    cages.push(cage)
  }
  // a cell left on its own joins a neighbouring cage where it can
  for (let i = cages.length - 1; i >= givens[0]; i--) {
    if (cages[i].length > 1) continue
    const c = cages[i][0]
    const host = cages.find(
      (g, j) => j >= givens[0] && j !== i && g.length < biggest && g.some((k) => NEIGHBOURS[c].includes(k)) && !g.some((k) => solution[k] === solution[c]),
    )
    if (host) {
      host.push(c)
      cages.splice(i, 1)
    }
  }
  return cages
}

/** Do the cells hang together? */
function joined(cells: number[]) {
  const seen = new Set([cells[0]])
  const todo = [cells[0]]
  while (todo.length) for (const n of NEIGHBOURS[todo.pop()!]) if (cells.includes(n) && !seen.has(n)) seen.add(n), todo.push(n)
  return seen.size === cells.length
}

export function generate(difficulty: Difficulty, rand: () => number = Math.random): Puzzle {
  const [, most] = LEVELS[difficulty].givens
  for (let attempt = 0; ; attempt++) {
    // after many unlucky tries, allow a few more given digits so it always finishes
    const allowed = most + Math.floor(attempt / 25)
    const solution = solvedGrid(rand)
    const cells = cutCages(solution, difficulty, rand)
    const withSums = () => cells.map((g) => ({ sum: g.reduce((s, c) => s + solution[c], 0), cells: [...g].sort((a, b) => a - b) }))
    for (let fix = 0; fix < 30; fix++) {
      if (cells.filter((g) => g.length === 1).length > allowed) break
      const cages = withSums()
      const found = solve(cages)
      if (!found) break // too tangled to check quickly: start again
      if (found.length === 1) return { difficulty, cages: cages.sort((a, b) => a.cells[0] - b.cells[0]), solution }
      // two solutions: split a cage where they disagree
      const other = found.find((f) => f.some((d, c) => d !== solution[c]))!
      const cuts = shuffled(cells.filter((g) => g.length > 1 && g.some((c) => other[c] !== solution[c])), rand)
      // big cages first: cutting those doesn't leave single cells behind
      const cage = cuts.sort((a, b) => b.length - a.length)[0]
      const wrong = cage.filter((c) => other[c] !== solution[c])
      let done = false
      for (const first of shuffled(wrong, rand)) {
        const mates = cage.length > 3 ? shuffled(NEIGHBOURS[first].filter((c) => cage.includes(c)), rand) : []
        for (const piece of [...mates.map((m) => [first, m]), [first]]) {
          const rest = cage.filter((c) => !piece.includes(c))
          if (!rest.length || !joined(rest)) continue
          cells.splice(cells.indexOf(cage), 1, piece, rest)
          done = true
          break
        }
        if (done) break
      }
      if (!done) break
    }
  }
}
