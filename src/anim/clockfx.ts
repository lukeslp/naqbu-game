/**
 * Effects ported from a gallery of clock faces, tried out in the
 * lab's "From the clocks" group. None of them is in the game yet. Each factory names the clock it
 * comes from.
 *
 * They follow the rules every effect follows (layer.ts, spells.ts):
 * - On the map they only tint floor and wall cells (`mutable`); a floor keeps its '.' and a wall
 *   its '#', and a monster, item, door, the stairs or the hero is never touched. A tint on a '.' is
 *   a small thing to see, so the bright parts go past 1 and glow, as the spells' do.
 * - Anything thrown over the board is a particle and a mark, never a letter (the one exception is
 *   the shed message line, whose letters stay letters only while they are inside the message rows).
 * - Calm draws nothing or one still picture; any key (snap) ends the effect.
 * - Nothing flashes: tints rise and fall slowly, once or a few times a second at most.
 */
import { CHARSET, COLS, F, HINT_ROW, MSG_ROWS, ROWS, STATUS_ROW, type Term } from '../core/term'
import { type CellFx, ease, hash1, mutable, rgb, setColor } from './layer'
import { type LookParticle, noise2 } from './look-kit'
import { ROW_ASPECT, lineCells, luma, rng } from './spells'

const N = COLS * ROWS
type RGB = readonly [number, number, number]

/** A particle as the effects here throw it: TerminalScene.particle's options, plus a delay and a fall. */
export interface ClockParticle extends LookParticle {
  /** Seconds before it appears. */
  delay?: number
  /** Rows a second squared it falls by; the lab turns this into the renderer's own units. */
  fall?: number
}

/** Throws one particle at a terminal cell (fractions allowed). */
export type Emit = (x: number, y: number, p: ClockParticle) => void

export interface ClockFxOpts {
  /** The cell it centers on: the hero, or a spot on the floor. */
  cx: number
  cy: number
  /** Length multiplier: 2 takes twice as long. */
  pace?: number
  seed?: number
  emit?: Emit
}

// ── Shared helpers ─────────────────────────────────────────────────────────────────────

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (a: number, b: number, v: number) => ease((v - a) / (b - a))
const hex = (c: readonly number[]) => (Math.round(Math.min(255, c[0])) << 16) | (Math.round(Math.min(255, c[1])) << 8) | Math.round(Math.min(255, c[2]))

/** A color scaled so that its brightness (luma) is 1: blending toward it shifts the hue and keeps the light. */
function unitHue(c: RGB): [number, number, number] {
  const l = luma(c[0], c[1], c[2]) || 1
  return [c[0] / l, c[1] / l, c[2] / l]
}

/**
 * The brightest a channel gets. Above 1 a letter glows (the spells go up to about 1.45), which is
 * what lets a tint on a small '.' read at all; the tests allow up to 2.2.
 */
const HOT = 1.6

/**
 * Moves cell i toward `hue` (a unitHue) at the cell's own brightness times `level`, by k. Remembered
 * (dim) cells stay dim and lit ones stay lit, so the line between seen and remembered survives.
 */
function relight(term: Term, i: number, hue: RGB, k: number, level: number): void {
  if (k <= 0) return
  const j = i * 3
  const c = term.color
  const m = luma(c[j], c[j + 1], c[j + 2]) * level
  const kk = Math.min(1, k)
  for (let n = 0; n < 3; n++) c[j + n] = c[j + n] * (1 - kk) + Math.min(HOT, hue[n] * m) * kk
}

/** Blends cell i toward a fixed color (0..1 channels) by k. */
function toward(term: Term, i: number, c: RGB, k: number): void {
  if (k <= 0) return
  const j = i * 3
  const kk = Math.min(1, k)
  setColor(term, i, term.color[j] * (1 - kk) + c[0] * kk, term.color[j + 1] * (1 - kk) + c[1] * kk, term.color[j + 2] * (1 - kk) + c[2] * kk)
}

const isWall = (term: Term, i: number) => mutable(term, i) && term.layer[i] === 1
const isFloor = (term: Term, i: number) => mutable(term, i) && term.layer[i] === 0

/** The box around every floor and wall cell on screen; the whole screen when there are none. */
function mapBounds(term: Term): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = COLS
  let y0 = ROWS
  let x1 = -1
  let y1 = -1
  for (let i = 0; i < N; i++) {
    if (!mutable(term, i)) continue
    const x = i % COLS
    const y = (i / COLS) | 0
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  return x1 < 0 ? { x0: 0, y0: 0, x1: COLS - 1, y1: ROWS - 1 } : { x0, y0, x1, y1 }
}

/** Brightness of each floor cell relative to the brightest floor on screen (lit about 1, remembered less). */
function floorLight(term: Term, out: Float32Array): void {
  let most = 0
  for (let i = 0; i < N; i++) {
    out[i] = 0
    if (!isFloor(term, i)) continue
    const j = i * 3
    out[i] = Math.max(term.color[j], term.color[j + 1], term.color[j + 2])
    if (out[i] > most) most = out[i]
  }
  if (most > 0) for (let i = 0; i < N; i++) out[i] = Math.min(1, out[i] / most)
}

/** Seconds between frames, kept small, for effects that step something forward. */
function stepper() {
  let last = -1
  return (t: number) => {
    const dt = last < 0 ? 1 / 60 : Math.min(0.05, Math.max(0, t - last))
    last = t
    return dt
  }
}

// ── Šamaš passes below ─────────────────────────────────────────────────────────────────
// From clocks/terminus-sweep (the sky slides with a warm hinge, a seven-ray fan, stars only on the
// night side, a bead riding the hinge) and clocks/terminator (colorFor: day, civil, nautical and
// astronomical twilight, night).

