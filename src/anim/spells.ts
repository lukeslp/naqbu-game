/**
 * Spell effects on the map, made of its own letters. They only change floor and wall cells in
 * place (see `mutable`): a monster, item, door, the stairs or the player is never hidden or
 * moved, so a spell can't make you misread the board. For the same reason spells draw with marks,
 * stars, shades and lines, never letters, digits or an item's glyph (tests/lab-textspells.test.ts
 * checks this), and they never flash a large area.
 *
 * The kit below (`SpellOpts`, `spellFx` and the cell helpers) is shared by the spell files
 * (spells-*.ts). A spell is a paint function over the frame: the wrapper handles calm mode, snap
 * and the length, so each spell only says what the letters look like at a point in time.
 */
import { COLS, ROWS, glyphIndex, type Term } from '../core/term'
import { type CellFx, ease, hash1, mutable, rgb, setColor } from './layer'

export { COLS, ROWS }

/** Rows are about twice as tall as columns are wide, so distances count a row as two cells. */
export const ROW_ASPECT = 2

export interface SpellOpts {
  /** Where the spell lands, in terminal cells. */
  cx: number
  cy: number
  /** Where it comes from (the caster). Line spells run from here to (cx, cy); defaults to (cx, cy). */
  fromX?: number
  fromY?: number
  /** Tint; each spell has its own default. */
  color?: number
  /** Reach in cells across (a row counts as two). Each spell has its own default. */
  radius?: number
  /** Length in seconds. Each spell has its own default. */
  seconds?: number
  /** Multiplies the reach, whether it came from `radius` or the spell's default (the lab's slider). */
  reach?: number
  /** Multiplies the length, whether it came from `seconds` or the spell's default. */
  pace?: number
  /** Turn it up: brighter and denser. The default is the quiet version. */
  strong?: boolean
  /** Varies the random details (cracks, sparks) from one cast to the next. */
  seed?: number
}

/** What a spell's paint function knows about the current frame. */
export interface SpellFrame {
  /** Seconds since the spell started. */
  t: number
  /** Progress, 0 at the start to 1 at the end. */
  p: number
  /** Length in seconds. */
  dur: number
  /** Reach in cells. */
  R: number
  cx: number
  cy: number
  fromX: number
  fromY: number
  /** The tint as 0..1 channels. */
  tint: [number, number, number]
  /** Peak brightness multiplier: about 1 when quiet, higher when strong. */
  gain: number
  strong: boolean
  seed: number
  /** True when drawing the static calm version (only for spells that have one). */
  calm: boolean
}

/** A spell as the lab lists it. */
export interface SpellInfo {
  /** Button label: plain words, with the Sumerian or Akkadian name where it adds flavor. */
  label: string
  /** Status line shown when it plays: one or two plain sentences. */
  note: string
  make: (o: SpellOpts) => CellFx
  /** Runs from the caster (fromX, fromY) to the target (cx, cy), like a bolt. */
  line?: boolean
  /** Where it lands when the lab's target is "You": the caster (default), the nearest monster or a random spot. */
  aim?: 'hero' | 'monster' | 'spot'
}

export interface SpellDefaults {
  color: number
  radius: number
  seconds: number
}

/**
 * Wraps a paint function into a map effect. Calm mode draws nothing unless `still` is given, in
 * which case `still` draws a static version (it must not depend on time) until the length runs out.
 * Snapping ends the spell; the map is simply drawn as it is.
 */
export function spellFx(
  o: SpellOpts,
  d: SpellDefaults,
  paint: (term: Term, f: SpellFrame) => void,
  still?: (term: Term, f: SpellFrame) => void,
): CellFx {
  const dur = Math.max(0.1, (o.seconds ?? d.seconds) * (o.pace ?? 1))
  const strong = !!o.strong
  const base: SpellFrame = {
    t: 0,
    p: 0,
    dur,
    R: Math.max(1, (o.radius ?? d.radius) * (o.reach ?? 1)),
    cx: o.cx,
    cy: o.cy,
    fromX: o.fromX ?? o.cx,
    fromY: o.fromY ?? o.cy,
    tint: rgb(o.color ?? d.color),
    gain: strong ? 1.45 : 1,
    strong,
    seed: o.seed ?? 1,
    calm: false,
  }
  let snapped = false
  return {
    region: 'map',
    snap: () => (snapped = true),
    draw(term, t, calm) {
      if (snapped || t >= dur) return false
      if (calm) {
        if (!still) return false
        still(term, { ...base, t: 0, p: 0, calm: true })
        return true
      }
      paint(term, { ...base, t, p: t / dur })
      return true
    },
  }
}

