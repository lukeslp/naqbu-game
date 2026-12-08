/**
 * Depth looks: quiet, lasting restyles of the map's own floor and wall letters, auditioned in
 * the lab as candidates for per-depth graphics eras. A look is a CellFx in the 'look' region; it
 * runs until another look replaces it or it is stopped.
 *
 * The kit does the bookkeeping every look needs so each look is only its paint:
 * - It finds the cells a look may touch: a floor '.' or a wall '#' that `mutable` allows. A
 *   monster, item, door, the stairs, lava, a label and the player are never touched.
 * - It measures how lit each cell is (in sight about 1, remembered about 0.45) so a restyled
 *   cell keeps the brightness that tells the player what is in view.
 * - The look turns in letter by letter, spreading out from the hero; any key (snap) finishes
 *   the turn-in at once. The look itself holds: it is the new state, not an animation.
 * - Calm draws a still version: motion time is frozen at 0 and nothing is thrown.
 * - Particles are thrown through `env.emit`, at a capped rate, and only while moving.
 */
import { CHARSET, COLS, F, ROWS, glyphIndex, type Term } from '../core/term'
import { type CellFx, hash1, mutable } from './layer'

export const LOOK_REGION = 'look'
export const FLOOR = 1
export const WALL = 2

const N = COLS * ROWS
const FLOOR_G = glyphIndex('.')
const WALL_G = glyphIndex('#')
const HERO_G = glyphIndex('@')
const LAVA_G = glyphIndex('~')
/** How many of the hero's past cells a look remembers. */
const TRAIL = 48
/** Seconds for the turn-in to spread across the screen. */
const TURN_IN = 0.9

/** Panel options a look reads every frame. */
export interface LookTune {
  /** 0..1: how much of the floor and walls the look claims, and how strongly it recolors them. */
  strength: number
  /** Motion speed multiplier; 0 holds the look still (and throws nothing). */
  speed: number
  /** Particle density multiplier; 0 for none. */
  particles: number
  /** Light reach around the hero, in cells, for looks that follow the hero. */
  reach: number
}

export const DEFAULT_TUNE: LookTune = { strength: 0.5, speed: 1, particles: 1, reach: 9 }

/** The options of TerminalScene.particle, repeated here so looks don't depend on the renderer. */
export interface LookParticle {
  glyph: string
  color: number
  life: number
  vx?: number
  vy?: number
  vz?: number
  z?: number
  scale?: number
  spin?: number
  gravity?: number
  ox?: number
  oy?: number
}

export interface Spawn {
  /** Terminal cell (fractions allowed). */
  x: number
  y: number
  p: LookParticle
}

export interface LookEnv {
  tune?: () => LookTune
  /** The hero's terminal cell; without it the kit looks for the '@' on the map. */
  hero?: () => [number, number] | null
  /** Throws one glyph particle (the lab passes TerminalScene.particle). */
  emit?: (x: number, y: number, p: LookParticle) => void
  /** False while the map is off screen (title, tombstone): the look draws nothing then. */
  active?: () => boolean
  random?: () => number
}

export interface LookDef {
  id: string
  /** Lab button label. */
  label: string
  /** One line for the status bar: what the look does. */
  note: string
  /** Why it suits its depth, as a phrase that follows the depth's name (optional). */
  why?: string
  /** The depth it would suit best (0 is the town, 1..10 are 50 ft..500 ft). */
  depth: number
  paint(f: LookFrame): void
  /** Sparse ambient particles: `rate` per second at the default density. */
  particles?: { rate: number; make(f: LookFrame, rnd: () => number): Spawn | null }
}

/** Glyph indices for a string of characters. Throws on a character the atlas lacks. */
export function glyphs(s: string): number[] {
  return [...s].map(ch => {
    if (!CHARSET.includes(ch)) throw new Error(`No glyph for "${ch}" in the atlas`)
    return glyphIndex(ch)
  })
}

