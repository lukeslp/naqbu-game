/**
 * The game's name as a solid: bold block letters, extruded and lit, for the title page to turn.
 * Words are put together from one point cloud per letter and place, so the title can scramble
 * from MORIA into the name a letter at a time without rebuilding anything. The name is also
 * registered with the other objects, so the lab can show it.
 */
import { Builder, registerShape, type Points } from './shapes-core'
import { GAME_NAME } from '../game/brand'

/**
 * Bold block letters, eight cells by seven with strokes two cells thick, so they read even small
 * and turned. The scramble draws from all of them.
 */
const LETTERS: Record<string, string[]> = {
  A: ['..####..', '.##..##.', '##....##', '########', '##....##', '##....##', '##....##'],
  B: ['#######.', '##....##', '##....##', '#######.', '##....##', '##....##', '#######.'],
  D: ['######..', '##...##.', '##....##', '##....##', '##....##', '##...##.', '######..'],
  E: ['########', '##......', '##......', '######..', '##......', '##......', '########'],
  G: ['.######.', '##....##', '##......', '##..####', '##....##', '##....##', '.######.'],
  H: ['##....##', '##....##', '##....##', '########', '##....##', '##....##', '##....##'],
  I: ['########', '...##...', '...##...', '...##...', '...##...', '...##...', '########'],
  K: ['##...##.', '##..##..', '##.##...', '####....', '##.##...', '##..##..', '##...##.'],
  L: ['##......', '##......', '##......', '##......', '##......', '##......', '########'],
  M: ['##....##', '###..###', '########', '##.##.##', '##....##', '##....##', '##....##'],
  N: ['##....##', '###...##', '####..##', '##.##.##', '##..####', '##...###', '##....##'],
  O: ['.######.', '##....##', '##....##', '##....##', '##....##', '##....##', '.######.'],
  P: ['#######.', '##....##', '##....##', '#######.', '##......', '##......', '##......'],
  Q: ['.######.', '##....##', '##....##', '##....##', '##..#.##', '##...##.', '.####.##'],
  R: ['#######.', '##....##', '##....##', '#######.', '##..##..', '##...##.', '##....##'],
  S: ['.######.', '##....##', '##......', '.######.', '......##', '##....##', '.######.'],
  T: ['########', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...'],
  U: ['##....##', '##....##', '##....##', '##....##', '##....##', '##....##', '.######.'],
  Z: ['########', '.....##.', '....##..', '...##...', '..##....', '.##.....', '########'],
}

/** The letters a scrambling slot passes through. */
export const SCRAMBLE_LETTERS = Object.keys(LETTERS)

/** Cell size, letter width and the gap between letters, in cells; and the depth, in object units. */
const PX = 0.065
const W = 8
const GAP = 3
const DEPTH = 0.09

/** Lit faces gold, the sides and back a darker bronze, so the depth reads as it turns. */
const paint = (_p: [number, number, number], n: [number, number, number]) => (Math.abs(n[2]) > 0.5 ? 0xf0c46a : 0x9a6a2a)

const letterCache = new Map<string, Points>()

/** One letter's points, placed at `slot` of a word `length` letters long (centered on the origin). */
function letterPoints(ch: string, slot: number, length: number): Points {
  const key = `${ch}:${slot}:${length}`
  let pts = letterCache.get(key)
  if (pts) return pts
  const rows = LETTERS[ch] ?? LETTERS.O
  const total = length * W + (length - 1) * GAP
  const left = slot * (W + GAP) - total / 2
  const b = new Builder(0.026)
  rows.forEach((row, r) => {
    // One block per run of solid cells along the row, so no seams show inside a stroke.
    for (let c = 0; c < W; ) {
      if (row[c] !== '#') {
        c++
        continue
      }
      let e = c
      while (e < W && row[e] === '#') e++
      const y1 = (3.5 - r) * PX
      b.box((left + c) * PX, y1 - PX, -DEPTH / 2, (left + e) * PX, y1, DEPTH / 2, paint)
      c = e
    }
  })
  letterCache.set(key, (pts = b.done()))
  return pts
}

const wordCache = new Map<string, Points>()
let scratch = new Float32Array(0)

/**
 * A word's points, put together from its letters'. `keep` caches the result (the name and the word
 * it starts from); a passing scramble word is written into one reused buffer instead, so a
 * scramble makes no garbage. That buffer is only good until the next call.
 */
export function wordPoints(word: string, keep = true): Points {
  const w = word.toUpperCase()
  const cached = wordCache.get(w)
  if (cached) return cached
  const parts = [...w].map((ch, i) => letterPoints(ch, i, w.length))
  const n = parts.reduce((m, p) => m + p.length, 0)
  let pts: Float32Array
  if (keep) pts = new Float32Array(n)
  else {
    if (scratch.length < n) scratch = new Float32Array(n * 1.25)
    pts = scratch.subarray(0, n)
  }
  let at = 0
  for (const p of parts) {
    pts.set(p, at)
    at += p.length
  }
  if (keep) {
    if (wordCache.size > 8) wordCache.clear()
    wordCache.set(w, pts)
  }
  return pts
}

/**
 * The word shown `t` seconds into a scramble from `from` to `to` (same length): each letter in
 * turn, left to right, flickers through other letters and lands on its own. Before 0 it is `from`.
 */
export function scrambleWord(from: string, to: string, t: number): string {
  if (t <= 0) return from
  let out = ''
  for (let i = 0; i < to.length; i++) {
    const settle = 0.55 + i * 0.3
    if (t >= settle) out += to[i]
    else if (t < 0.12 + i * 0.12) out += from[i] ?? to[i]
    else {
      // A new letter about every 70 ms, picked by slot and step so it is the same every time.
      const step = Math.floor(t / 0.07)
      const v = Math.sin((i + 1) * 91.7 + step * 47.3) * 43758.5453
      out += SCRAMBLE_LETTERS[Math.floor((v - Math.floor(v)) * SCRAMBLE_LETTERS.length)]
    }
  }
  return out
}

/** When a scramble from `from` to `to` has finished, in seconds. */
export const scrambleLength = (to: string) => 0.55 + (to.length - 1) * 0.3

registerShape('title-name', {
  name: `${GAME_NAME} (title)`,
  category: 'classic',
  note: 'The name in solid letters, turning',
  tilt: 0.08,
  hold: 0.08,
  build: () => wordPoints(GAME_NAME),
})
