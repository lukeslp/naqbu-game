/**
 * Procedural frame animations: small generators that draw each frame on the fly into a box of
 * cells, so they cost no frame files and fit any box size. A generator paints characters with a
 * brightness (0..1) and a palette slot; the player turns those into the tint the lab picked.
 *
 * Rules every generator follows (the house rules for character effects):
 * - It paints only inside its w x h box, and only characters in CHARSET (others are dropped).
 * - Frame n is a pure function of n: simulations replay from the start with `stepper`, so calm
 *   mode can show one still frame and tests can check every frame.
 * - Nothing large and bright flashes. A generator that fills big areas with bright blocks sets
 *   `bright` and plays at 8 frames a second or slower; no generator pulses the whole box.
 */
import { CHARSET, F, type Term } from '../core/term'
import type { CellFx, Region } from './layer'

const GLYPHS = new Set(CHARSET)

/** A box of cells a generator paints into: a character, a brightness and a palette slot each. */
export class Cells {
  readonly ch: string[]
  readonly k: Float32Array
  readonly c: Uint8Array

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.ch = new Array<string>(w * h).fill(' ')
    this.k = new Float32Array(w * h)
    this.c = new Uint8Array(w * h)
  }

  clear(): void {
    this.ch.fill(' ')
    this.k.fill(0)
    this.c.fill(0)
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h
  }

  /**
   * Sets one cell (coordinates are rounded). Outside the box does nothing; a space or a character
   * that is not in CHARSET clears the cell. `k` is brightness 0..1, `c` the palette slot.
   */
  put(x: number, y: number, ch: string, k = 1, c = 0): void {
    x = Math.round(x)
    y = Math.round(y)
    if (!this.inside(x, y)) return
    const i = y * this.w + x
    if (ch === ' ' || !GLYPHS.has(ch)) {
      this.ch[i] = ' '
      this.k[i] = 0
      this.c[i] = 0
      return
    }
    this.ch[i] = ch
    this.k[i] = k < 0 ? 0 : k > 1 ? 1 : k
    this.c[i] = c
  }

  get(x: number, y: number): string {
    x = Math.round(x)
    y = Math.round(y)
    return this.inside(x, y) ? this.ch[y * this.w + x] : ' '
  }

  /** Brightness at a cell, 0 when empty or outside. */
  level(x: number, y: number): number {
    x = Math.round(x)
    y = Math.round(y)
    return this.inside(x, y) ? this.k[y * this.w + x] : 0
  }

  text(x: number, y: number, s: string, k = 1, c = 0): void {
    for (const ch of s) this.put(x++, y, ch, k, c)
  }

  /** Text centered on row y. */
  center(y: number, s: string, k = 1, c = 0): void {
    this.text(Math.floor((this.w - [...s].length) / 2), y, s, k, c)
  }

  fill(x: number, y: number, w: number, h: number, ch: string, k = 1, c = 0): void {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.put(xx, yy, ch, k, c)
  }

  /** A straight line of one character, both ends included. */
  line(x0: number, y0: number, x1: number, y1: number, ch: string, k = 1, c = 0): void {
    x0 = Math.round(x0)
    y0 = Math.round(y0)
    x1 = Math.round(x1)
    y1 = Math.round(y1)
    const dx = Math.abs(x1 - x0)
    const dy = -Math.abs(y1 - y0)
    const sx = x0 < x1 ? 1 : -1
    const sy = y0 < y1 ? 1 : -1
    let err = dx + dy
    for (let guard = 0; guard < 4096; guard++) {
      this.put(x0, y0, ch, k, c)
      if (x0 === x1 && y0 === y1) return
      const e2 = 2 * err
      if (e2 >= dy) {
        err += dy
        x0 += sx
      }
      if (e2 <= dx) {
        err += dx
        y0 += sy
      }
    }
  }

  /** A box-drawing outline (┌─┐│└┘) w x h at (x, y). */
  border(x: number, y: number, w: number, h: number, k = 1, c = 0): void {
    if (w < 2 || h < 2) return
    for (let xx = x + 1; xx < x + w - 1; xx++) {
      this.put(xx, y, '─', k, c)
      this.put(xx, y + h - 1, '─', k, c)
    }
    for (let yy = y + 1; yy < y + h - 1; yy++) {
      this.put(x, yy, '│', k, c)
      this.put(x + w - 1, yy, '│', k, c)
    }
    this.put(x, y, '┌', k, c)
    this.put(x + w - 1, y, '┐', k, c)
    this.put(x, y + h - 1, '└', k, c)
    this.put(x + w - 1, y + h - 1, '┘', k, c)
  }

  /** The rows as strings (tests and debugging). */
  rows(): string[] {
    const out: string[] = []
    for (let y = 0; y < this.h; y++) out.push(this.ch.slice(y * this.w, (y + 1) * this.w).join(''))
    return out
  }
}