/** Smooth 2D value noise in 0..1 (cell-sized features at scale 1). */
export function noise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const h = (a: number, b: number) => hash1(a * 157.31 + b * 311.7 + seed * 71.9)
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const top = h(xi, yi) * (1 - sx) + h(xi + 1, yi) * sx
  const bot = h(xi, yi + 1) * (1 - sx) + h(xi + 1, yi + 1) * sx
  return top * (1 - sy) + bot * sy
}

/** Everything a look's paint needs for one frame. One instance is reused frame to frame. */
export class LookFrame {
  term!: Term
  /** Motion time in seconds, already scaled by the speed option; 0 in calm or when still. */
  t = 0
  /** Real seconds since the look started (for the turn-in only). */
  elapsed = 0
  calm = false
  tune: LookTune = DEFAULT_TUNE
  /** Strength 0..1 (from the tune). */
  s = 0.5
  hero: [number, number] | null = null
  /** FLOOR, WALL or 0 for each cell. */
  readonly kind = new Uint8Array(N)
  /** Brightness of each floor or wall cell relative to the brightest of its kind on screen. */
  readonly lit = new Float32Array(N)
  /** Steps (8 neighbors) to the nearest wall, capped at 7. */
  readonly wallDist = new Uint8Array(N)
  /** Floor and wall cells in sight, for picking where particles start. */
  floors: number[] = []
  walls: number[] = []
  /** Cells the hero has left, oldest first, with the look time (seconds) each was left. */
  readonly trail: { i: number; at: number }[] = []
  private settled = false
  private snapped = false
  private queue = new Int32Array(N)

