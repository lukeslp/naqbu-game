/**
 * Dumuzi's dream (150, 350 and 500 ft): walls beyond the hero's light
 * slump outward and slide off the tablet, and come back when the light reaches them again.
 * This file keeps each wall's progress on the CPU; the glyph shader draws it (aSlump).
 * Only wall letters ever slump: floors, doors, stairs, items, monsters and the hero never move.
 */
import { COLS, F } from '../core/term'

export interface DreamCells {
  readonly glyph: ArrayLike<number>
  readonly layer: ArrayLike<number>
  readonly flags: ArrayLike<number>
}

/** A wall letter on the map: the only kind of cell that may slump. */
export function isDreamWall(t: DreamCells, i: number): boolean {
  return (t.flags[i] & F.MAP) !== 0 && t.glyph[i] !== 0 && t.layer[i] === 1
}

const h = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return s - Math.floor(s)
}

/** Seconds a wall waits in the dark before it starts to slump, and how long the slide takes. */
export function dreamTiming(x: number, y: number, px: number, py: number): { delay: number; dur: number } {
  const dist = Math.hypot(x - px, (y - py) * 2)
  return { delay: 0.5 + h(x * 31 + y * 17) * 1.6 + dist * 0.05, dur: 3 + h(x * 7 + y * 53 + 1) * 3 }
}

/** How much faster a wall comes back than it left. */
const RETURN = 3

/**
 * Advances every cell by `dt` seconds. `dark` holds how long each wall has been out of the light
 * (state kept between frames); `slump` receives 0 (standing) .. 1 (gone off the side). A null
 * `lit` mask means every cell is lit. Calm, or a cell that is not a wall, snaps to standing.
 */
export function stepDream(
  dark: Float32Array, slump: Float32Array, t: DreamCells, lit: ArrayLike<number> | null, dt: number,
  o: { on: boolean; calm: boolean; player: readonly [number, number] },
): void {
  const n = slump.length
  for (let i = 0; i < n; i++) {
    if (o.calm || !isDreamWall(t, i)) {
      dark[i] = 0
      slump[i] = 0
      continue
    }
    const x = i % COLS
    const y = Math.floor(i / COLS)
    const { delay, dur } = dreamTiming(x, y, o.player[0], o.player[1])
    const end = delay + dur
    const inLight = !o.on || !lit || lit[i] !== 0
    dark[i] = inLight ? Math.max(0, Math.min(dark[i], end) - dt * RETURN) : Math.min(end, dark[i] + dt)
    // Float32 state: count a wall that has reached the end of its slide as fully gone.
    const v = (dark[i] - delay) / dur
    slump[i] = v >= 0.9999 ? 1 : Math.max(0, v)
  }
}