/** Paints frame n (0-based) into a cleared box. Frames may be asked for in any order. */
export type Painter = (cells: Cells, n: number) => void

export interface FrameGen {
  /** Unique id (lowercase, dashes). */
  id: string
  /** The lab button: plain words first, flavor in parentheses, e.g. "Šamaš sun (rays)". */
  label: string
  /** The box title. */
  title: string
  /** One status line said when it starts. */
  note: string
  /** The lab panel group it belongs to. */
  group: string
  /** Its own colors: slot 0 is the main color, the rest are accents for slots 1, 2, 3. */
  colors: number[]
  /** Paints large bright block areas: the frame rate is capped at FPS_BRIGHT (flash safety). */
  bright?: boolean
  /** Frames in one loop. */
  period: number
  /**
   * The frame calm mode shows, which is also held once the loops run out: 'first', 'last' (for
   * things that build up and should rest finished) or a frame number. Default 'first'.
   */
  still?: 'first' | 'last' | number
  /** Returns the painter for a w x h box. `aspect` is a cell's width / height (about 0.5). */
  make(w: number, h: number, aspect: number): Painter
}

/** The fastest any frame animation plays, and the cap for bright block animations. */
export const FPS_MAX = 12
export const FPS_BRIGHT = 8

export function capFps(fps: number, bright = false): number {
  return Math.max(1, Math.min(Math.round(fps), bright ? FPS_BRIGHT : FPS_MAX))
}

/** The smallest box every generator must draw well in. */
export const MIN_BOX: [number, number] = [24, 9]

export function stillFrame(gen: Pick<FrameGen, 'still' | 'period'>): number {
  const s = gen.still ?? 'first'
  if (s === 'first') return 0
  if (s === 'last') return gen.period - 1
  return Math.max(0, Math.min(gen.period - 1, Math.floor(s)))
}

/**
 * For simulations that only step forward: `step(state, n)` turns frame n-1 into frame n (it may
 * mutate the state or return a new one). Asking for an earlier frame replays from `init`.
 */
export function stepper<S>(init: () => S, step: (s: S, n: number) => S | void): (n: number) => S {
  let s = init()
  let at = 0
  return n => {
    n = Math.max(0, Math.floor(n))
    if (n < at) {
      s = init()
      at = 0
    }
    while (at < n) {
      at++
      const next = step(s, at)
      if (next !== undefined) s = next
    }
    return s
  }
}

/** A small seeded random number generator (mulberry32): the same seed gives the same run. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Deterministic noise in [0, 1) for a cell and a frame. */
export function noise3(x: number, y: number, n = 0): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(n | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * The line character for a direction on screen: dx to the right, dy down, both in the same units
 * (divide a row offset by `aspect` first). Returns one of ─ \ │ /.
 */
export function slopeChar(dx: number, dy: number): string {
  let a = (Math.atan2(dy, dx) * 180) / Math.PI
  if (a < 0) a += 180
  if (a >= 180) a -= 180
  return a < 22.5 || a >= 157.5 ? '─' : a < 67.5 ? '\\' : a < 112.5 ? '│' : '/'
}

/**
 * Polar helpers for a w x h box: the center, the largest radius that fits (in cell widths), and
 * a cell's offset from the center in cell widths, so circles come out round.
 */
export function polar(w: number, h: number, aspect: number) {
  const cx = (w - 1) / 2
  const cy = (h - 1) / 2
  return {
    cx,
    cy,
    R: Math.min(cx, cy / aspect),
    /** [dx, dy, distance, angle] of cell (x, y) from the center. */
    at(x: number, y: number): [number, number, number, number] {
      const dx = x - cx
      const dy = (y - cy) / aspect
      return [dx, dy, Math.hypot(dx, dy), Math.atan2(dy, dx)]
    },
    /** The cell at distance r and angle a from the center. */
    cell(r: number, a: number): [number, number] {
      return [Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * aspect)]
    },
  }
}