  prepare(term: Term, elapsed: number, calm: boolean, tune: LookTune, hero: [number, number] | null, settled: boolean): void {
    this.term = term
    this.elapsed = elapsed
    this.calm = calm
    this.tune = tune
    this.s = Math.min(1, Math.max(0, tune.strength))
    this.t = calm ? 0 : elapsed * Math.max(0, tune.speed)
    this.hero = hero
    this.snapped = settled
    this.settled = settled || calm || elapsed >= TURN_IN + 0.35
    const maxLum = [0, 0, 0]
    for (let i = 0; i < N; i++) {
      let k = 0
      if (mutable(term, i)) {
        const g = term.glyph[i]
        const layer = term.layer[i]
        if (g === FLOOR_G && layer === 0) k = FLOOR
        else if (g === WALL_G && layer === 1) k = WALL
      }
      this.kind[i] = k
      if (k) {
        const lum = Math.max(term.color[i * 3], term.color[i * 3 + 1], term.color[i * 3 + 2])
        this.lit[i] = lum
        if (lum > maxLum[k]) maxLum[k] = lum
      } else this.lit[i] = 0
    }
    this.floors.length = 0
    this.walls.length = 0
    for (let i = 0; i < N; i++) {
      const k = this.kind[i]
      if (!k) continue
      this.lit[i] = maxLum[k] > 0 ? Math.min(1, this.lit[i] / maxLum[k]) : 1
      if (this.lit[i] > 0.7) (k === FLOOR ? this.floors : this.walls).push(i)
    }
    // Distance to the nearest wall, breadth first from every wall at once.
    this.wallDist.fill(7)
    let head = 0
    let tail = 0
    for (let i = 0; i < N; i++) {
      if (this.kind[i] === WALL) {
        this.wallDist[i] = 0
        this.queue[tail++] = i
      }
    }
    while (head < tail) {
      const i = this.queue[head++]
      const d = this.wallDist[i] + 1
      if (d >= 7) continue
      const x = i % COLS
      const y = (i / COLS) | 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue
          const j = ny * COLS + nx
          if (this.kind[j] !== FLOOR || this.wallDist[j] <= d) continue
          this.wallDist[j] = d
          this.queue[tail++] = j
        }
      }
    }
  }

  x(i: number): number {
    return i % COLS
  }

  y(i: number): number {
    return (i / COLS) | 0
  }

  /** The kind of the cell at (x, y), 0 off screen. */
  at(x: number, y: number): number {
    return x < 0 || y < 0 || x >= COLS || y >= ROWS ? 0 : this.kind[y * COLS + x]
  }

  /** How many of the 8 neighbors are of `kind`. */
  count(i: number, kind: number): number {
    const x = i % COLS
    const y = (i / COLS) | 0
    let n = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && this.at(x + dx, y + dy) === kind) n++
    return n
  }

  /** Distance to the hero in columns (a row counts as two, the cells' shape); Infinity without a hero. */
  dist(i: number): number {
    if (!this.hero) return Infinity
    return Math.hypot((i % COLS) - this.hero[0], (((i / COLS) | 0) - this.hero[1]) * 2)
  }

  /** In sight (not a remembered cell). */
  seen(i: number): boolean {
    return this.lit[i] > 0.7
  }

  /** A wall with floor beside it (the face of a room or corridor), not deep rock. */
  face(i: number): boolean {
    return this.kind[i] === WALL && this.count(i, FLOOR) > 0
  }

  /** A wall with no wall above it: the top edge of the stone. */
  top(i: number): boolean {
    return this.kind[i] === WALL && i >= COLS && this.kind[i - COLS] !== WALL
  }

  /** Lava (the '~' pools from 400 ft down): never changed, but looks may light the cells near it. */
  lava(i: number): boolean {
    return this.term.glyph[i] === LAVA_G && Math.abs(this.term.layer[i] - 0.3) < 0.01 && (this.term.flags[i] & F.MAP) !== 0
  }

  /**
   * Progress 0..1 of a slow build-up (frost spreading, clay drying) that takes `seconds`.
   * Calm and any key jump straight to the finished state.
   */
  grow(seconds: number): number {
    if (this.calm || this.snapped) return 1
    return Math.min(1, this.elapsed / seconds)
  }

  /** Turn-in progress of a cell, 0..1: letters turn over spreading out from the hero. */
  p(i: number): number {
    if (this.settled) return 1
    const d = this.hero ? this.dist(i) : (i % COLS) * 1.5
    const delay = Math.min(TURN_IN - 0.25, d / 60) + hash1(i * 3.71) * 0.25
    const p = (this.elapsed - delay) / 0.3
    return p <= 0 ? 0 : p >= 1 ? 1 : p
  }
}

const ch = (c: number, s: number) => ((c >> s) & 255) / 255

/** Blend two 0xRRGGBB colors. */
export function mix(a: number, b: number, t: number): number {
  const m = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return (m(16) << 16) | (m(8) << 8) | m(0)
}

/** A slow, smooth wave in 0..1 for a cell: `period` seconds, offset per cell so letters drift apart. */
export function sway(f: LookFrame, i: number, period: number, seed = 0): number {
  return 0.5 + 0.5 * Math.sin((f.t / period) * Math.PI * 2 + hash1(i * 1.37 + seed * 9.1) * Math.PI * 2)
}

/**
 * Recolor a cell toward `color` by `k` in 0..1. The target is scaled by how lit the cell is (times
 * `bright`), so remembered letters stay dim and the line between seen and remembered survives.
 */
export function tint(f: LookFrame, i: number, color: number, k: number, bright = 1): void {
  const kk = Math.min(1, Math.max(0, k)) * f.p(i)
  if (kk <= 0) return
  const m = f.lit[i] * bright
  const c = f.term.color
  c[i * 3] = c[i * 3] * (1 - kk) + Math.min(1, ch(color, 16) * m) * kk
  c[i * 3 + 1] = c[i * 3 + 1] * (1 - kk) + Math.min(1, ch(color, 8) * m) * kk
  c[i * 3 + 2] = c[i * 3 + 2] * (1 - kk) + Math.min(1, ch(color, 0) * m) * kk
}

