/**
 * Where a notice is drawn: on the last rows the player can see, wrapped to the columns in view.
 * A short window (a phone on its side, or folded) shows twenty rows of the thirty, and a notice
 * anchored to row thirty was drawn below the glass.
 */
import { COLS, ROWS } from './core/term'

export interface BannerLayout { x0: number; x1: number; top: number; lines: string[] }

export function bannerLayout(text: string, view: { x0: number; x1: number; y0: number; y1: number }, cols = COLS, rows = ROWS): BannerLayout {
  const x1 = Math.min(cols, Math.max(40, Math.floor(view.x1)))
  const x0 = Math.min(x1 - 20, Math.max(0, Math.ceil(view.x0)))
  const width = x1 - x0
  const lines: string[] = []
  for (const word of text.split(' ')) {
    if (lines.length && lines[lines.length - 1].length + 1 + word.length <= width) lines[lines.length - 1] += ` ${word}`
    else lines.push(word)
  }
  const shown = lines.slice(0, 4)
  // One past the last row in view, never past the terminal's own last row, and never so high
  // that the notice starts above the first row in view.
  const first = Math.max(0, Math.ceil(view.y0))
  const bottom = Math.max(first + shown.length, Math.min(rows, Math.floor(view.y1)))
  return { x0, x1, top: Math.min(rows, bottom) - shown.length, lines: shown }
}
