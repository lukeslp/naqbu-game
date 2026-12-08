/**
 * A name decoding itself on the message line: each letter of `text` cycles through scrambled
 * glyphs and settles left to right with a brief flare, as when an unknown scroll is identified.
 * It finds the text on the message rows each frame, so it follows the line when it wraps.
 */
import { CHARSET, F, MSG_ROWS, glyphIndex, type Term } from '../core/term'
import { type CellFx, hash1, rgb, setColor } from './layer'

/** Wedge-like marks and Akkadian letters, read as unfamiliar script while the name resolves. */
const SCRAMBLE = [...'ĀāīŠšūḫṭ#%&*+=<>/\\|^~:;'].filter(c => CHARSET.includes(c))

/**
 * Where each character of `text` sits on the message rows, as cell indices. The message line
 * word-wraps, so a space may have become a row break: such a space gets -1. Returns [] when the
 * text is not on screen.
 */
export function locateText(term: Term, text: string, rows: readonly number[] = MSG_ROWS, cols = 80): number[] {
  const want = [...text].map(c => glyphIndex(c))
  const space = glyphIndex(' ')
  const n = want.length
  if (!n) return []
  const restBlank = (y: number, x: number) => {
    for (let k = x; k < cols; k++) if (term.glyph[y * cols + k] !== space) return false
    return true
  }
  for (let r = 0; r < rows.length; r++) {
    for (let x0 = 0; x0 < cols; x0++) {
      const out: number[] = []
      let row = r
      let x = x0
      let ok = true
      for (let k = 0; k < n && ok; k++) {
        if (x >= cols) {
          // Ran off the row: only a space can carry the line onto the next one.
          if (want[k] !== space || row + 1 >= rows.length) ok = false
          else {
            out.push(-1)
            row++
            x = 0
          }
          continue
        }
        const i = rows[row] * cols + x
        if (want[k] === space && row + 1 < rows.length && restBlank(rows[row], x)) {
          // The word wrap moved the rest of the line down a row.
          out.push(-1)
          row++
          x = 0
        } else if (term.glyph[i] === want[k]) {
          out.push(i)
          x++
        } else ok = false
      }
      if (ok && out.length === n) return out
    }
  }
  return []
}

export function decodeText(opts: { text: string; rows?: number[]; color?: number; cols?: number; pace?: number }): CellFx {
  const rows = opts.rows ?? [...MSG_ROWS]
  const cols = opts.cols ?? 80
  const chars = [...opts.text]
  const n = chars.length
  const pace = opts.pace ?? 1
  const settle = Array.from({ length: n }, (_, i) => 0.25 + i * 0.045 + hash1(i * 7.3) * 0.12)
  const end = Math.max(...settle) + 0.25
  const [fr, fg, fb] = rgb(opts.color ?? 0xffe9a0)
  let snapped = false
  return {
    region: 'message',
    snap: () => (snapped = true),
    draw(term, t0, calm) {
      if (calm || snapped) return false
      const t = t0 / pace
      const cells = locateText(term, opts.text, rows, cols)
      cells.forEach((i, k) => {
        if (i < 0 || chars[k] === ' ') return
        const left = settle[k] - t
        if (left > 0) {
          // Still scrambled: dim, changing a few times a second.
          const pick = SCRAMBLE[Math.floor(hash1(k * 13.1 + Math.floor(t * 14)) * SCRAMBLE.length)]
          term.glyph[i] = glyphIndex(pick)
          setColor(term, i, fr * 0.45, fg * 0.4, fb * 0.35)
          term.flags[i] = F.UI
        } else if (left > -0.18) {
          // Just settled: a short flare in the reveal color.
          const k2 = 1 + (0.18 + left) * 4
          setColor(term, i, Math.min(1.6, fr * k2), Math.min(1.6, fg * k2), Math.min(1.6, fb * k2))
        }
      })
      return t < end
    },
  }
}
