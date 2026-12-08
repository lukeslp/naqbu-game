/**
 * Text styles for how a line is said: a wave of capitals, ink that bleeds in, a whisper, a shout,
 * letters that scatter and come back, and a glint for good finds. Each ends on the line exactly as
 * the game wrote it.
 */
import type { CellFx } from './layer'
import { type TextFxOpts, type TextStyleInfo, blank, cellAt, cellPos, isInk, lower, mixChar, noise, putChar, smooth, textFx, upper } from './textfx-kit'

// ── Wave ───────────────────────────────────────────────────────────────────────────────

/** A crest of capitals rolls along the line twice; the letters under it brighten a little. */
export function waveFx(o: TextFxOpts): CellFx {
  const speed = 26
  const sigma = 2
  return textFx(o, { color: 0x8fd8ff, end: n => (2 * (n + 10)) / speed }, (term, f) => {
    const crest = ((f.t * speed) % (f.n + 10)) - 5
    for (let k = 0; k < f.n; k++) {
      if (!isInk(f.chars[k])) continue
      const w = Math.exp(-((k - crest) ** 2) / (2 * sigma * sigma))
      if (w < 0.05) continue
      mixChar(term, f, k, f.accent, w * 0.75, 1 + 0.25 * w, w > 0.45 ? upper(f.chars[k]) : f.chars[k])
    }
  })
}

// ── Ink bleed ──────────────────────────────────────────────────────────────────────────

/** Ink spreads from a few points along the line; each letter grows out of a blot and dries to its color. */
export function inkFx(o: TextFxOpts): CellFx {
  const speed = 16
  const arrive = (k: number, n: number, seed: number) => {
    const seeds = [0.12, 0.5, 0.88].map((v, j) => (v + (noise(seed + j * 2.1) - 0.5) * 0.1) * n)
    return 0.1 + Math.min(...seeds.map(s => Math.abs(k - s))) / speed + noise(k * 2.3 + seed) * 0.06
  }
  return textFx(o, { color: 0x7a8af0, end: n => 0.1 + (0.3 * n) / speed + 0.06 + 0.75 }, (term, f) => {
    for (let k = 0; k < f.n; k++) {
      const i = f.cells[k]
      if (i < 0) continue
      const u = f.t - arrive(k, f.n, f.seed)
      const ink = isInk(f.chars[k])
      if (u < 0) {
        if (ink) blank(term, i)
        continue
      }
      const [r, g, b] = f.accent
      if (u < 0.05) putChar(term, i, '·', r * 0.7, g * 0.7, b * 0.7)
      else if (!ink) continue
      else if (u < 0.1) putChar(term, i, '•', r * 0.8, g * 0.8, b * 0.8)
      else if (u < 0.16) putChar(term, i, '●', r * 0.75, g * 0.75, b * 0.75)
      else mixChar(term, f, k, f.accent, 1 - smooth((u - 0.16) / 0.5))
    }
  })
}

// ── Whisper ────────────────────────────────────────────────────────────────────────────

/** Faint small letters fade in out of order and breathe; only at the end do they come to full strength. */
export function whisperFx(o: TextFxOpts): CellFx {
  return textFx(o, { color: 0xb0a8d0, end: () => 2.4 }, (term, f) => {
    // Breathing: one slow swell every two seconds.
    const breath = 0.9 + 0.1 * Math.sin(f.t * Math.PI)
    for (let k = 0; k < f.n; k++) {
      const i = f.cells[k]
      if (i < 0 || !isInk(f.chars[k])) continue
      const settle = 1.7 + (k / f.n) * 0.4
      if (f.t >= settle) {
        mixChar(term, f, k, f.accent, 0.6 * (1 - smooth((f.t - settle) / 0.25)), 1 - 0.58 * (1 - smooth((f.t - settle) / 0.25)))
        continue
      }
      const a = smooth((f.t - noise(k * 2.7 + f.seed) * 0.9) / 0.5)
      if (a <= 0) {
        blank(term, i)
        continue
      }
      mixChar(term, f, k, f.accent, 0.6, 0.42 * a * breath, lower(f.chars[k]))
    }
  })
}

// ── Shout ──────────────────────────────────────────────────────────────────────────────