/** The bands ahead of the hinge, from far night to the hinge. `to` is columns ahead (negative). */
const SUN_BANDS: { to: number; hue: RGB; level: number; k: number }[] = [
  { to: -13, hue: unitHue([7, 12, 26]), level: 0.42, k: 0.6 }, // night
  { to: -10, hue: unitHue([12, 20, 40]), level: 0.5, k: 0.56 }, // astronomical twilight
  { to: -7, hue: unitHue([20, 30, 52]), level: 0.6, k: 0.5 }, // nautical
  { to: -4, hue: unitHue([34, 46, 70]), level: 0.72, k: 0.45 }, // civil
  { to: -1.5, hue: unitHue([112, 72, 88]), level: 0.9, k: 0.42 }, // the rose stop just before the hinge (the desert sky)
]
const SUN_HINGE = { hue: unitHue([255, 200, 100]), level: 1.9, k: 0.8 }
const SUN_DAY = unitHue([232, 176, 112])
const SUN_RAY = unitHue([255, 210, 140])
/** How far behind the hinge the day's amber lasts, in three steps, before a cell is itself again. */
const DAY_STEPS = [0.42, 0.26, 0.12]

/**
 * The sun goes in at the western gate and comes out in the east: a warm hinge crosses the map west
 * to east, night and its twilights ahead of it, a fading amber day behind, until every cell is
 * itself again. Seven faint rays fan down from the top of the hinge, stars rise off the night side's
 * wall tops and a bright bead slides down the hinge.
 */
export function sunSweepFx(o: ClockFxOpts): CellFx {
  const pace = o.pace ?? 1
  const lead = 0.3 * pace
  const travel = 3.2 * pace
  const dur = lead + travel + 0.2 * pace
  const seed = o.seed ?? 1
  const rnd = rng(seed)
  const dt = stepper()
  let bounds: ReturnType<typeof mapBounds> | null = null
  let snapped = false
  let stars = 0
  let beads = 0

  /** Paints the bands for a hinge at column h (on the middle row). */
  const paint = (term: Term, h: number, k: number, breath: number) => {
    const b = bounds!
    const yMid = (b.y0 + b.y1) / 2
    const hingeAt = (y: number) => h - 0.25 * (y - yMid)
    const apexX = hingeAt(b.y0)
    const len = Math.max(4, (b.y1 - b.y0) * ROW_ASPECT)
    const slopes = Array.from({ length: 7 }, (_, n) => 0.35 * Math.tan(-0.55 + n * 0.18 + breath * 0.04))
    for (let i = 0; i < N; i++) {
      if (!mutable(term, i)) continue
      const x = i % COLS
      const y = (i / COLS) | 0
      const d = hingeAt(y) - x
      if (Math.abs(d) <= 1.5) relight(term, i, SUN_HINGE.hue, SUN_HINGE.k * k, SUN_HINGE.level)
      else if (d > 1.5) {
        const step = Math.floor((d - 1.5) / 3)
        if (step < DAY_STEPS.length) relight(term, i, SUN_DAY, DAY_STEPS[step] * k, 1.25)
      } else {
        const band = SUN_BANDS.find(s => d <= s.to) ?? SUN_BANDS[SUN_BANDS.length - 1]
        relight(term, i, band.hue, band.k * k, band.level)
      }
      // The fan of rays from the top of the hinge (drawRays: seven wedges, -0.55 + n * 0.18 rad).
      const dy = (y - b.y0) * ROW_ASPECT
      if (dy <= 0 || dy >= len) continue
      const half = 0.45 + (dy / len) * 1.05
      let ray = 0
      for (const s of slopes) ray = Math.max(ray, 1 - Math.abs(x - (apexX + dy * s)) / half)
      if (ray > 0) relight(term, i, SUN_RAY, 0.4 * ray * (1 - dy / len) ** 1.2 * k, 1.5)
    }
  }

  return {
    region: 'map',
    snap: () => (snapped = true),
    draw(term, t, calm) {
      if (snapped || t >= dur) return false
      bounds ??= mapBounds(term)
      const b = bounds
      if (calm) {
        // One still frame: the hinge stands at the hero's column.
        paint(term, o.cx, 1, 0)
        return true
      }
      const from = b.x0 - 5
      const to = b.x1 + 14
      const u = clamp01((t - lead) / travel)
      const h = from + (to - from) * (0.5 - 0.5 * Math.cos(Math.PI * u))
      const fadeIn = ease(t / (0.4 * pace))
      const breath = Math.sin(t * 0.7) * 0.5 + Math.sin(t * 0.31) * 0.5
      paint(term, h, fadeIn, breath)

      const step = dt(t)
      if (!o.emit) return true
      const yMid = (b.y0 + b.y1) / 2
      // Stars rise off the wall tops on the night side, a few a second (drawStars' twinkle).
      stars = Math.min(2, stars + step * 14 * fadeIn)
      while (stars >= 1) {
        stars -= 1
        for (let tries = 0; tries < 12; tries++) {
          const i = Math.floor(rnd() * N)
          if (!isWall(term, i) || (i >= COLS && isWall(term, i - COLS))) continue
          const x = i % COLS
          const y = (i / COLS) | 0
          if (h - 0.25 * (y - yMid) - x > -7) continue
          const tw = 0.72 + 0.28 * Math.sin(t * 1.2 + hash1(i * 0.37 + seed) * 6.2)
          o.emit(x, y - 0.45, { glyph: rnd() < 0.8 ? '·' : '⋆', color: hex([220 * tw, 230 * tw, 255 * tw]), life: 0.9 + rnd() * 0.8, vx: (rnd() - 0.5) * 0.2, vy: -0.15, z: 1.3, scale: 0.35 })
          break
        }
      }
      // The bead slides down the hinge as it crosses (the seconds bead of terminus-sweep).
      beads = Math.min(2, beads + step * 18)
      while (beads >= 1 && u > 0 && u < 1) {
        beads -= 1
        const y = b.y0 + (b.y1 - b.y0) * u
        const x = h - 0.25 * (y - yMid)
        if (x >= b.x0 && x <= b.x1) o.emit(x, y, { glyph: '✦', color: 0xfff5d2, life: 0.22, z: 1.6, scale: 0.55 })
      }
      return true
    },
  }
}

// ── Oil on water ───────────────────────────────────────────────────────────────────────
// From clocks/belousov (plantSpiral, step, paint): the Barkley model of an excitable medium. The
// bārû poured oil on water and read its rings and spirals as omens.

