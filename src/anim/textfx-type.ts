/**
 * Text styles from the machine side: a typewriter, a rewind that retypes, a hex dump read back
 * into words, and a glitch that settles. Each ends on the line exactly as the game wrote it.
 */
import type { Term } from '../core/term'
import type { CellFx } from './layer'
import { blank, clamp01, isInk, noise, putChar, restore, textFx, tintChar, type TextFrame, type TextFxOpts, type TextStyleInfo } from './textfx-kit'

type TypeOpts = TextFxOpts & { strong?: boolean }

const GLITCH = [...'#%&*+=<>/\\|^~:;▓▒░▌▐▀▄']
const HEX = '0123456789ABCDEF'

function cursor(term: Term, f: TextFrame, next: number, strong: boolean): void {
  let i = next < f.n ? f.cells[next] : -1
  if (i < 0) {
    let k = Math.min(next - 1, f.n - 1)
    while (k >= 0 && f.cells[k] < 0) k--
    if (k < 0) return
    const last = f.cells[k]
    if (last % f.cols === f.cols - 1) return
    i = last + 1
  }
  if (i < 0 || i >= term.glyph.length) return
  const gain = strong ? 1.15 : 1
  putChar(term, i, '▌', f.accent[0] * gain, f.accent[1] * gain, f.accent[2] * gain)
}

function typed(term: Term, f: TextFrame, k: number, age: number, strong: boolean): void {
  if (age < 0) blank(term, f.cells[k])
  else if (isInk(f.chars[k]) && age < 0.06) {
    const gain = strong ? 1.15 : 1
    putChar(term, f.cells[k], f.chars[k], f.accent[0] * gain, f.accent[1] * gain, f.accent[2] * gain)
  } else restore(term, f, k)
}

/** Types the line one character at a time, then blinks a cursor twice. */
export function typewriterFx(o: TypeOpts): CellFx {
  const seed = o.seed ?? 1
  const times = Array.from(o.text, (_, k) => (k + 1) * 0.035 + (noise(k * 7.1 + seed) - 0.5) * 0.004)
  const strong = o.strong ?? false
  return textFx(o, { color: 0xfff2c0, end: n => n * 0.035 + 1.1 }, (term, f) => {
    if (!f.n) return
    let count = 0
    for (let k = 0; k < f.n; k++) {
      const age = f.t - times[k]
      if (age >= 0) count++
      if (f.cells[k] >= 0) typed(term, f, k, age, strong)
    }
    const tail = f.t - (f.n * 0.035 + 0.01)
    if (count < f.n || (tail >= 0 && tail < 1 && Math.floor(tail * 4) % 2 === 0)) cursor(term, f, count, strong)
  })
}

/** Erases the line backward, pauses, and types it again. */
export function rewindFx(o: TypeOpts): CellFx {
  const strong = o.strong ?? false
  return textFx(o, { color: 0xffd890, end: n => 0.35 + n * 0.022 + 0.25 + n * 0.03 + 0.3 }, (term, f) => {
    if (!f.n || f.t < 0.35) return
    const eraseEnd = 0.35 + f.n * 0.022
    const retypeStart = eraseEnd + 0.25
    if (f.t < retypeStart) {
      const remaining = Math.max(0, f.n - Math.floor((f.t - 0.35) / 0.022))
      for (let k = 0; k < f.n; k++) {
        if (f.cells[k] < 0) continue
        if (k >= remaining) blank(term, f.cells[k])
        else restore(term, f, k)
      }
      // The cursor sits just right of what is left.
      cursor(term, f, remaining, strong)
      return
    }
    const elapsed = f.t - retypeStart
    const count = Math.min(f.n, Math.max(0, Math.floor(elapsed / 0.03)))
    for (let k = 0; k < f.n; k++) {
      if (f.cells[k] >= 0) typed(term, f, k, elapsed - (k + 1) * 0.03, strong)
    }
    if (count < f.n) cursor(term, f, count, strong)
  })
}