// ── Cell helpers ───────────────────────────────────────────────────────────────────────

const glyphCache = new Map<string, number>()
/** Glyph index of a character, cached. Characters outside CHARSET draw as '?', so stay inside it. */
export const G = (ch: string): number => {
  let g = glyphCache.get(ch)
  if (g === undefined) glyphCache.set(ch, (g = glyphIndex(ch)))
  return g
}

export const cellX = (i: number) => i % COLS
export const cellY = (i: number) => Math.floor(i / COLS)

/** Distance from (cx, cy) to cell i, counting a row as ROW_ASPECT cells. */
export function dist(i: number, cx: number, cy: number): number {
  return Math.hypot(cellX(i) - cx, (cellY(i) - cy) * ROW_ASPECT)
}

/** Angle of cell i around (cx, cy), in radians, with rows stretched like `dist`. */
export function angle(i: number, cx: number, cy: number): number {
  return Math.atan2((cellY(i) - cy) * ROW_ASPECT, cellX(i) - cx)
}

/** A wall letter (the map draws walls on depth layer 1 and floor on 0). */
export const isWall = (term: Term, i: number) => term.layer[i] === 1
export const isFloor = (term: Term, i: number) => term.layer[i] === 0

/**
 * Calls `fn` for every mutable cell within `R` of (cx, cy) (row-aspect distance). `fn` gets the
 * cell index and its distance. Cells outside the terminal are skipped.
 */
export function eachNear(term: Term, cx: number, cy: number, R: number, fn: (i: number, d: number) => void): void {
  const y0 = Math.max(0, Math.floor(cy - R / ROW_ASPECT) - 1)
  const y1 = Math.min(ROWS - 1, Math.ceil(cy + R / ROW_ASPECT) + 1)
  const x0 = Math.max(0, Math.floor(cx - R) - 1)
  const x1 = Math.min(COLS - 1, Math.ceil(cx + R) + 1)
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * COLS + x
      if (!mutable(term, i)) continue
      const d = Math.hypot(x - cx, (y - cy) * ROW_ASPECT)
      if (d <= R) fn(i, d)
    }
  }
}

/** Calls `fn` for every mutable cell on the screen. */
export function eachMutable(term: Term, fn: (i: number) => void): void {
  for (let i = 0; i < term.glyph.length; i++) if (mutable(term, i)) fn(i)
}

/** Moves cell i's color toward `tint * gain` by k (0 keeps it, 1 replaces it). */
export function blend(term: Term, i: number, tint: readonly [number, number, number], k: number, gain = 1): void {
  if (k <= 0) return
  const j = i * 3
  const kk = Math.min(1, k)
  setColor(term, i, term.color[j] * (1 - kk) + tint[0] * gain * kk, term.color[j + 1] * (1 - kk) + tint[1] * gain * kk, term.color[j + 2] * (1 - kk) + tint[2] * gain * kk)
}

/** Multiplies cell i's color by k (below 1 dims it, above 1 brightens it). */
export function shade(term: Term, i: number, k: number): void {
  const j = i * 3
  setColor(term, i, term.color[j] * k, term.color[j + 1] * k, term.color[j + 2] * k)
}

/** Writes a character and color into cell i. Only call this on a mutable cell. */
export function paintCell(term: Term, i: number, ch: string, r: number, g: number, b: number): void {
  term.glyph[i] = G(ch)
  setColor(term, i, r, g, b)
}

/** The cells on a straight line from (x0, y0) to (x1, y1), both ends included (Bresenham). */
export function lineCells(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const out: [number, number][] = []
  let x = Math.round(x0)
  let y = Math.round(y0)
  const tx = Math.round(x1)
  const ty = Math.round(y1)
  const dx = Math.abs(tx - x)
  const dy = -Math.abs(ty - y)
  const sx = x < tx ? 1 : -1
  const sy = y < ty ? 1 : -1
  let err = dx + dy
  for (let n = 0; n < 400; n++) {
    out.push([x, y])
    if (x === tx && y === ty) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
  }
  return out
}