/**
 * The clock's Barkley parameters, but with diffusion 0.6 instead of 1 so a wave is a few cells
 * wide on the 80 x 30 grid rather than most of a room. Much below 0.5 the rows (coupled a quarter
 * as strongly) stop carrying a wave at all.
 */
const BZ = { A: 0.75, B: 0.02, EPS: 0.04, DU: 0.6, DT: 0.022 }

/** The medium: only floor conducts (anything on the map that is not a wall, so monsters and items don't block it). */
function conducts(term: Term, i: number): boolean {
  return (term.flags[i] & F.MAP) !== 0 && term.glyph[i] !== 0 && term.layer[i] !== 1
}

export interface OilOpts extends ClockFxOpts {
  /** 'spiral' plants a broken front that curls into a spiral; 'rings' pulses rings out from the center. */
  mode?: 'spiral' | 'rings'
}

/** Sim time per second: a crest moves about seven cells a second across. */
const BZ_RATE = 3

/**
 * Oil on water: waves of an excitable medium run along the floor from where it lands, down
 * corridors and around pillars, because only floor carries them. A broken front curls into a
 * spiral; the rings mode sends a ring out every two seconds or so, as soon as the middle has
 * recovered. The crest is amber to red, its tail indigo, and the rest of the floor is left alone.
 */
export function oilOmenFx(o: OilOpts): CellFx {
  const pace = o.pace ?? 1
  const dur = 7 * pace
  const mode = o.mode ?? 'spiral'
  const U = new Float32Array(N)
  const V = new Float32Array(N)
  const Un = new Float32Array(N)
  const Vn = new Float32Array(N)
  const cond = new Uint8Array(N)
  const lit = new Float32Array(N)
  const dt = stepper()
  let started = false
  let simT = 0
  let nextRing = 0
  let still: [Float32Array, Float32Array] | null = null
  let snapped = false
  const cx = Math.round(o.cx)
  const cy = Math.round(o.cy)
  const angle = hash1((o.seed ?? 1) * 3.1) * Math.PI * 2

  const readMedium = (term: Term) => {
    for (let i = 0; i < N; i++) cond[i] = conducts(term, i) ? 1 : 0
  }

  /** A half-disc of excited activator butted against a quarter of refractory recovery (plantSpiral). */
  const plant = (r: number, ring: boolean) => {
    const ca = Math.cos(angle)
    const sa = Math.sin(angle)
    for (let y = cy - Math.ceil(r / ROW_ASPECT); y <= cy + Math.ceil(r / ROW_ASPECT); y++) {
      for (let x = cx - Math.ceil(r); x <= cx + Math.ceil(r); x++) {
        if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue
        const i = y * COLS + x
        if (!cond[i]) continue
        const dx = x - cx
        const dy = (y - cy) * ROW_ASPECT
        if (dx * dx + dy * dy > r * r) continue
        if (ring) {
          // A pacemaker: excite the center if it has recovered.
          if (V[i] < 0.2) U[i] = 1
          continue
        }
        if (dx * ca + dy * sa > 0) U[i] = 1
        if (-dx * sa + dy * ca > 0) V[i] = BZ.A * 0.55
      }
    }
  }

  /** One Euler step; a wall or anything off the medium reflects (it reads as the cell's own value). */
  const stepMedium = () => {
    const inv = 1 / BZ.EPS
    for (let i = 0; i < N; i++) {
      if (!cond[i]) {
        Un[i] = 0
        Vn[i] = 0
        continue
      }
      const u = U[i]
      const v = V[i]
      const x = i % COLS
      const l = x > 0 && cond[i - 1] ? U[i - 1] : u
      const r = x < COLS - 1 && cond[i + 1] ? U[i + 1] : u
      const up = i >= COLS && cond[i - COLS] ? U[i - COLS] : u
      const dn = i < N - COLS && cond[i + COLS] ? U[i + COLS] : u
      // A row is twice as tall as a column is wide, so the rows couple a quarter as strongly and
      // the waves stay round on screen.
      const lap = l + r - 2 * u + 0.25 * (up + dn - 2 * u)
      const du = inv * u * (1 - u) * (u - (v + BZ.B) / BZ.A) + BZ.DU * lap
      const nu = u + BZ.DT * du
      Un[i] = nu < 0 ? 0 : nu > 1.3 ? 1.3 : nu
      Vn[i] = v + BZ.DT * (u - v)
    }
    U.set(Un)
    V.set(Vn)
  }

  const start = (term: Term) => {
    readMedium(term)
    if (mode === 'spiral') plant(4, false)
    started = true
  }

  /** Advances the medium to sim time `to`. */
  const advance = (to: number) => {
    while (simT + BZ.DT <= to) {
      if (mode === 'rings' && simT >= nextRing) {
        plant(3, true)
        nextRing = simT + 2.6
      }
      stepMedium()
      simT += BZ.DT
    }
  }

  const paint = (term: Term, k: number) => {
    floorLight(term, lit)
    for (let i = 0; i < N; i++) {
      if (!mutable(term, i)) continue
      if (term.layer[i] === 0) {
        const u = Math.min(1, U[i])
        const tail = Math.min(1, V[i] / BZ.A)
        const amt = Math.min(1, Math.max(u * 1.5, tail * 0.55))
        if (amt < 0.01) continue
        // The clock's own color map: rest, teal, amber to red at the crest, indigo in the tail, a thin bright edge.
        let r: number
        let g: number
        let b: number
        if (u < 0.5) {
          const a = u / 0.5
          r = 8 + a * 16
          g = 18 + a * 110
          b = 70 + a * 130
        } else {
          const a = (u - 0.5) / 0.5
          r = 24 + a * 231
          g = 128 + a * 50 - a * a * 110
          b = 200 - a * 196
        }
        r *= 1 - 0.55 * tail
        g *= 1 - 0.35 * tail
        b = b * (1 - 0.15 * tail) + 22 * tail
        const edge = Math.exp(-(((u - 0.88) * 7) ** 2))
        r += edge * 90
        g += edge * 60
        b += edge * 24
        const m = (1.8 * (0.35 + 0.65 * lit[i])) / 255
        toward(term, i, [Math.min(HOT, r * m), Math.min(HOT, g * m), Math.min(HOT, b * m)], amt * 0.9 * k)
      } else if (term.layer[i] === 1) {
        // A wall beside a crest catches a little of its light, so a wave reads in a narrow corridor.
        const x = i % COLS
        let u = 0
        if (x > 0 && cond[i - 1]) u = Math.max(u, U[i - 1])
        if (x < COLS - 1 && cond[i + 1]) u = Math.max(u, U[i + 1])
        if (i >= COLS && cond[i - COLS]) u = Math.max(u, U[i - COLS])
        if (i < N - COLS && cond[i + COLS]) u = Math.max(u, U[i + COLS])
        if (u > 0.3) relight(term, i, unitHue([255, 150, 70]), (u - 0.3) * 0.9 * k, 1.35)
      }
    }
  }

  return {
    region: 'map',
    snap: () => (snapped = true),
    draw(term, t, calm) {
      if (snapped || t >= dur) return false
      if (calm) {
        // About 150 steps up front, then that still frame for the length.
        if (!still) {
          start(term)
          for (let n = 0; n < 150; n++) {
            if (mode === 'rings' && n % 118 === 0) plant(3, true)
            stepMedium()
          }
          still = [U.slice(), V.slice()]
        }
        U.set(still[0])
        V.set(still[1])
        paint(term, 0.8)
        return true
      }
      const step = dt(t)
      if (!started) start(term)
      else readMedium(term)
      advance(simT + (step * BZ_RATE) / pace)
      const p = t / dur
      paint(term, Math.min(ease(t / 0.25), p > 0.7 ? ease((1 - p) / 0.3) : 1))
      return true
    },
  }
}

