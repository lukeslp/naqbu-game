/**
 * Character effects: short animations written into the terminal grid after the game draws it,
 * so they are made of the same letters as everything else.
 *
 * The rules every effect follows:
 * - One effect owns a region at a time (the map, the message line, a box); a new one replaces it,
 *   so effects never pile up in the same place.
 * - Calm mode is a hard limit: each effect draws its end state and stops.
 * - Effects on the map change only floor and wall letters (see `mutable`): never a monster, an
 *   item, the stairs, a door or the player.
 * - Any key snaps every effect to its end.
 */
import { F, type Term } from '../core/term'

/**
 * Where an effect draws. The usual ones are 'map', 'message' and 'box'; any other name is its own
 * region (for example 'mobs' for monster styles that run alongside a spell).
 */
export type Region = string

export interface CellFx {
  readonly region: Region
  /** Draws at `t` seconds since it started. Returns false once it has finished. */
  draw(term: Term, t: number, calm: boolean): boolean
  /** Jump to the end. Effects that hold a final state (a turned object) keep drawing it. */
  snap(): void
}

export class FxLayer {
  private active = new Map<Region, { fx: CellFx; start: number }>()
  calm = false

  play(fx: CellFx, now: number): void {
    this.active.set(fx.region, { fx, start: now })
  }

  stop(region?: Region): void {
    if (region) this.active.delete(region)
    else this.active.clear()
  }

  /** Jump every effect to its end, or just the one in `region`. */
  snap(region?: Region): void {
    if (region) {
      this.active.get(region)?.fx.snap()
      return
    }
    for (const { fx } of this.active.values()) fx.snap()
  }

  /** The effect playing in `region`, if any. */
  current(region: Region): CellFx | undefined {
    return this.active.get(region)?.fx
  }

  playing(region?: Region): boolean {
    return region ? this.active.has(region) : this.active.size > 0
  }

  /** `now` in milliseconds (performance.now()). */
  draw(term: Term, now: number): void {
    for (const [region, a] of this.active) {
      if (!a.fx.draw(term, (now - a.start) / 1000, this.calm)) this.active.delete(region)
    }
  }
}

/** A map cell an effect may change: floor or wall, never anything that matters in a fight. */
export function mutable(term: Term, i: number): boolean {
  if (!(term.flags[i] & F.MAP) || term.glyph[i] === 0) return false
  const layer = term.layer[i]
  return layer === 0 || layer === 1
}

/** Cheap deterministic noise for per-cell timing. */
export function hash1(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return s - Math.floor(s)
}

export const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

export function setColor(term: Term, i: number, r: number, g: number, b: number): void {
  term.color[i * 3] = r
  term.color[i * 3 + 1] = g
  term.color[i * 3 + 2] = b
}

export const rgb = (c: number): [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]