/** Picks the character for a brightness 0..1 from a ramp, dark to bright. */
export function shade(ramp: string, k: number): string {
  const chars = [...ramp]
  return chars[Math.max(0, Math.min(chars.length - 1, Math.floor(k * chars.length)))]
}

/** Palette for a generator: its own colors, or one tint with lighter and dimmer accents. */
export function paletteFor(gen: Pick<FrameGen, 'colors'>, tint?: number): number[] {
  if (tint === undefined) return gen.colors
  const mix = (c: number, to: number, f: number) => {
    const ch = (s: number) => Math.round(((c >> s) & 255) * (1 - f) + ((to >> s) & 255) * f)
    return ((ch(16) << 16) | (ch(8) << 8) | ch(0)) >>> 0
  }
  const slots = [tint, mix(tint, 0xffffff, 0.35), mix(tint, 0x000000, 0.4), mix(tint, 0xffffff, 0.6)]
  return gen.colors.map((_, i) => slots[Math.min(i, slots.length - 1)])
}

/** Bakes frames to strings (tests, and anything that wants a FrameSet). */
export function bake(gen: FrameGen, w: number, h: number, frames = gen.period, aspect = 0.5): string[][] {
  const paint = gen.make(w, h, aspect)
  const cells = new Cells(w, h)
  const out: string[][] = []
  for (let n = 0; n < frames; n++) {
    cells.clear()
    paint(cells, n)
    out.push(cells.rows())
  }
  return out
}

/**
 * Plays a generator in a titled box at (x, y): the box is w + 4 by h + 2 cells. It plays `loops`
 * times (0 or undefined: until replaced), then holds its still frame; calm shows only the still.
 * The box stays until another box replaces it or the lab closes it.
 */
export function playGen(opts: {
  gen: FrameGen
  x: number
  y: number
  w: number
  h: number
  fps: number
  /** One tint for everything; leave out for the generator's own colors. */
  tint?: number
  loops?: number
  title?: string
  region?: Region
  aspect?: number
}): CellFx {
  const { gen, w, h } = opts
  const paint = gen.make(w, h, opts.aspect ?? 0.5)
  const cells = new Cells(w, h)
  const fps = capFps(opts.fps, gen.bright)
  const pal = paletteFor(gen, opts.tint).map(c => [(c >> 16) & 255, (c >> 8) & 255, c & 255])
  const edge = opts.tint ?? gen.colors[0]
  const border = ((Math.round(((edge >> 16) & 255) * 0.55) << 16) | (Math.round(((edge >> 8) & 255) * 0.55) << 8) | Math.round((edge & 255) * 0.55)) >>> 0
  const still = stillFrame(gen)
  let shown = -1
  let snapped = false
  return {
    region: opts.region ?? 'box',
    snap: () => (snapped = true),
    draw(term: Term, t: number, calm: boolean) {
      const n = Math.floor(Math.max(0, t) * fps)
      const done = snapped || (!!opts.loops && n >= gen.period * opts.loops)
      const f = calm || done ? still : n % gen.period
      if (f !== shown) {
        cells.clear()
        paint(cells, f)
        shown = f
      }
      term.box(opts.x, opts.y, w + 4, h + 2, border, opts.title ?? gen.title)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x
          const ch = cells.ch[i]
          if (ch === ' ') {
            term.put(opts.x + 2 + x, opts.y + 1 + y, ' ', 0, 0, F.UI)
            continue
          }
          const [r, g, b] = pal[cells.c[i]] ?? pal[0]
          const k = cells.k[i]
          term.put(opts.x + 2 + x, opts.y + 1 + y, ch, ((Math.round(r * k) << 16) | (Math.round(g * k) << 8) | Math.round(b * k)) >>> 0, 0, F.UI)
        }
      }
      return true
    },
  }
}