// ── Ink in black water ─────────────────────────────────────────────────────────────────
// From clocks/inkwell (splatAt, the advection and curl passes, DENSITY_DISSIPATION 0.9974, the
// after-bursts at +130, +360 and +820 ms), moved to the CPU at cell size without the pressure solve.

export interface InkOpts extends ClockFxOpts {
  /** 'bitumen' darkens the floor black-brown; 'blood' turns it crimson. */
  ink?: 'bitumen' | 'blood'
}

/** The splat and its after-bursts: seconds after the start, and how much dye each adds. */
const BURSTS: [number, number][] = [[0, 1], [0.13, 0.38], [0.36, 0.22], [0.82, 0.12]]

/**
 * Ink in black water: a splat of ink on the floor that billows out in pulses, then drifts and curls
 * on a slow current along the room. Walls block the current and are never inked; the floor only
 * darkens (bitumen) or reddens (blood) under it, keeping its letters.
 */
export function inkFx(o: InkOpts): CellFx {
  const pace = o.pace ?? 1
  const dur = 6.5 * pace
  const blood = o.ink === 'blood'
  const color: RGB = blood ? rgb(0xa01820) : rgb(0x1c1208)
  /** Where the ink thins out it shows a film's colors, banded by thickness: gold, green, violet (blood: scarlet). */
  const film: RGB[] = blood ? [rgb(0xff5a48), rgb(0xe03a3a), rgb(0xc02a30)] : [rgb(0xc89a48), rgb(0x6aa07a), rgb(0x7a68b0)]
  const D = new Float32Array(N)
  const Dn = new Float32Array(N)
  const water = new Uint8Array(N)
  const lit = new Float32Array(N)
  const psi = new Float32Array(N)
  const dt = stepper()
  const seed = (o.seed ?? 1) % 97
  let simT = 0
  let burst = 0
  let snapped = false
  let still: Float32Array | null = null
  const cx = o.cx
  const cy = o.cy

  const splat = (amount: number) => {
    for (let i = 0; i < N; i++) {
      if (!water[i]) continue
      const dx = (i % COLS) - cx
      const dy = (((i / COLS) | 0) - cy) * ROW_ASPECT
      D[i] = Math.min(1.6, D[i] + amount * Math.exp(-(dx * dx + dy * dy) / 12))
    }
  }

  /** The dye at a point, bilinear; a corner that is not water reads as `own` (samples never cross a wall). */
  const sample = (x: number, y: number, own: number) => {
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const fx = x - x0
    const fy = y - y0
    const at = (cx: number, cy: number) => {
      if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return own
      const i = cy * COLS + cx
      return water[i] ? D[i] : own
    }
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
  }

  const advect = (step: number, time: number) => {
    // The current is the curl of a slow stream function, so it neither springs from nor drains
    // into any cell. Rows count double, as everywhere on screen.
    for (let i = 0; i < N; i++) {
      const x = i % COLS
      const y = ((i / COLS) | 0) * ROW_ASPECT
      // A broad drift and a finer layer of eddies, both moving slowly.
      psi[i] = 28 * noise2(x * 0.15 + time * 0.08, y * 0.15 - time * 0.05, seed) + 15 * noise2(x * 0.34 - time * 0.12, y * 0.34 + time * 0.1, seed + 5)
    }
    for (let i = 0; i < N; i++) {
      if (!water[i]) {
        Dn[i] = 0
        continue
      }
      const x = i % COLS
      const y = (i / COLS) | 0
      const pl = x > 0 ? psi[i - 1] : psi[i]
      const pr = x < COLS - 1 ? psi[i + 1] : psi[i]
      const pu = y > 0 ? psi[i - COLS] : psi[i]
      const pd = y < ROWS - 1 ? psi[i + COLS] : psi[i]
      // d(psi)/dy across, -d(psi)/dx down; per row step the stream function moves two units.
      let vx = (pd - pu) / (2 * ROW_ASPECT)
      let vy = -(pr - pl) / 2 / ROW_ASPECT
      // The splat pushes outward for a moment as each burst lands.
      const dx = x - cx
      const dy = (y - cy) * ROW_ASPECT
      const d = Math.hypot(dx, dy) || 1
      let push = 0
      for (const [at, amt] of BURSTS) if (time >= at) push += amt * 6 * Math.exp(-(time - at) / 0.35)
      const fall = push * Math.exp(-(d * d) / 30)
      vx += (dx / d) * fall
      vy += ((dy / d) * fall) / ROW_ASPECT
      const sx = Math.max(-0.9, Math.min(0.9, vx * step))
      const sy = Math.max(-0.9, Math.min(0.9, vy * step))
      Dn[i] = sample(x - sx, y - sy, D[i])
    }
    const keep = 0.9974 ** (step * 60)
    for (let i = 0; i < N; i++) D[i] = Dn[i] * keep
  }

  const paint = (term: Term, k: number) => {
    floorLight(term, lit)
    for (let i = 0; i < N; i++) {
      if (!isFloor(term, i)) continue
      const d = Math.min(1, D[i])
      if (d < 0.01) continue
      // The body of the ink: the floor darkens under it (or reddens, for blood).
      const body = smooth(0.3, 0.8, d)
      // Darker than the floor as well as redder, so a grade that keeps only the light still shows it.
      if (blood) toward(term, i, [color[0] * (0.5 + 0.5 * lit[i]), color[1], color[2]], (0.35 + 0.55 * body) * Math.min(1, d * 1.3) * k)
      else toward(term, i, color, body * 0.95 * k)
      // Its thin rim, where the film shows its colors: this is what reads as billowing on a dark map.
      if (d > 0.06 && d < 0.6) {
        const f = film[Math.min(2, Math.floor(((d - 0.06) / 0.54) * 3))]
        const m = lit[i] * 1.6
        toward(term, i, [f[0] * m, f[1] * m, f[2] * m], 0.8 * Math.sin((Math.PI * (d - 0.06)) / 0.54) * k)
      }
    }
  }

  return {
    region: 'map',
    snap: () => (snapped = true),
    draw(term, t, calm) {
      if (snapped || t >= dur) return false
      for (let i = 0; i < N; i++) water[i] = isFloor(term, i) || conducts(term, i) ? 1 : 0
      if (calm) {
        // One still splat, the bursts all at once, nothing moving.
        if (!still) {
          for (const [, amt] of BURSTS) splat(amt)
          still = D.slice()
        }
        D.set(still)
        paint(term, 1)
        return true
      }
      const step = dt(t)
      simT += step / pace
      while (burst < BURSTS.length && simT >= BURSTS[burst][0]) splat(BURSTS[burst++][1])
      advect(step / pace, simT)
      const p = t / dur
      paint(term, p > 0.7 ? ease((1 - p) / 0.3) : 1)
      return true
    },
  }
}