/** Sweeps a read head over hexadecimal digits to reveal the written line. */
export function hexFx(o: TypeOpts): CellFx {
  const codes = Array.from(o.text, ch => ch.codePointAt(0) ?? 0)
  const pace = Math.max(0.1, o.pace ?? 1)
  const strong = o.strong ?? false
  return textFx(o, { color: 0x9fe8b0, end: n => 0.3 + n * 0.03 + 0.4 }, (term, f) => {
    for (let k = 0; k < f.n; k++) {
      if (f.cells[k] < 0 || !isInk(f.chars[k])) continue
      const age = f.t - (0.3 + k * 0.03)
      if (age < 0) {
        // Offset each cell's updates and preserve the initial even/odd nibble choice.
        const q = Math.floor(f.t * Math.min(4, pace * 4) + noise(k * 5.7 + f.seed))
        const code = codes[k]
        const digit = HEX[(k + q) % 2 === 0 ? (code >> 4) & 15 : code & 15]
        const gain = strong ? 1 : 0.8
        putChar(term, f.cells[k], digit, 0.35 * gain, 0.6 * gain, 0.45 * gain)
      } else if (age < 0.03) {
        const gain = strong ? 1.35 : 1.2
        putChar(term, f.cells[k], f.chars[k], f.accent[0] * gain, f.accent[1] * gain, f.accent[2] * gain)
      } else tintChar(term, f, k, f.accent, 1 - clamp01((age - 0.03) / 0.25))
    }
  })
}

/** Breaks individual letters into brief noise that settles back into the line. */
export function glitchFx(o: TypeOpts): CellFx {
  const seed = o.seed ?? 1
  const settle = Array.from(o.text, (_, k) => 0.15 + noise(k * 3.1 + seed) * 0.9)
  const pace = Math.max(0.1, o.pace ?? 1)
  const strong = o.strong ?? false
  return textFx(o, { color: 0xff5a7a, end: () => 1.25 }, (term, f) => {
    for (let k = 0; k < f.n; k++) {
      const i = f.cells[k]
      if (i < 0 || !isInk(f.chars[k])) continue
      const age = f.t - settle[k]
      if (age >= 0) {
        if (age >= 0.1) restore(term, f, k)
        else {
          const gain = 1 + (strong ? 0.2 : 0.15) * (1 - age / 0.1)
          putChar(term, i, f.chars[k], Math.min(1.2, f.base[k * 3] * gain),
            Math.min(1.2, f.base[k * 3 + 1] * gain), Math.min(1.2, f.base[k * 3 + 2] * gain))
        }
        continue
      }
      // The house limit overrides the 12 Hz style recipe, including at fast pace settings.
      const q = Math.floor(f.t * Math.min(8, pace * 8) + noise(k * 11.3 + seed))
      const h = k * 19.7 + q * 73.9 + seed
      if (noise(h) < (strong ? 0.7 : 0.55)) {
        const ch = GLITCH[Math.floor(noise(h + 17.3) * GLITCH.length)]
        const red = noise(h + 31.7) < 0.5
        putChar(term, i, ch, Math.min(1.2, f.base[k * 3] * (red ? 1.2 : 0.3)),
          Math.min(1.2, f.base[k * 3 + 1] * (red ? 0.4 : 1)), Math.min(1.2, f.base[k * 3 + 2] * (red ? 0.5 : 1.15)))
      } else {
        const neighbor = k + (noise(h + 43.1) < 0.5 ? -1 : 1)
        const borrow = noise(h + 59.9) < 0.25 && neighbor >= 0 && neighbor < f.n && isInk(f.chars[neighbor])
        tintChar(term, f, k, f.accent, 0, borrow ? f.chars[neighbor] : f.chars[k])
      }
    }
  })
}

export const TYPE_STYLES: TextStyleInfo[] = [
  { label: 'Typewriter', line: 'You hear the scratch of a stylus somewhere below.', note: 'The line types itself out behind a cursor, one letter at a time.', make: typewriterFx },
  { label: 'Rewind and retype', line: 'You feel lucky. No, you feel watched.', note: 'The line erases itself backward and types out again, like a scribe correcting a tablet.', make: rewindFx },
  { label: 'Hex dump', line: 'The tablet reads: Ša naqba īmuru, he who saw the deep.', part: 'Ša naqba īmuru, he who saw the deep.', note: 'Each letter starts as raw hex, then a read head turns the bytes back into text.', make: hexFx },
  { label: 'Glitch that settles', line: 'Something is wrong with the walls here.', note: 'The letters break into noise and settle back into place, fast at first, then slower.', make: glitchFx },
]
