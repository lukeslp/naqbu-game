/**
 * Text styles from the clay tablet: a line carved wedge by wedge, a tablet that cracks and mends,
 * a stamp seal and a rolled cylinder seal. Each ends on the line exactly as the game wrote it.
 */
import { glyphIndex } from '../core/term'
import type { CellFx } from './layer'
import { type TextFxOpts, type TextStyleInfo, blank, clamp01, isInk, mixChar, noise, putChar, restore, smooth, textFx } from './textfx-kit'

const SPACE = glyphIndex(' ')
type RGB = readonly [number, number, number]
const scale = (c: RGB, k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k]

// ── Carved in clay ─────────────────────────────────────────────────────────────────────

/** Cuneiform wedges: the upright wedge, two slanted ones and the corner wedge. */
const WEDGES = ['▼', '◤', '◥', '◀']

/** A stylus presses a wedge for each letter, left to right; each wedge becomes its letter, dark at first like fresh clay. */
export function carveFx(o: TextFxOpts): CellFx {
  const step = 0.042
  return textFx(o, { color: 0xd8a070, end: n => 0.1 + n * step + 0.6 }, (term, f) => {
    const clay = scale(f.accent, 0.5)
    for (let k = 0; k < f.n; k++) {
      const i = f.cells[k]
      if (i < 0 || !isInk(f.chars[k])) continue
      const u = f.t - (0.1 + k * step)
      if (u < 0) blank(term, i)
      else if (u < 0.09) {
        const [r, g, b] = scale(f.accent, 1.1)
        putChar(term, i, WEDGES[Math.floor(noise(k * 1.9 + f.seed) * WEDGES.length)], r, g, b)
      } else mixChar(term, f, k, clay, 1 - smooth((u - 0.09) / 0.45))
    }
  })
}

// ── Cracking tablet ────────────────────────────────────────────────────────────────────

/**
 * The tablet breaks: cracks open one after another, the slabs between them sink (dim) by turns and
 * a chip falls out beside each crack; then the clay mends from left to right.
 */
export function crackFx(o: TextFxOpts): CellFx {
  return textFx(o, { color: 0xc89a6a, end: () => 2.3 }, (term, f) => {
    // Where the cracks run, left to right, and when each one opens.
    const seeds = (f.n > 24 ? [0.22, 0.52, 0.8] : [0.3, 0.7])
      .map((v, j) => Math.max(1, Math.min(f.n - 2, Math.floor((v + (noise(f.seed + j * 3.3) - 0.5) * 0.1) * f.n))))
    const opens = seeds.map((_, j) => 0.15 + j * 0.18)
    const chip = scale(f.accent, 0.45)
    for (let k = 0; k < f.n; k++) {
      const i = f.cells[k]
      if (i < 0 || !isInk(f.chars[k])) continue
      const mend = 1.45 + (k / f.n) * 0.45
      if (f.t >= mend) {
        // Freshly mended: wet clay that dries back to the written color.
        mixChar(term, f, k, f.accent, 0.7 * (1 - smooth((f.t - mend) / 0.3)))
        continue
      }
      const c = seeds.indexOf(k)
      if (c >= 0 && f.t >= opens[c]) {
        const [r, g, b] = scale(f.accent, f.t < opens[c] + 0.12 ? 1.2 : 0.9)
        putChar(term, i, c % 2 ? '\\' : '/', r, g, b)
        continue
      }
      const chipped = seeds.findIndex(s => s + 1 === k)
      if (chipped >= 0 && f.t >= opens[chipped] + 0.25) {
        // The chip beside the crack: crumbles, then falls out.
        if (f.t < opens[chipped] + 0.55) putChar(term, i, '·', chip[0], chip[1], chip[2])
        else blank(term, i)
        continue
      }
      // The slab this letter sits on sinks if the crack on its left has opened and it is an odd slab.
      const slab = seeds.filter(s => s < k).length
      if (slab % 2 === 1 && f.t >= opens[slab - 1]) restore(term, f, k, 0.5)
    }
  })
}

// ── Stamped seal ───────────────────────────────────────────────────────────────────────

/** A seal comes down on the words and lifts away, leaving them in red ink that dries to the written color. */
export function sealFx(o: TextFxOpts): CellFx {
  return textFx(o, { color: 0xd8483a, end: () => 1.8 }, (term, f) => {
    const t = f.t
    for (let k = 0; k < f.n; k++) {
      const i = f.cells[k]
      if (i < 0) continue
      if (t < 0.1) {
        // Its shadow, then the press: a dark red bar, once.
        const [r, g, b] = scale(f.accent, 0.3)
        putChar(term, i, '▒', r, g, b)
      } else if (t < 0.24) {
        const [r, g, b] = scale(f.accent, 0.45)
        putChar(term, i, '█', r, g, b)
      } else if (isInk(f.chars[k])) mixChar(term, f, k, f.accent, 1 - smooth((t - 0.45) / 1.0))
    }
    // A seal mark either side of the words while the ink is wet, in blank cells only.
    if (t >= 0.24 && t < 1.5) {
      const a = 1 - smooth((t - 1.1) / 0.4)
      const first = f.cells.find(i => i >= 0)
      const last = [...f.cells].reverse().find(i => i >= 0)
      if (first === undefined || last === undefined) return
      for (const [c, ref] of [[first - 1, first], [last + 1, last]]) {
        if (c < 0 || Math.floor(c / f.cols) !== Math.floor(ref / f.cols) || term.glyph[c] !== SPACE) continue
        const [r, g, b] = scale(f.accent, a)
        putChar(term, c, '✶', r, g, b)
      }
    }
  })
}

// ── Rolled seal ────────────────────────────────────────────────────────────────────────

/** A turning cylinder seal, drawn as a circle in four positions. */
const ROLLER = ['◐', '◓', '◑', '◒']

/** A cylinder seal rolls along the line and leaves the words pressed in behind it. */
export function rollFx(o: TextFxOpts): CellFx {
  const step = 0.032
  return textFx(o, { color: 0xe0b878, end: n => 0.1 + n * step + 0.65 }, (term, f) => {
    const head = (f.t - 0.1) / step
    const deep = scale(f.accent, 0.4)
    for (let k = 0; k < f.n; k++) {
      const i = f.cells[k]
      if (i < 0) continue
      if (k > head + 0.5) {
        if (isInk(f.chars[k])) blank(term, i)
      } else if (k > head - 0.5) {
        const [r, g, b] = scale(f.accent, 1.05)
        putChar(term, i, ROLLER[k % ROLLER.length], r, g, b)
      } else if (isInk(f.chars[k])) mixChar(term, f, k, deep, 1 - smooth(clamp01(((head - k) * step) / 0.5)))
    }
  })
}

export const CLAY_STYLES: TextStyleInfo[] = [
  { label: 'Carved in clay', line: 'A tablet is set in the wall: "The way down is cut in stone."', part: '"The way down is cut in stone."', note: 'A stylus presses a wedge for each letter, and each wedge turns into its letter.', make: carveFx },
  { label: 'Cracking tablet', line: 'The old tablet cracks as you read it.', note: 'Cracks open in the line, the pieces between them sink and chips fall out, then it mends.', make: crackFx },
  { label: 'Stamped seal', line: 'Sealed by order of Alulim, king of Eridu.', note: 'A seal presses down on the words and lifts away, leaving them in red ink that dries.', make: sealFx },
  { label: 'Rolled seal', line: 'A cylinder seal rolls out a line of figures.', note: 'A cylinder seal rolls along the line and leaves the words pressed in behind it.', make: rollFx },
]