// ── Ash settles into a word ────────────────────────────────────────────────────────────
// From clocks/ashfall-ledger (ensureMask, the flakes' fall and sway, settling inside the mask in
// the lower part of the room, the 12% wash so the shape reads early, seedSettled for calm).

/** A small block font, five rows tall: only the letters the ash spells. */
const ASH_FONT: Record<string, string[]> = {
  I: ['####', ' ## ', ' ## ', ' ## ', '####'],
  R: ['##### ', '##  ##', '##### ', '## ## ', '##  ##'],
  K: ['##  ##', '## ## ', '####  ', '## ## ', '##  ##'],
  A: [' #### ', '##  ##', '######', '##  ##', '##  ##'],
  L: ['##    ', '##    ', '##    ', '##    ', '######'],
}

/** The cells of a word in the ash font: rows of '#' and ' '. */
export function ashMask(word: string): string[] {
  const rows = ['', '', '', '', '']
  ;[...word.toUpperCase()].forEach((ch, n) => {
    const g = ASH_FONT[ch]
    if (!g) throw new Error(`The ash font has no "${ch}"`)
    for (let r = 0; r < 5; r++) rows[r] += (n ? ' ' : '') + g[r]
  })
  return rows
}

/** Marks for settled ash, thin to thick. */
export const ASH_RAMP = ['·', '∴', '░', '▒', '▓']

/** The ash box for a word, outer edge included: centered on the map (columns 14-79, rows 2-27). */
export function ashBox(word: string): { x: number; y: number; w: number; h: number } {
  const w = ashMask(word)[0].length + 8
  const h = 13
  return { x: Math.max(0, 14 + Math.floor((66 - w) / 2)), y: Math.max(0, 2 + Math.floor((26 - h) / 2)), w, h }
}

export interface AshOpts {
  word?: string
  /** The box's top left cell; centered on the map by default. */
  x?: number
  y?: number
  pace?: number
  seed?: number
  /** Keep showing the finished word after the length (the lab closes it). */
  hold?: boolean
  title?: string
}

/**
 * Ash falls through a dark box and settles only inside the shape of a word, filling each letter
 * from the bottom up, so the word appears as heaped ash and is never drawn as letters. A faint wash
 * shows the shape from the start.
 */
