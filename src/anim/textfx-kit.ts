/**
 * The kit for text styles on the message line (MSG_ROWS, at the foot of the screen). The game writes the line as usual; a
 * style finds it on screen each frame (see `locateText`, which follows the word wrap) and redraws
 * those letters for a moment. When a style ends, is snapped, or runs in calm mode, it draws
 * nothing, so what is left is always exactly the line as written.
 */
import { CHARSET, F, MSG_ROWS, glyphIndex, type Term } from '../core/term'
import { locateText } from './decode'
import { type CellFx, rgb, setColor } from './layer'

export interface TextFxOpts {
  /** The text to animate, exactly as written on the message line (the whole line or a part of it). */
  text: string
  /** Message rows; default MSG_ROWS.  */
  rows?: number[]
  cols?: number
  /** Accent color; each style has its own default. */
  color?: number
  /** Length multiplier: 1 is the style's own pace, 2 takes twice as long. */
  pace?: number
  /** Varies the random details from one run to the next. */
  seed?: number
}

/** A text style as the lab lists it. */
export interface TextStyleInfo {
  /** Button label: plain words. */
  label: string
  /** The sample line the lab writes on the message line. */
  line: string
  /** The part of the line the style animates; default the whole line. */
  part?: string
  /** The color the game writes the sample line in; default the usual message color. */
  lineColor?: number
  /** Status line shown when it plays: one or two plain sentences. */
  note: string
  make: (o: TextFxOpts) => CellFx
}

export interface TextFrame {
  /** Seconds since the start, at the style's own pace (already divided by `pace`). */
  t: number
  /** Cell index of each character; -1 for a space the word wrap turned into a row break. */
  cells: number[]
  chars: string[]
  n: number
  /** The written color of each character (3 floats per character), read before the style draws. */
  base: Float32Array
  /** The accent color as 0..1 channels. */
  accent: [number, number, number]
  rows: number[]
  cols: number
  seed: number
}

export interface TextDefaults {
  color: number
  /** When the style ends, in seconds at its own pace, for a text of n characters. */
  end: (n: number) => number
}

/**
 * Wraps a paint function into a message-line effect. `paint` is only called while the text is on
 * screen and the style is running; it may change any cell on the message rows.
 */
export function textFx(o: TextFxOpts, d: TextDefaults, paint: (term: Term, f: TextFrame) => void): CellFx {
  const rows = o.rows ?? [...MSG_ROWS]
  const cols = o.cols ?? 80
  const chars = [...o.text]
  const n = chars.length
  const pace = Math.max(0.1, o.pace ?? 1)
  const end = d.end(n)
  const accent = rgb(o.color ?? d.color)
  const seed = o.seed ?? 1
  let snapped = false
  return {
    region: 'message',
    snap: () => (snapped = true),
    draw(term, t0, calm) {
      const t = t0 / pace
      if (calm || snapped || t >= end) return false
      const cells = locateText(term, o.text, rows, cols)
      if (cells.length === n) {
        const base = new Float32Array(n * 3)
        cells.forEach((i, k) => {
          if (i < 0) return
          base[k * 3] = term.color[i * 3]
          base[k * 3 + 1] = term.color[i * 3 + 1]
          base[k * 3 + 2] = term.color[i * 3 + 2]
        })
        paint(term, { t, cells, chars, n, base, accent, rows, cols, seed })
      }
      return true
    },
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────────────────

const cache = new Map<string, number>()
const gi = (ch: string) => {
  let g = cache.get(ch)
  if (g === undefined) cache.set(ch, (g = glyphIndex(ch)))
  return g
}

/** Writes a character into cell i with a color (0..1 channels, above 1 glows) and UI flags. */
export function putChar(term: Term, i: number, ch: string, r: number, g: number, b: number, flags: number = F.UI): void {
  if (i < 0) return
  term.glyph[i] = gi(ch)
  setColor(term, i, r, g, b)
  term.flags[i] = flags
}

/** Blanks cell i. */
export function blank(term: Term, i: number): void {
  if (i < 0) return
  term.glyph[i] = gi(' ')
  term.flags[i] = F.UI
}

/** Character k as written, in its written color scaled by `k2` (1 = unchanged). */
export function restore(term: Term, f: TextFrame, k: number, k2 = 1): void {
  const i = f.cells[k]
  if (i < 0) return
  putChar(term, i, f.chars[k], f.base[k * 3] * k2, f.base[k * 3 + 1] * k2, f.base[k * 3 + 2] * k2)
}

/** Character k as written, colored between its written color (m = 0) and `c` (m = 1). */
export function tintChar(term: Term, f: TextFrame, k: number, c: readonly [number, number, number], m: number, ch = f.chars[k], flags: number = F.UI): void {
  const i = f.cells[k]
  if (i < 0) return
  const mm = Math.max(0, Math.min(1, m))
  putChar(term, i, ch, f.base[k * 3] * (1 - mm) + c[0] * mm, f.base[k * 3 + 1] * (1 - mm) + c[1] * mm, f.base[k * 3 + 2] * (1 - mm) + c[2] * mm, flags)
}

/**
 * Character k (or `ch` in its place) colored between its written color (m = 0) and `c` (m = 1),
 * then scaled by `k2` (above 1 glows).
 */
export function mixChar(term: Term, f: TextFrame, k: number, c: readonly [number, number, number], m: number, k2 = 1, ch = f.chars[k]): void {
  const i = f.cells[k]
  if (i < 0) return
  const mm = clamp01(m)
  const b = k * 3
  putChar(term, i, ch, (f.base[b] * (1 - mm) + c[0] * mm) * k2, (f.base[b + 1] * (1 - mm) + c[1] * mm) * k2, (f.base[b + 2] * (1 - mm) + c[2] * mm) * k2)
}

/** The capital of a letter when the glyph set has it (Š for š, A for a), else the letter itself. */
export function upper(ch: string): string {
  const u = ch.toUpperCase()
  return u.length === 1 && CHARSET.includes(u) ? u : ch
}

/** The small letter when the glyph set has it, else the letter itself. */
export function lower(ch: string): string {
  const l = ch.toLowerCase()
  return l.length === 1 && CHARSET.includes(l) ? l : ch
}

/** Every cell of the message rows, in reading order (for styles that draw outside the text). */
export function rowCells(f: TextFrame): number[] {
  const out: number[] = []
  for (const y of f.rows) for (let x = 0; x < f.cols; x++) out.push(y * f.cols + x)
  return out
}

/** The (column, row-slot) of a cell on the message rows; row-slot is the position in f.rows. */
export function cellPos(f: TextFrame, i: number): [number, number] {
  const y = Math.floor(i / f.cols)
  return [i % f.cols, Math.max(0, f.rows.indexOf(y))]
}

/** The cell at (column, row-slot), or -1 off the message rows. */
export function cellAt(f: TextFrame, x: number, slot: number): number {
  if (x < 0 || x >= f.cols || slot < 0 || slot >= f.rows.length) return -1
  return f.rows[slot] * f.cols + x
}

/** True for a character that is not a space (spaces are never animated). */
export const isInk = (ch: string) => ch !== ' '

/** Cheap deterministic noise in 0..1. */
export function noise(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return s - Math.floor(s)
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
export const smooth = (v: number) => {
  const x = clamp01(v)
  return x * x * (3 - 2 * x)
}
