/**
 * The title sheet: the screen starts as a still, dim field of script, and one soft wave moves out
 * from the center. As it passes, each cell changes at most twice: a cell that holds a letter of the
 * page takes that letter with a brief lift, and the rest of the field comes loose and falls away
 * off the bottom of the screen, fading as it goes, so the page is left clean. Nothing flickers
 * while waiting for the wave; calm mode and any key show the page at once.
 */
import { COLS, F, ROWS, glyphIndex } from '../core/term'
import { type CellFx, ease, hash1, rgb } from './layer'

/** Letters, wedge-like marks and Akkadian letters: a field of script, not noise. */
export const SHEET_GLYPHS = [...'ABDEGHIKLMNPQRSTUZabdeghiklmnpqrstuzŠšḫṭĀāīū▼◀▲▶◢◣◤◥▪∴∵⁘·:;=|/\\<>'].map(c => glyphIndex(c)).filter(g => g > 0)

export function formSheet(opts: { seconds?: number; color?: number; centerRow?: number } = {}): CellFx {
  const span = opts.seconds ?? 2.6
  const cy = opts.centerRow ?? 9
  const [r, g, b] = rgb(opts.color ?? 0x2e6a46)
  /** How long a letter takes to land once the wave reaches it. */
  const pass = 0.45
  /** How long a loose mark takes to fall away, and how fast it gathers speed (rows a second, squared). */
  const fall = 1.1
  const gravity = 26
  const n = COLS * ROWS
  const arrive = new Float32Array(n)
  const start = new Float32Array(n)
  const mid = new Float32Array(n)
  /** Each loose mark's own pull, so the field crumbles rather than dropping as one sheet. */
  const pull = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = i % COLS
    const y = Math.floor(i / COLS)
    const d = Math.min(1, Math.hypot((x - COLS / 2) / (COLS / 2), ((y - cy) * 2) / (COLS / 2)) / 1.25)
    // A smooth ring, slightly ragged so it reads as ink spreading, not a ruler line.
    arrive[i] = 0.15 + d * (span - pass - 0.15) + (hash1(i * 3.7) - 0.5) * 0.18
    start[i] = SHEET_GLYPHS[Math.floor(hash1(i * 1.31) * SHEET_GLYPHS.length)]
    mid[i] = SHEET_GLYPHS[Math.floor(hash1(i * 7.77) * SHEET_GLYPHS.length)]
    pull[i] = gravity * (0.7 + 0.6 * hash1(i * 5.3))
  }
  const end = span + fall + 0.1
  let snapped = false
  // The page as drawn this frame, before the sheet touches it: loose marks only fall through blanks.
  const page = new Float32Array(n)
  return {
    region: 'screen',
    snap: () => (snapped = true),
    draw(term, t, calm) {
      if (calm || snapped) return false
      page.set(term.glyph)
      const fade = ease(Math.min(1, t / 0.35))
      for (let i = 0; i < n; i++) {
        const p = (t - arrive[i]) / pass
        const letter = page[i] !== 0
        if (letter && p >= 1) continue // landed: the page as drawn
        if (!letter && p >= 0) continue // this mark has come loose (drawn below as it falls)
        const fr = term.color[i * 3]
        const fg = term.color[i * 3 + 1]
        const fb = term.color[i * 3 + 2]
        const fa = term.alpha[i]
        term.flags[i] = F.UI
        if (p < 0) {
          // Before the wave: the still field, fading up over the first moments.
          term.glyph[i] = start[i]
          term.color[i * 3] = r
          term.color[i * 3 + 1] = g
          term.color[i * 3 + 2] = b
          term.alpha[i] = 0.7 * fade
          continue
        }
        // A letter of the page: the field mark, then the letter itself, lifting briefly as it lands.
        const k = ease(p)
        if (p < 0.35) {
          term.glyph[i] = mid[i]
          term.color[i * 3] = r
          term.color[i * 3 + 1] = g
          term.color[i * 3 + 2] = b
          term.alpha[i] = 0.7
        } else {
          const lift = 1 + 0.35 * Math.sin(Math.PI * Math.min(1, (p - 0.35) / 0.65))
          term.glyph[i] = page[i]
          term.color[i * 3] = Math.min(1.6, (r + (fr - r) * k) * lift)
          term.color[i * 3 + 1] = Math.min(1.6, (g + (fg - g) * k) * lift)
          term.color[i * 3 + 2] = Math.min(1.6, (b + (fb - b) * k) * lift)
          term.alpha[i] = 0.7 + (fa - 0.7) * k
        }
      }
      // Loose marks fall, gathering speed and fading, and only ever through the page's blanks.
      for (let i = 0; i < n; i++) {
        if (page[i] !== 0) continue
        const dt = t - arrive[i]
        if (dt < 0 || dt >= fall) continue
        const y = Math.floor(i / COLS) + Math.floor(0.5 * pull[i] * dt * dt)
        if (y >= ROWS) continue
        const j = y * COLS + (i % COLS)
        if (page[j] !== 0) continue
        const a = 0.7 * (1 - dt / fall) * (1 - dt / fall)
        if (term.glyph[j] !== 0 && term.alpha[j] >= a) continue
        term.glyph[j] = start[i]
        term.color[j * 3] = r
        term.color[j * 3 + 1] = g
        term.color[j * 3 + 2] = b
        term.alpha[j] = a
        term.flags[j] = F.UI
      }
      return t < end
    },
  }
}