export function ashWordFx(o: AshOpts = {}): CellFx {
  const pace = o.pace ?? 1
  const word = o.word ?? 'IRKALLA'
  const mask = ashMask(word)
  const wordW = mask[0].length
  const place = ashBox(word)
  const iw = place.w - 2
  const ih = place.h - 2
  const bx = o.x ?? place.x
  const by = o.y ?? place.y
  const ix = bx + 1
  const iy = by + 1
  // The word sits on the shelf, its five rows in the lower part of the box.
  const mx = 3
  const my = ih - 6
  const inMask = (x: number, y: number) => y >= my && y < my + 5 && x >= mx && x < mx + wordW && mask[y - my][x - mx] === '#'
  const density = new Float32Array(iw * ih)
  const cells: number[] = []
  for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) if (inMask(x, y)) cells.push(y * iw + x)
  const rnd = rng(o.seed ?? 1)
  const flakes = Array.from({ length: 120 }, () => ({ x: rnd() * iw, y: rnd() * ih, v: 3 + rnd() * 7, ph: rnd() * 6.28 }))
  const fill = 5.5 * pace
  const dur = fill + 2 * pace
  const dt = stepper()
  let snapped = false
  const ash = rgb(0xc8c2b8)
  const box = 0x5a5650

  const drawBox = (term: Term, full: boolean, falling: boolean, t: number) => {
    term.box(bx, by, iw + 2, ih + 2, box, o.title ?? 'Irkalla, the House of Dust')
    for (let y = 0; y < ih; y++) {
      for (let x = 0; x < iw; x++) {
        const k = y * iw + x
        const d = full ? 1 : density[k]
        if (inMask(x, y)) {
          if (d <= 0.02) {
            // The wash: the word's shape, faint, from the start.
            const w = 0.16
            term.put(ix + x, iy + y, '░', hex([ash[0] * 255 * w, ash[1] * 255 * w, ash[2] * 255 * w]), 0, F.UI)
          } else {
            const ch = ASH_RAMP[Math.min(ASH_RAMP.length - 1, Math.floor(d * ASH_RAMP.length - 1e-6))]
            const m = 0.45 + 0.5 * d
            term.put(ix + x, iy + y, ch, hex([ash[0] * 255 * m, ash[1] * 255 * m, ash[2] * 255 * (m + 0.03)]), 0, F.UI)
          }
        }
      }
    }
    // The shelf the ash collects on.
    for (let x = 0; x < iw; x++) term.put(ix + x, iy + ih - 1, '─', 0x2c2a28, 0, F.UI)
    if (!falling) return
    for (const f of flakes) {
      const x = Math.floor(f.x)
      const y = Math.floor(f.y)
      if (x < 0 || y < 0 || x >= iw || y >= ih - 1) continue
      const inside = inMask(x, y)
      const tw = 0.85 + 0.15 * Math.sin(t * 3 + f.ph)
      if (inside && (full || density[y * iw + x] > 0.02)) {
        // Passing through settled ash: it lights the heap for a moment instead of hiding it.
        const i = (iy + y) * COLS + ix + x
        for (let n = 0; n < 3; n++) term.color[i * 3 + n] = Math.min(1, term.color[i * 3 + n] * 1.3 * tw)
        continue
      }
      // Brighter inside the word than outside it, as in the clock.
      const c = inside ? 0.8 : 0.32
      term.put(ix + x, iy + y, '·', hex([230 * c * tw, 230 * c * tw, 236 * c * tw]), 0, F.UI)
    }
  }

  return {
    region: 'box',
    snap: () => (snapped = true),
    draw(term, t, calm) {
      if (!o.hold && t >= dur) return false
      // Calm, any key and the end of the fall: the word already settled, still.
      if (calm || snapped || t >= dur) {
        drawBox(term, true, false, 0)
        return true
      }
      const step = dt(t) / pace
      const inc = 0.3
      for (let n = 0; n < flakes.length; n++) {
        const f = flakes[n]
        const before = Math.floor(f.y)
        f.y += f.v * step
        f.x += Math.sin(f.y * 0.5 + n) * 1.1 * step
        if (f.x < 0) f.x += iw
        if (f.x >= iw) f.x -= iw
        const x = Math.floor(f.x)
        // Check each row the flake entered this frame, so a fast one can't skip a cell.
        for (let y = before + 1; y <= Math.floor(f.y); y++) {
          if (y < 0 || y >= ih) continue
          if (!inMask(x, y) || y < ih * 0.4) continue
          const k = y * iw + x
          if (density[k] >= 1) continue
          if (inMask(x, y + 1) && density[k + iw] < 1) continue
          density[k] = Math.min(1, density[k] + inc)
          f.y = -rnd() * 2
          f.x = rnd() * iw
          break
        }
        if (f.y >= ih) {
          f.y = -rnd() * 2
          f.x = rnd() * iw
        }
      }
      // Late in the fill the rest of the ash settles evenly, so the word always reads at the end.
      const late = smooth(fill * 0.6, fill, t)
      if (late > 0) for (const k of cells) density[k] = Math.max(density[k], Math.min(1, density[k] + late * step * 1.2))
      drawBox(term, t >= fill, true, t)
      return true
    },
  }
}

// ── A sign drawn in the sand ───────────────────────────────────────────────────────────
// From clocks/sand (the stroke font as polylines, ptAt's walk by arc length, advancePen depositing
// a groove with a lit lip toward the top-left light and grains along the stroke normal, then the
// 0.9 s smoothing band).

type Stroke = [number, number][]

const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number): Stroke =>
  Array.from({ length: n + 1 }, (_, k) => {
    const a = a0 + ((a1 - a0) * k) / n
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as [number, number]
  })

/** Signs as strokes in a unit box (x right, y down), for an unseen finger to draw. */
export const SAND_SIGNS: { id: string; label: string; strokes: Stroke[] }[] = [
  {
    id: 'dingir',
    label: 'the DINGIR star, the sign for a god',
    strokes: [[[0, 0.5], [1, 0.5]], [[0.5, 0], [0.5, 1]], [[0.15, 0.15], [0.85, 0.85]], [[0.85, 0.15], [0.15, 0.85]]],
  },
  {
    id: 'istar',
    label: "Ištar's eight-pointed star",
    strokes: [
      Array.from({ length: 17 }, (_, k) => {
        const a = -Math.PI / 2 + (k * Math.PI) / 8
        const r = k % 2 ? 0.2 : 0.5
        return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)] as [number, number]
      }),
    ],
  },
  {
    id: 'sin',
    label: 'the crescent of Sîn',
    strokes: [arc(0.5, 0.5, 0.45, 0.45, 1.1, Math.PI * 2 - 1.1, 18).concat(arc(0.66, 0.5, 0.4, 0.4, Math.PI * 2 - 1.47, 1.47, 14))],
  },
]

export interface SandOpts extends ClockFxOpts {
  /** A SAND_SIGNS id. */
  sign?: string
  /** Size in cells, [columns, rows]; SIGN_SIZES[0] by default. */
  size?: readonly [number, number]
}

/** Sign sizes in cells, largest first: each about square on screen (a row is twice as tall as a column is wide). */
export const SIGN_SIZES: readonly (readonly [number, number])[] = [
  [17, 9],
  [13, 7],
  [9, 5],
]

/**
 * An unseen finger draws a sign in the floor's sand near you: each cell it passes darkens into a
 * groove, the cell above and to the left catches the light as a lip, and grains are thrown aside.
 * After a moment a soft band sweeps across and smooths the floor flat again.
 */
