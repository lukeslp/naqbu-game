/**
 * The title's press: the wedge-lettered NAQBU lifts
 * away left to right and each wedge of the cuneiform na-aq-bu is pressed in, white where the
 * stylus bites, cooling to gold and taking its bronze shadow; later the letters are pressed back.
 * The lab's Pressed turn draws through the same function in its other palettes.
 */
import { F, WEDGE_GLYPHS, type Term } from '../core/term'
import { CUNEIFORM_NAQBU, WEDGE_BANNER } from './banner'

export interface PressCell { x: number; y: number; ch: string }
/** The box the title clears for its banner: the art plus its shadow column. */
export const LOGO_WIDTH = Math.max(...WEDGE_BANNER.map(r => [...r].length)) + 1
export const LOGO_ROWS = WEDGE_BANNER.length
/** Seconds one press takes, either way. */
export const PRESS_SECONDS = 1.9

const FULL: Record<string, string> = { '◢': WEDGE_GLYPHS.lowerRight, '◣': WEDGE_GLYPHS.lowerLeft, '◤': WEDGE_GLYPHS.upperLeft, '◥': WEDGE_GLYPHS.upperRight }
export const drawnWedge = (ch: string) => FULL[ch] ?? ch

function cells(art: readonly string[]): PressCell[] {
  const w = Math.max(...art.map(r => [...r].length)) + 1
  const pad = Math.floor((LOGO_WIDTH - w) / 2)
  const out: PressCell[] = []
  art.forEach((line, y) => [...line].forEach((ch, x) => { if (ch !== ' ') out.push({ x: x + pad, y, ch }) }))
  return out
}
export const LATIN_CELLS = cells(WEDGE_BANNER)
export const SIGN_CELLS = cells(CUNEIFORM_NAQBU)

const hash = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v) }
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

/** Draws a press from `src` to `dst` at progress `u` (0 the source, 1 the target), top-left at (x0, row). */
export function pressCells(term: Term, x0: number, row: number, src: readonly PressCell[], dst: readonly PressCell[], u: number, face: number, shadow: number): void {
  const time = u * PRESS_SECONDS
  const lift = (c: PressCell) => c.x / LOGO_WIDTH * 0.7 + hash(c.x * 5 + c.y) * 0.15
  const press = (c: PressCell) => 0.45 + c.x / LOGO_WIDTH * 0.95 + hash(c.x * 7 + c.y * 3) * 0.12
  for (const c of src) {
    const since = time - lift(c)
    if (since >= 0.3) continue
    const f = since < 0 ? 1 : 1 - since / 0.3
    term.put(x0 + c.x, row + c.y, drawnWedge(c.ch), mix(shadow, face, f), 0, F.UI, f)
  }
  for (const c of dst) {
    const since = time - press(c)
    if (since > 0.15) term.put(x0 + c.x + 1, row + c.y, drawnWedge(c.ch), shadow, 0, F.UI, clamp01((since - 0.15) / 0.2))
  }
  for (const c of dst) {
    const since = time - press(c)
    if (since < 0) continue
    term.put(x0 + c.x, row + c.y, drawnWedge(c.ch), since < 0.5 ? mix(0xffffff, face, since / 0.5) : face, 0, since < 0.2 ? F.UI | F.GLOW : F.UI)
  }
}

/** When the title presses: first at FIRST seconds, then every PERIOD; it holds the signs SHOW seconds. */
export const PRESS_CYCLE = { first: 12, period: 45, show: 3.5 } as const

/**
 * Where the title's press stands `t` seconds after the title opened: the plain name, a press
 * (forward into the signs or back) at progress u, or the signs held. Calm never presses.
 */
export function pressPhase(t: number, calm: boolean): { kind: 'name' } | { kind: 'signs' } | { kind: 'press'; forward: boolean; u: number } {
  if (calm || t < PRESS_CYCLE.first) return { kind: 'name' }
  const k = (t - PRESS_CYCLE.first) % PRESS_CYCLE.period
  if (k < PRESS_SECONDS) return { kind: 'press', forward: true, u: k / PRESS_SECONDS }
  if (k < PRESS_SECONDS + PRESS_CYCLE.show) return { kind: 'signs' }
  if (k < 2 * PRESS_SECONDS + PRESS_CYCLE.show) return { kind: 'press', forward: false, u: (k - PRESS_SECONDS - PRESS_CYCLE.show) / PRESS_SECONDS }
  return { kind: 'name' }
}