/** Index of (x, y), or -1 off screen. */
export const at = (x: number, y: number) => (x < 0 || y < 0 || x >= COLS || y >= ROWS ? -1 : y * COLS + x)

/** A small seeded random generator (mulberry32), so a spell's details repeat for the same seed. */
export function rng(seed: number): () => number {
  let a = (Math.floor(seed * 9973) ^ 0x9e3779b9) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Rises over the first `a` of p, holds, falls over the last `b`: a soft envelope for the whole spell. */
export function envelope(p: number, a = 0.15, b = 0.3): number {
  if (p < a) return ease(p / a)
  if (p > 1 - b) return ease((1 - p) / b)
  return 1
}

/** Deterministic noise in 0..1 from two numbers (a cell and a time step, say). */
export const h2 = (a: number, b: number) => hash1(a * 127.1 + b * 311.7)

/** Smooth 2D value noise in 0..1, for clouds and water that drift instead of flicker. */
export function vnoise(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const v = (a: number, b: number) => hash1(a * 57.3 + b * 131.9 + seed * 17.7)
  const u = fx * fx * (3 - 2 * fx)
  const w = fy * fy * (3 - 2 * fy)
  const top = v(xi, yi) * (1 - u) + v(xi + 1, yi) * u
  const bottom = v(xi, yi + 1) * (1 - u) + v(xi + 1, yi + 1) * u
  return top * (1 - w) + bottom * w
}

/**
 * A line letter that points along a direction on screen (dx across, dy down, in row-aspect units):
 * a box-drawing line for flat or upright (they join up, and no item uses them), a slash or
 * backslash for the diagonals.
 */
export function dirGlyph(dx: number, dy: number): string {
  const a = Math.atan2(dy, dx)
  const k = ((Math.round(a / (Math.PI / 4)) % 4) + 4) % 4
  return ['─', '\\', '│', '/'][k]
}

/** Brightness of a color as the eye sees it (Rec. 709 weights), for tests and flash checks. */
export const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b

// ── The first two spells ───────────────────────────────────────────────────────────────

/** A ring that sweeps out from (cx, cy), shading the floor and walls it crosses (the Banishing). */
export function ringFx(opts: SpellOpts): CellFx {
  const shades = ['▓', '▒', '░'].map(G)
  return spellFx(opts, { color: 0xffe9a0, radius: 16, seconds: 0.9 }, (term, f) => {
    const r = ease(f.p) * f.R
    const fade = 1 - Math.max(0, (f.p - 0.7) / 0.3)
    eachNear(term, f.cx, f.cy, f.R + 2, (i, d) => {
      const band = Math.abs(d - r)
      if (band > 1.6) return
      const k = (1 - band / 1.6) * fade
      term.glyph[i] = shades[Math.min(2, Math.floor(band / 0.55))]
      blend(term, i, f.tint, k, 1.3 * f.gain)
    })
  })
}

/**
 * The letters around (cx, cy) swirl and then unwind back into place (Namburbi, the undoing).
 * A cell only ever shows another floor or wall letter.
 */
export function swirlFx(opts: SpellOpts): CellFx {
  return spellFx(opts, { color: 0xb080ff, radius: 9, seconds: 1.2 }, (term, f) => {
    const glyph = term.glyph.slice()
    const color = term.color.slice()
    // Winds up fast, then unwinds slowly back to where everything started.
    const twist = Math.sin(Math.PI * Math.min(1, f.p * 1.15)) * 2.6 * (f.strong ? 1.5 : 1)
    eachNear(term, f.cx, f.cy, f.R, (i, d) => {
      if (d < 0.5) return
      const dx = cellX(i) - f.cx
      const dy = (cellY(i) - f.cy) * ROW_ASPECT
      const a = twist * (1 - d / f.R)
      const sx = Math.round(f.cx + dx * Math.cos(a) - dy * Math.sin(a))
      const sy = Math.round(f.cy + (dx * Math.sin(a) + dy * Math.cos(a)) / ROW_ASPECT)
      const s = at(sx, sy)
      if (s < 0 || !mutable(term, s)) return
      term.glyph[i] = glyph[s]
      const k = (1 - d / f.R) * Math.sin(Math.PI * f.p) * 0.9
      setColor(term, i, color[s * 3] * (1 - k) + f.tint[0] * k, color[s * 3 + 1] * (1 - k) + f.tint[1] * k, color[s * 3 + 2] * (1 - k) + f.tint[2] * k)
    })
  })
}