export function sandSignFx(o: SandOpts): CellFx {
  const pace = o.pace ?? 1
  const sign = SAND_SIGNS.find(s => s.id === o.sign) ?? SAND_SIGNS[0]
  const write = 1.4 * pace
  const hold = 1 * pace
  const erase = 0.9 * pace
  const dur = write + hold + erase
  const [SIGN_W, SIGN_H] = o.size ?? SIGN_SIZES[0]
  const left = Math.round(o.cx) - Math.floor(SIGN_W / 2)
  const top = Math.round(o.cy) - Math.floor(SIGN_H / 2)
  const toCell = (p: [number, number]): [number, number] => [left + p[0] * (SIGN_W - 1), top + p[1] * (SIGN_H - 1)]
  // When the pen reaches each cell, and the grains it throws: walked once, up front.
  const when = new Float32Array(N).fill(Infinity)
  const grains: { t: number; x: number; y: number; nx: number; ny: number }[] = []
  const lengths = sign.strokes.map(s => {
    let L = 0
    for (let k = 1; k < s.length; k++) {
      const a = toCell(s[k - 1])
      const b = toCell(s[k])
      L += Math.hypot(b[0] - a[0], (b[1] - a[1]) * ROW_ASPECT)
    }
    return L
  })
  const total = lengths.reduce((a, b) => a + b, 0) || 1
  const rnd = rng(o.seed ?? 1)
  let done = 0
  let deposits = 0
  sign.strokes.forEach((s, si) => {
    const pts = s.map(toCell)
    // Deposit the stroke's exact start and end, and every half cell between.
    let along = 0
    const mark = (x: number, y: number, t: number) => {
      const i = Math.round(y) * COLS + Math.round(x)
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return
      if (t < when[i]) when[i] = t
    }
    let prev = pts[0]
    mark(prev[0], prev[1], (done / total) * write)
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1]
      const b = pts[k]
      const seg = Math.hypot(b[0] - a[0], (b[1] - a[1]) * ROW_ASPECT)
      const n = Math.max(1, Math.ceil(seg / 0.5))
      for (let m = 1; m <= n; m++) {
        const p: [number, number] = [a[0] + ((b[0] - a[0]) * m) / n, a[1] + ((b[1] - a[1]) * m) / n]
        const t = ((done + along + (seg * m) / n) / total) * write
        // Every cell between two deposits, so a stroke never has a gap.
        for (const [x, y] of lineCells(prev[0], prev[1], p[0], p[1])) mark(x, y, t)
        if (deposits++ % 4 === 0) {
          const ang = Math.atan2((b[1] - a[1]) * ROW_ASPECT, b[0] - a[0])
          const side = rnd() < 0.5 ? 1 : -1
          grains.push({ t, x: p[0], y: p[1], nx: -Math.sin(ang) * side, ny: (Math.cos(ang) * side) / ROW_ASPECT })
        }
        prev = p
      }
      along += seg
    }
    done += lengths[si]
  })
  const groove = rgb(0x604426)
  const lip = rgb(0xf5e7c8)
  const lit = new Float32Array(N)
  let thrown = 0
  let snapped = false

  const paint = (term: Term, t: number, calm: boolean) => {
    floorLight(term, lit)
    const e = calm ? 0 : clamp01((t - write - hold) / erase)
    const fade = 1 - Math.min(1, e * 1.15)
    const bandX = left - 0.4 * SIGN_W + e * 1.4 * SIGN_W
    for (let y = top - 1; y <= top + SIGN_H; y++) {
      for (let x = left - 1; x <= left + SIGN_W; x++) {
        if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue
        const i = y * COLS + x
        if (!isFloor(term, i)) continue
        const behind = e > 0 && x < bandX
        if (!behind && fade > 0) {
          if (when[i] <= t) toward(term, i, [groove[0] * 0.45 * lit[i], groove[1] * 0.45 * lit[i], groove[2] * 0.45 * lit[i]], 0.95 * fade)
          else {
            // The lip: this cell is up and to the left of a groove (the light comes from the top left).
            const below = y + 1 < ROWS && x + 1 < COLS ? when[i + COLS + 1] : Infinity
            if (below <= t) toward(term, i, [lip[0] * lit[i] * 1.9, lip[1] * lit[i] * 1.9, lip[2] * lit[i] * 1.9], 0.9 * fade)
          }
        }
        if (e > 0 && e < 1) {
          const band = 1 - Math.abs(x - bandX) / (0.25 * SIGN_W)
          if (band > 0) toward(term, i, [lip[0] * lit[i] * 1.3, lip[1] * lit[i] * 1.3, lip[2] * lit[i] * 1.3], 0.4 * band)
        }
      }
    }
  }

  return {
    region: 'map',
    snap: () => (snapped = true),
    draw(term, t, calm) {
      if (snapped || t >= dur) return false
      if (calm) {
        // The finished sign at once, no grains and no band.
        paint(term, write, true)
        return true
      }
      paint(term, t, false)
      if (o.emit) {
        while (thrown < grains.length && grains[thrown].t <= t) {
          const g = grains[thrown++]
          const i = Math.round(g.y) * COLS + Math.round(g.x)
          if (i < 0 || i >= N || !isFloor(term, i)) continue
          const s = 1.2 + rnd() * 1.2
          o.emit(g.x, g.y, { glyph: '·', color: 0xfaeed2, life: 0.5 + rnd() * 0.3, vx: g.nx * s, vy: g.ny * s, z: 1.2, scale: 0.55 })
        }
      }
      return true
    },
  }
}

// ── The old line sheds its letters ─────────────────────────────────────────────────────
// From clocks/letterfall (dropOut: the old phrase falls under gravity, staggered from the edges;
// depositSediment: every other letter is left on the floor; the new phrase is readable at once) and
// clocks/letterfall-ephemeris (one letter shed to the sediment at a time).

/** The heap of fallen letters, kept between lines (oldest first). */
const SEDIMENT: { x: number; y: number; ch: string }[] = []
const SEDIMENT_MAX = 20

