/**
 * Letter morph: when the screen changes, each letter of the new screen is given a letter of the
 * old one to fly from. A letter that is already in place stays; otherwise it takes the nearest
 * unused copy of the same character, then the nearest unused letter of any kind. New letters with
 * nothing left to come from fade in; old letters nobody took are the orphans, which dissolve.
 */

/**
 * How the letters get from the old screen to the new one. 'fly' is the original. The travel styles
 * move each letter from its matched old cell; the in-place styles change every cell where it
 * stands (the old letter goes out, the new one comes in), so nothing crosses the screen.
 */
export const MORPH_STYLES = [
  'fly', 'fall', 'rise', 'spiral', 'scatter', 'ripple', 'wipe', 'raster', 'shatter', 'implode', 'dissolve', 'flip', 'type', 'dive', 'zoom',
  'crossfade', 'aperture', 'hinge', 'press', 'incise', 'turn',
] as const
export type MorphStyle = (typeof MORPH_STYLES)[number]

export const IN_PLACE_STYLES: ReadonlySet<MorphStyle> = new Set<MorphStyle>(['fall', 'rise', 'wipe', 'raster', 'shatter', 'dissolve', 'flip', 'type', 'zoom', 'crossfade', 'aperture', 'hinge', 'press', 'incise', 'turn'])

/** Curves for each letter's progress. 'smooth' is the original. */
export const MORPH_EASES = ['smooth', 'linear', 'out', 'in', 'back', 'bounce', 'elastic', 'expo', 'steps'] as const
export type MorphEase = (typeof MORPH_EASES)[number]

/**
 * When each letter moves: a weighted sum of a per-cell hash, its column, its row, its distance
 * from the morph center and its reading order, all 0..1. A negative weight runs that term
 * backward (bottom rows first, say). Each letter then takes the rest of the morph, so every
 * letter is done by the end.
 */
export interface MorphTiming { hash: number; col: number; row: number; dist: number; read: number }

export const MORPH_TIMING: Record<MorphStyle, MorphTiming> = {
  fly: { hash: 0.35, col: 0, row: 0, dist: 0, read: 0 },
  fall: { hash: 0.15, col: 0, row: -0.35, dist: 0, read: 0 },
  rise: { hash: 0.15, col: 0, row: 0.35, dist: 0, read: 0 },
  spiral: { hash: 0.3, col: 0, row: 0, dist: 0, read: 0 },
  scatter: { hash: 0.25, col: 0, row: 0, dist: 0, read: 0 },
  ripple: { hash: 0.05, col: 0, row: 0, dist: 0.55, read: 0 },
  wipe: { hash: 0.03, col: 0.72, row: 0, dist: 0, read: 0 },
  raster: { hash: 0, col: 0.03, row: 0.72, dist: 0, read: 0 },
  shatter: { hash: 0.1, col: 0, row: 0, dist: 0.4, read: 0 },
  implode: { hash: 0.2, col: 0, row: 0, dist: 0, read: 0 },
  dissolve: { hash: 0.6, col: 0, row: 0, dist: 0, read: 0 },
  flip: { hash: 0.2, col: 0.3, row: 0, dist: 0, read: 0 },
  type: { hash: 0, col: 0, row: 0, dist: 0, read: 0.85 },
  dive: { hash: 0.3, col: 0, row: 0, dist: 0, read: 0 },
  zoom: { hash: 0.3, col: 0, row: 0, dist: 0.2, read: 0 },
  crossfade: { hash: 0, col: 0, row: 0, dist: 0, read: 0 },
  aperture: { hash: 0, col: 0, row: 0, dist: 0, read: 0 },
  hinge: { hash: 0, col: 0, row: 0, dist: 0, read: 0 },
  press: { hash: 0.2, col: 0, row: 0, dist: 0.25, read: 0 },
  incise: { hash: 0.45, col: 0, row: 0, dist: 0, read: 0.15 },
  turn: { hash: 0, col: 0, row: 0, dist: 0, read: 0 },
}