/**
 * Recolor a cell as if it took the look's letter. The map always reads as itself: a look may tint
 * a floor or a wall, never change its letter (a stray mark on the floor reads as an item or a trap;
 * wedges or rosettes in a wall stop reading as wall, and a '*' there passes for a mineral vein).
 * Only a cell that is neither (none, today) would take `glyph`, once its turn-in is halfway.
 */
export function put(f: LookFrame, i: number, glyph: number, color: number, k = 1, bright = 1): void {
  if (f.p(i) >= 0.5 && f.kind[i] !== FLOOR && f.kind[i] !== WALL) f.term.glyph[i] = glyph
  tint(f, i, color, k, bright)
}

/** Scale a cell's brightness by `mult` (eased in with the turn-in). Results are capped at 1. */
export function shade(f: LookFrame, i: number, mult: number): void {
  const m = 1 + (mult - 1) * f.p(i)
  const c = f.term.color
  c[i * 3] = Math.min(1, c[i * 3] * m)
  c[i * 3 + 1] = Math.min(1, c[i * 3 + 1] * m)
  c[i * 3 + 2] = Math.min(1, c[i * 3 + 2] * m)
}

/** A random cell from `list` that passes `ok`, or -1 after a few tries. */
export function pick(list: number[], rnd: () => number, ok: (i: number) => boolean = () => true, tries = 10): number {
  if (!list.length) return -1
  for (let n = 0; n < tries; n++) {
    const i = list[Math.floor(rnd() * list.length) % list.length]
    if (ok(i)) return i
  }
  return -1
}

/** Finds the player's '@' on the map, for looks run without a hero getter. */
export function findHero(term: Term): [number, number] | null {
  for (let i = 0; i < N; i++) {
    if (term.glyph[i] === HERO_G && term.layer[i] >= 3 && (term.flags[i] & F.MAP)) return [i % COLS, (i / COLS) | 0]
  }
  return null
}

/** Plays a look as a CellFx in the 'look' region. It holds until replaced or stopped. */
export function lookFx(def: LookDef, env: LookEnv = {}): CellFx {
  const f = new LookFrame()
  const rnd = env.random ?? Math.random
  let snapped = false
  let heroAt = -1
  let last = -1
  let acc = 0
  return {
    region: LOOK_REGION,
    snap: () => (snapped = true),
    draw(term, t, calm) {
      if (env.active && !env.active()) {
        last = t
        return true
      }
      const tune = env.tune?.() ?? DEFAULT_TUNE
      const hero = env.hero ? env.hero() : findHero(term)
      f.prepare(term, t, calm, tune, hero, snapped)
      if (hero) {
        const i = hero[1] * COLS + hero[0]
        const prev = heroAt
        if (prev >= 0 && prev !== i) {
          // A few steps between frames (fast travel, a slow frame) fill in the cells passed over;
          // a long jump (teleport, stairs, the view scrolling) starts a fresh trail.
          const px = prev % COLS
          const py = (prev / COLS) | 0
          const jump = Math.max(Math.abs(px - hero[0]), Math.abs(py - hero[1]))
          if (jump > 8) f.trail.length = 0
          else {
            for (let s = 0; s < jump; s++) {
              const x = Math.round(px + ((hero[0] - px) * s) / jump)
              const y = Math.round(py + ((hero[1] - py) * s) / jump)
              f.trail.push({ i: y * COLS + x, at: t })
            }
            while (f.trail.length > TRAIL) f.trail.shift()
          }
        }
        heroAt = i
      }
      def.paint(f)
      const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, t - last))
      last = t
      const moving = !calm && tune.speed > 0 && tune.particles > 0
      if (def.particles && env.emit && moving) {
        acc = Math.min(2, acc + dt * def.particles.rate * Math.min(3, tune.particles))
        while (acc >= 1) {
          acc -= 1
          const s = def.particles.make(f, rnd)
          if (s) env.emit(s.x, s.y, s.p)
        }
      } else acc = 0
      return true
    },
  }
}