/** The words slam in as hot capitals with a short sideways jolt of the line itself, then cool and settle. */
export function shoutFx(o: TextFxOpts): CellFx {
  const JOLT = [1, -1, 1]
  // Steps per second of the style's own time, so the jolt never steps more than eight times a
  // real second, even when the length setting speeds the style up.
  const hz = Math.min(8, Math.max(0.1, o.pace ?? 1) * 8)
  return textFx(o, { color: 0xffa070, end: () => 1.2 }, (term, f) => {
    // The jolt: three steps, then still. The screen itself never moves.
    const step = Math.floor(f.t * hz)
    const off = step < JOLT.length ? JOLT[step] : 0
    const heat = f.t < 0.12 ? 1 : 1 - smooth((f.t - 0.12) / 0.6)
    const caps = f.t < 0.85
    if (off) for (const i of f.cells) if (i >= 0) blank(term, i)
    for (let k = 0; k < f.n; k++) {
      const i = f.cells[k]
      if (i < 0 || !isInk(f.chars[k])) continue
      const [x, slot] = cellPos(f, i)
      const j = cellAt(f, x + off, slot)
      if (j < 0) continue
      const m = heat * 0.8
      const b = k * 3
      const g = 1 + 0.25 * heat
      const ch = caps ? upper(f.chars[k]) : f.chars[k]
      putChar(term, j, ch, (f.base[b] * (1 - m) + f.accent[0] * m) * g, (f.base[b + 1] * (1 - m) + f.accent[1] * m) * g, (f.base[b + 2] * (1 - m) + f.accent[2] * m) * g)
    }
  })
}

// ── Scatter and reform ─────────────────────────────────────────────────────────────────

/** The letters start scattered over the message rows and fly home along straight lines. */
export function scatterFx(o: TextFxOpts): CellFx {
  return textFx(o, { color: 0xc8b8ff, end: () => 1.25 }, (term, f) => {
    for (const i of f.cells) if (i >= 0) blank(term, i)
    for (let k = 0; k < f.n; k++) {
      const i = f.cells[k]
      if (i < 0 || !isInk(f.chars[k])) continue
      const [hx, hs] = cellPos(f, i)
      const sx = Math.floor(noise(k * 5.1 + f.seed) * f.cols)
      const ss = Math.floor(noise(k * 9.7 + f.seed) * f.rows.length)
      const u = smooth((f.t - 0.12 - noise(k * 1.3 + f.seed) * 0.3) / 0.6)
      const j = cellAt(f, Math.round(sx + (hx - sx) * u), Math.round(ss + (hs - ss) * u))
      if (j < 0) continue
      const m = 0.6 * (1 - u)
      const g = 0.75 + 0.25 * u
      const b = k * 3
      putChar(term, j, f.chars[k], (f.base[b] * (1 - m) + f.accent[0] * m) * g, (f.base[b + 1] * (1 - m) + f.accent[1] * m) * g, (f.base[b + 2] * (1 - m) + f.accent[2] * m) * g)
    }
  })
}

// ── Glint ──────────────────────────────────────────────────────────────────────────────

/** A soft sheen passes once along the line, then a few letters glint as small stars, one at a time. */
export function glintFx(o: TextFxOpts): CellFx {
  return textFx(o, { color: 0xffd860, end: () => 1.9 }, (term, f) => {
    const sweep = ((f.t - 0.1) / 0.6) * (f.n + 6) - 3
    for (let k = 0; k < f.n; k++) {
      if (!isInk(f.chars[k])) continue
      let m = f.t < 0.8 ? 0.55 * Math.exp(-((k - sweep) ** 2) / 4) : 0
      let ch = f.chars[k]
      if (noise(k * 4.3 + f.seed) < 0.16) {
        const u = f.t - (0.45 + noise(k * 7.7 + f.seed) * 0.9)
        if (u >= 0 && u < 0.5) {
          if (u < 0.08) ch = '✦'
          else if (u < 0.16) ch = '✧'
          m = Math.max(m, 1 - u / 0.5)
        }
      }
      if (m > 0.02) mixChar(term, f, k, f.accent, m, 1 + 0.35 * m, ch)
    }
  })
}

export const VOICE_STYLES: TextStyleInfo[] = [
  { label: 'Wave of capitals', line: 'The river Hubur flows past, slow and cold.', note: 'A wave of capitals rolls along the line twice and passes.', make: waveFx },
  { label: 'Ink bleed', line: 'Ink spreads across the page of the scroll.', note: 'Ink spreads from a few points, and each letter grows out of a blot and dries.', make: inkFx },
  { label: 'Whisper', line: '"Turn back," something whispers from the dark.', note: 'Faint small letters fade in out of order and only come to full strength at the end.', make: whisperFx, lineColor: 0xb0a8d0 },
  { label: 'Shout', line: '"Who dares enter the house of Ereškigal?"', note: 'The words slam in as capitals with a short jolt, then cool and settle.', make: shoutFx, lineColor: 0xffb347 },
  { label: 'Scatter and reform', line: 'The letters on the wall rearrange themselves.', note: 'The letters start scattered over the message rows and fly back into place.', make: scatterFx },
  { label: 'Glint', line: 'You find a lapis lazuli seal worth 120 gold.', note: 'A sheen passes along the line and a few letters glint, for good finds.', make: glintFx, lineColor: 0xffd75a },
]