/** Empties the heap (the lab's Reset, and tests). */
export function clearSediment(): void {
  SEDIMENT.length = 0
}

/** The heap as it lies now. */
export const sediment = (): readonly { x: number; y: number; ch: string }[] => SEDIMENT

/** How fast the shed letters gather speed upward, rows a second squared (the title sheet's fall, reversed). */
export const SHED_FALL = 26
/** A rising letter stays a letter only until it rises past this row (a little above the message line). */
export const SHED_LETTER_ROW = MSG_ROWS[0] - 0.6
/** The rows the kept letters settle on: the status line and the key hints, at the head of the screen. */
const SHED_SETTLE = [STATUS_ROW, HINT_ROW] as const

export interface ShedOpts {
  /** Optional instance-owned heap; the original lab retains its shared default. */
  sediment?: { x: number; y: number; ch: string }[]
  /** The message rows as they were drawn before the new line (MSG_ROWS, at the foot of the screen). */
  old: string[]
  color?: number
  pace?: number
  seed?: number
  emit?: Emit
}

/**
 * The new message is shown at once; the old one rises away like ash. Each old letter lifts off the
 * line at the foot of the screen, the outer letters first, turns to dust as it leaves the message
 * rows and drifts up through the map as a mark, and every other one settles as a dim letter on a
 * blank cell of the status rows at the head: a small heap of words come loose.
 */
export function shedLineFx(o: ShedOpts): CellFx {
  const heap = o.sediment ?? SEDIMENT
  const pace = o.pace ?? 1
  const rnd = rng(o.seed ?? 1)
  const [cr, cg, cb] = rgb(o.color ?? 0xd8e6d4)
  const letters: { x: number; y: number; ch: string }[] = []
  o.old.slice(0, 2).forEach((row, r) => [...row].forEach((ch, x) => ch !== ' ' && CHARSET.includes(ch) && letters.push({ x, y: MSG_ROWS[r], ch })))
  const n = letters.length
  const drops = letters.map((l, k) => {
    const speed = 3 + rnd() * 4
    const a = ((72 + rnd() * 36) * Math.PI) / 180
    // Across, a column is half as tall as a row: double it so the angle holds on screen.
    const vx = 2 * speed * Math.cos(a)
    // Upward (rows count down the screen), gathering speed as it goes.
    const up = speed * Math.sin(a)
    const vy = -up
    const delay = 0.04 * Math.min(k, n - 1 - k) * pace
    // When it leaves the message rows: up t + rise t^2 / 2 = how far it has to go.
    const reach = (d: number) => (-up + Math.sqrt(up * up + 2 * SHED_FALL * Math.max(0, d))) / SHED_FALL
    const out = reach(l.y - SHED_LETTER_ROW)
    // Where it comes to the status rows, roughly (the renderer slows sideways drift a little).
    const land = reach(l.y - SHED_SETTLE[1])
    return { ...l, vx, vy, delay, out, landX: Math.round(l.x + vx * land * 0.8), landAt: delay + land, spin: (rnd() - 0.5), keep: k % 2 === 0 }
  })
  const last = Math.max(0, ...drops.map(d => d.landAt))
  const dur = last + 1.6 * pace
  const life = 1.5
  let thrown = 0
  const order = drops.map((_, k) => k).sort((a, b) => drops[a].delay - drops[b].delay)
  let settled = 0
  const settleOrder = drops.map((_, k) => k).filter(k => drops[k].keep).sort((a, b) => drops[a].landAt - drops[b].landAt)
  let snapped = false

  const blank = (term: Term, x: number, y: number) => {
    const i = y * COLS + x
    return term.glyph[i] === 0 || CHARSET[term.glyph[i]] === ' '
  }

  return {
    region: 'message',
    snap: () => (snapped = true),
    draw(term, t, calm) {
      // Calm: a plain swap.
      if (calm || snapped || t >= dur) return false
      while (o.emit && thrown < order.length && drops[order[thrown]].delay <= t) {
        const d = drops[order[thrown++]]
        const base = { vx: d.vx, spin: d.spin, fall: -SHED_FALL, z: 1.4 }
        // A letter while it is in the message rows, then a mark for the rest of the fall.
        if (d.out > 0) o.emit(d.x, d.y, { ...base, glyph: d.ch, color: hex([cr * 255, cg * 255, cb * 255]), life: d.out, vy: d.vy, scale: 0.9 })
        o.emit(d.x, d.y, {
          ...base,
          glyph: rnd() < 0.6 ? '·' : '∴',
          color: 0xb8a890,
          life: life - d.out,
          delay: d.out,
          ox: d.vx * d.out * 0.92,
          oy: d.vy * d.out - (SHED_FALL * d.out * d.out) / 2,
          vx: d.vx * 0.985 ** (60 * d.out),
          vy: d.vy - SHED_FALL * d.out,
          scale: 0.7,
        })
      }
      // Every other letter joins the heap on the status rows once it has risen that far.
      while (settled < settleOrder.length && drops[settleOrder[settled]].landAt <= t) {
        const d = drops[settleOrder[settled++]]
        for (let off = 0; off < 7; off++) {
          const xs = [d.landX + off, d.landX - off]
          const spot = xs.map(x => Math.max(0, Math.min(COLS - 1, x))).find(x => SHED_SETTLE.some(y => blank(term, x, y) && !heap.some(s => s.x === x && s.y === y)))
          if (spot === undefined) continue
          const [r1, r2] = SHED_SETTLE
          const y = blank(term, spot, r2) && !heap.some(s => s.x === spot && s.y === r2) ? r2 : r1
          heap.push({ x: spot, y, ch: d.ch })
          while (heap.length > SEDIMENT_MAX) heap.shift()
          break
        }
      }
      const fade = t > dur - 0.5 * pace ? (dur - t) / (0.5 * pace) : 1
      heap.forEach((s, k) => {
        if (!blank(term, s.x, s.y)) return
        const m = (0.28 + 0.1 * hash1(k * 7.1 + s.x)) * fade
        term.put(s.x, s.y, s.ch, hex([200 * m, 160 * m, 120 * m]), 0, F.UI)
      })
      return true
    },
  }
}