/** Total weight of a timing: the share of the morph spent waiting at most. */
export function timingSpan(t: MorphTiming): number {
  return Math.abs(t.hash) + Math.abs(t.col) + Math.abs(t.row) + Math.abs(t.dist) + Math.abs(t.read)
}

/**
 * The cells a morph changes, x1 and y1 exclusive. A box over the map (the pack, a shop, the
 * upgrade frame) morphs only inside its own edges; everything outside is drawn as it is.
 */
export interface MorphRect { x0: number; y0: number; x1: number; y1: number }

/** Every cell of a cols × rows grid. */
export const wholeGrid = (cols: number, rows: number): MorphRect => ({ x0: 0, y0: 0, x1: cols, y1: rows })

export const inRect = (r: MorphRect, x: number, y: number): boolean => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1

/** The smallest rectangle holding both. */
export const unionRect = (a: MorphRect, b: MorphRect): MorphRect => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) })

/** The middle cell of a rectangle. */
export const rectCenter = (r: MorphRect): [number, number] => [(r.x0 + r.x1 - 1) / 2, (r.y0 + r.y1 - 1) / 2]

/** The same per-cell hash as the glyph shader's `hash(aCell * 1.7 + 3.1)`, near enough for timing. */
export function cellHash(x: number, y: number): number {
  const s = Math.sin((x * 1.7 + 3.1) * 127.1 + (y * 1.7 + 3.1) * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** Farthest visual distance from `center` to a corner of the grid or of `rect` (rows count double). */
export function maxDistance(cx: number, cy: number, cols: number, rows: number, rect: MorphRect = wholeGrid(cols, rows)): number {
  let m = 1
  for (const [x, y] of [[rect.x0, rect.y0], [rect.x1 - 1, rect.y0], [rect.x0, rect.y1 - 1], [rect.x1 - 1, rect.y1 - 1]]) m = Math.max(m, Math.hypot(x - cx, (y - cy) * 2))
  return m
}

/**
 * When the letter at (x, y) starts and how long it takes, as shares of the whole morph. Columns,
 * rows and reading order count across `rect`, so a box's morph spans the box. Mirrors the glyph
 * shader, so CPU-side particles can keep time with the letters.
 */
export function morphWindow(style: MorphStyle, x: number, y: number, center: [number, number], cols: number, rows: number, rect: MorphRect = wholeGrid(cols, rows)): { delay: number; dur: number } {
  const t = MORPH_TIMING[style]
  const pick = (w: number, v: number) => (w >= 0 ? w * v : -w * (1 - v))
  const w = rect.x1 - rect.x0, h = rect.y1 - rect.y0
  const dist = Math.min(1, Math.hypot(x - center[0], (y - center[1]) * 2) / maxDistance(center[0], center[1], cols, rows, rect))
  const delay =
    pick(t.hash, cellHash(x, y)) + pick(t.col, (x - rect.x0) / Math.max(1, w - 1)) + pick(t.row, (y - rect.y0) / Math.max(1, h - 1)) +
    pick(t.dist, dist) + pick(t.read, ((y - rect.y0) * w + x - rect.x0) / Math.max(1, w * h - 1))
  return { delay, dur: 1 - timingSpan(t) }
}

/** Which cells a morph may change: 1 inside any of `rects`, 0 elsewhere. */
export function maskOf(rects: readonly MorphRect[], cols: number, rows: number): Uint8Array {
  const mask = new Uint8Array(cols * rows)
  for (const r of rects) for (let y = Math.max(0, r.y0); y < Math.min(rows, r.y1); y++) for (let x = Math.max(0, r.x0); x < Math.min(cols, r.x1); x++) mask[y * cols + x] = 1
  return mask
}

/** A copy of `glyph` with every cell outside `mask` blank, so matching stays inside it. */
export function onlyMasked(glyph: ArrayLike<number>, mask: ArrayLike<number>): Float32Array {
  const out = new Float32Array(glyph.length)
  for (let i = 0; i < glyph.length; i++) if (mask[i]) out[i] = glyph[i]
  return out
}

/**
 * The in-place styles' matching: every cell starts from its own old letter. Cells that were blank
 * have nowhere to come from, and nothing is orphaned (the shader draws each old letter going out
 * in its own cell).
 */
export function matchInPlace(oldGlyph: ArrayLike<number>, cols: number): MorphMatch {
  const n = oldGlyph.length
  const from = new Float32Array(n * 2).fill(-1)
  for (let i = 0; i < n; i++) {
    if (oldGlyph[i] === 0) continue
    from[i * 2] = i % cols
    from[i * 2 + 1] = Math.floor(i / cols)
  }
  return { from, orphans: [] }
}

export interface MorphMatch {
  /** Source cell (x, y) for each cell, or (-1, -1) when it fades in. */
  from: Float32Array
  /** Old cells whose letter goes nowhere. */
  orphans: number[]
}

/** Visual distance between two cells: a cell is about twice as tall as it is wide. */
function dist2(a: number, b: number, cols: number): number {
  const dx = (a % cols) - (b % cols)
  const dy = (Math.floor(a / cols) - Math.floor(b / cols)) * 2
  return dx * dx + dy * dy
}

/** `oldGlyph` / `newGlyph` hold one glyph index per cell; 0 is a blank. */
export function matchCells(oldGlyph: ArrayLike<number>, newGlyph: ArrayLike<number>, cols: number): MorphMatch {
  const n = newGlyph.length
  const from = new Float32Array(n * 2).fill(-1)
  const used = new Uint8Array(n)
  const done = new Uint8Array(n)
  const set = (t: number, s: number) => {
    from[t * 2] = s % cols
    from[t * 2 + 1] = Math.floor(s / cols)
    used[s] = 1
    done[t] = 1
  }
  // Letters that did not change stay put.
  for (let i = 0; i < n; i++) if (newGlyph[i] !== 0 && oldGlyph[i] === newGlyph[i]) set(i, i)
  const byGlyph = new Map<number, number[]>()
  const pool: number[] = []
  for (let i = 0; i < n; i++) {
    if (oldGlyph[i] === 0 || used[i]) continue
    pool.push(i)
    const list = byGlyph.get(oldGlyph[i])
    if (list) list.push(i)
    else byGlyph.set(oldGlyph[i], [i])
  }
  const nearest = (t: number, list: number[] | undefined): number => {
    if (!list) return -1
    let best = -1
    let bestD = Infinity
    for (let k = list.length - 1; k >= 0; k--) {
      const s = list[k]
      if (used[s]) {
        // Drop spent entries as we go, so later searches get shorter.
        list[k] = list[list.length - 1]
        list.pop()
        continue
      }
      const d = dist2(t, s, cols)
      if (d < bestD) {
        bestD = d
        best = s
      }
    }
    return best
  }
  // A fixed shuffle, so no corner of the screen always wins the nearest letters.
  const targets: number[] = []
  for (let i = 0; i < n; i++) if (newGlyph[i] !== 0 && !done[i]) targets.push(i)
  let seed = 2166136261
  for (let i = targets.length - 1; i > 0; i--) {
    seed = Math.imul(seed ^ i, 16777619) >>> 0
    const j = seed % (i + 1)
    ;[targets[i], targets[j]] = [targets[j], targets[i]]
  }
  const rest: number[] = []
  for (const t of targets) {
    const s = nearest(t, byGlyph.get(newGlyph[t]))
    if (s >= 0) set(t, s)
    else rest.push(t)
  }
  for (const t of rest) {
    const s = nearest(t, pool)
    if (s >= 0) set(t, s)
  }
  const orphans: number[] = []
  for (let i = 0; i < n; i++) if (oldGlyph[i] !== 0 && !used[i]) orphans.push(i)
  return { from, orphans }
}
