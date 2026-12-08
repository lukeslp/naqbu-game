/**
 * Spells of the gods: Gula's healing bloom, the flare and the gaze of Šamaš, the ward of
 * Asalluhi, Marduk's storm winds and Ištar's starfall. Floor and wall letters only (see spells.ts).
 */
import type { Term } from '../core/term'
import { type CellFx, ease, mutable } from './layer'
import {
  type SpellFrame,
  type SpellInfo,
  type SpellOpts,
  ROW_ASPECT,
  angle,
  at,
  blend,
  dirGlyph,
  eachNear,
  envelope,
  h2,
  isFloor,
  isWall,
  paintCell,
  rng,
  spellFx,
} from './spells'

type RGB = [number, number, number]
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const mix = (a: readonly number[], b: readonly number[], k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const WHITE: RGB = [1, 1, 1]
const TAU = Math.PI * 2

/** Paints cell i with color c scaled by k. */
const put = (term: Term, i: number, ch: string, c: readonly number[], k: number) => paintCell(term, i, ch, c[0] * k, c[1] * k, c[2] * k)

// ── Healing bloom ──────────────────────────────────────────────────────────────────────

/** Gula's healing bloom: flowers open in the floor from the middle outward, then close. */
export function bloomFx(o: SpellOpts): CellFx {
  const OPEN = ['·', '✢', '✣', '✤', '✥']
  const ROSE: RGB = [1, 0.66, 0.8]
  const paint = (term: Term, f: SpellFrame) => {
    const env = f.calm ? 1 : envelope(f.p, 0.1, 0.3)
    const sites = f.strong ? 0.32 : 0.18
    eachNear(term, f.cx, f.cy, f.R, (i, d) => {
      const edge = 1 - d / (f.R + 1)
      if (isWall(term, i)) {
        blend(term, i, f.tint, 0.18 * env * edge)
        return
      }
      const hh = h2(i, f.seed)
      if (hh < sites) {
        let stage = 1
        if (!f.calm) {
          const start = (d / f.R) * 0.35 + (hh / sites) * 0.15
          stage = clamp01((f.p - start) / 0.2) * (1 - clamp01((f.p - 0.72) / 0.25))
        }
        if (stage > 0) {
          const c = h2(i, f.seed + 2) < 0.3 ? ROSE : mix(f.tint, WHITE, 0.25)
          put(term, i, OPEN[Math.min(4, Math.floor(stage * 4.99))], c, (0.6 + 0.45 * stage) * f.gain)
          return
        }
      }
      blend(term, i, f.tint, 0.22 * env * edge)
    })
  }
  return spellFx(o, { color: 0x7fe08a, radius: 9, seconds: 2.2 }, paint, paint)
}

// ── Šamaš flare ────────────────────────────────────────────────────────────────────────

/** The sun god's flare: rays of line letters spread from the target, turn slowly and fade. */
export function flareFx(o: SpellOpts): CellFx {
  return spellFx(o, { color: 0xffd060, radius: 11, seconds: 1.6 }, (term, f) => {
    const N = f.strong ? 12 : 8
    const L = f.R * ease(Math.min(1, f.p / 0.35))
    const env = envelope(f.p, 0.05, 0.45)
    const rot = f.t * 0.35 + f.seed
    const hot = mix(f.tint, WHITE, 0.3)
    eachNear(term, f.cx, f.cy, L, (i, d) => {
      const a = angle(i, f.cx, f.cy)
      const ray = Math.pow(0.5 + 0.5 * Math.cos(N * (a - rot)), 10)
      const fall = 1 - d / (L + 1)
      if (d < 2.6 && isFloor(term, i)) {
        // A small corona right around the middle.
        put(term, i, '*', hot, (0.7 + 0.4 * fall) * env * f.gain)
        return
      }
      if (ray > 0.45 && isFloor(term, i)) {
        put(term, i, dirGlyph(Math.cos(a), Math.sin(a)), hot, (0.55 + 0.6 * ray * fall) * env * f.gain)
        return
      }
      blend(term, i, f.tint, (0.2 * fall + 0.55 * ray * fall) * env, 1.1)
    })
  })
}

// ── Gaze of Šamaš ──────────────────────────────────────────────────────────────────────

/**
 * The gaze of Šamaš: a ripple runs out across the whole map from the target and lights up the
 * walls it passes, so the shape of the place shows for a moment.
 */
export function gazeFx(o: SpellOpts): CellFx {
  return spellFx(o, { color: 0xffe090, radius: 44, seconds: 2.0 }, (term, f) => {
    const lags = f.strong ? [0, 0.22] : [0]
    const fade = 1 - ease(clamp01((f.p - 0.75) / 0.25))
    eachNear(term, f.cx, f.cy, f.R, (i, d) => {
      let band = 0
      let glow = 0
      for (const lag of lags) {
        const pr = clamp01((f.p - lag) / (0.85 - lag))
        if (pr <= 0) continue
        const r = f.R * Math.pow(pr, 0.85)
        const b = Math.abs(d - r)
        if (b < 1.4 && pr < 1) band = Math.max(band, 1 - b / 1.4)
        if (d < r) glow = Math.max(glow, Math.exp(-(r - d) / 7))
      }
      if (isWall(term, i)) {
        const k = Math.max(band, glow * 0.8) * fade
        if (k > 0.02) blend(term, i, f.tint, 0.85 * k, 1.2 * f.gain)
      } else if (band > 0) blend(term, i, f.tint, 0.6 * band * fade, f.gain)
    })
  })
}

// ── Ward of Asalluhi ───────────────────────────────────────────────────────────────────

/**
 * The ward circle of Asalluhi: a circle is drawn around the target from the top, clockwise, and
 * marked with signs; it holds with a slow glow and fades at the end.
 */
export function wardFx(o: SpellOpts): CellFx {
  // The signs: the eight-pointed star that marks a god's name in cuneiform, and a diamond.
  const SIGNS = ['✷', '◈']
  const paint = (term: Term, f: SpellFrame) => {
    const drawn = f.calm ? 1 : ease(clamp01(f.p / 0.3))
    const fade = f.calm ? 1 : 1 - ease(clamp01((f.p - 0.78) / 0.22))
    // A slow glow while it holds: under one cycle a second.
    const pulse = f.calm ? 1 : 0.85 + 0.15 * Math.sin(f.t * Math.PI * 1.6)
    const bright = mix(f.tint, WHITE, 0.3)
    const ry = Math.max(1, Math.round(f.R / ROW_ASPECT))
    const rx = ry * ROW_ASPECT
    // Inside: a faint tint.
    eachNear(term, f.cx, f.cy, rx - 1, (i, d) => {
      if (d < rx - 1.2) blend(term, i, f.tint, 0.12 * fade * drawn)
    })
    // The circle, one cell thick: walk around it from the top, clockwise, as far as it is drawn.
    // Its height is a whole number of rows, so the top and bottom sit flat instead of poking out.
    const steps = Math.ceil(rx * 16)
    let last = -1
    for (let s = 0; s <= steps; s++) {
      const u = s / steps
      if (u > drawn) break
      const th = -Math.PI / 2 + u * TAU
      const i = at(Math.round(f.cx + Math.cos(th) * rx), Math.round(f.cy + Math.sin(th) * ry))
      if (i < 0 || i === last || !mutable(term, i)) continue
      last = i
      if (fade > 0.35) put(term, i, dirGlyph(-Math.sin(th), Math.cos(th)), bright, 0.85 * pulse * fade * f.gain)
      else blend(term, i, f.tint, fade * 2)
    }
    // The signs, one by one once the circle is closed.
    const N = f.strong ? 12 : 8
    for (let k = 0; k < N; k++) {
      if (!f.calm && f.p < 0.3 + (0.15 * k) / N) continue
      const th = -Math.PI / 2 + (k / N) * TAU
      const i = at(Math.round(f.cx + Math.cos(th) * rx), Math.round(f.cy + Math.sin(th) * ry))
      if (i < 0 || !mutable(term, i) || fade <= 0.35) continue
      put(term, i, SIGNS[k % SIGNS.length], bright, 1.1 * pulse * fade * f.gain)
    }
  }
  return spellFx(o, { color: 0xbfe0ff, radius: 7, seconds: 3 }, paint, paint)
}

// ── Marduk's storm ─────────────────────────────────────────────────────────────────────

/** Marduk's storm winds (the Imhullu): streaks of wind circle the target, faster near the middle, then die down. */
export function stormFx(o: SpellOpts): CellFx {
  return spellFx(o, { color: 0xb0c8f0, radius: 12, seconds: 2.4 }, (term, f) => {
    const env = envelope(f.p, 0.2, 0.35)
    const thr = f.strong ? 0.6 : 0.78
    const K = 3
    eachNear(term, f.cx, f.cy, f.R, (i, d) => {
      if (d < 1.5) return
      const a = angle(i, f.cx, f.cy)
      const ring = Math.floor(d / 1.6)
      const w = 4.5 / (1 + d * 0.12)
      const v = Math.cos(K * (a - w * f.t) + ring * 1.7 + f.seed)
      const edge = 1 - d / f.R
      if (v > thr && isFloor(term, i) && env > 0.15) {
        // A streak along the wind, leaning a little inward so the whole thing reads as a spiral.
        const ta = a + Math.PI / 2 + 0.35
        put(term, i, dirGlyph(Math.cos(ta), Math.sin(ta)), f.tint, (0.55 + 0.45 * ((v - thr) / (1 - thr))) * env * f.gain)
      } else blend(term, i, f.tint, 0.12 * env * edge)
    })
  })
}

// ── Ištar's starfall ───────────────────────────────────────────────────────────────────

/** Ištar's starfall: stars drop onto the floor around the target, flare as eight-pointed stars and fade. */
export function starfallFx(o: SpellOpts): CellFx {
  const r = rng((o.seed ?? 1) + 0.5)
  const stars = Array.from({ length: o.strong ? 14 : 8 }, () => ({ ang: r() * TAU, rad: Math.sqrt(r()), t0: r() * 0.45, drop: 3 + Math.floor(r() * 3) }))
  return spellFx(o, { color: 0xfff0c8, radius: 8, seconds: 2.4 }, (term, f) => {
    const fall = 0.28
    for (const s of stars) {
      const x = Math.round(f.cx + Math.cos(s.ang) * s.rad * f.R)
      const y = Math.round(f.cy + (Math.sin(s.ang) * s.rad * f.R) / ROW_ASPECT)
      const u = f.t - s.t0 * f.dur
      if (u < 0) continue
      if (u < fall) {
        // Falling: the star and a short trail above the spot it lands on.
        const yy = Math.round(y - s.drop * (1 - u / fall))
        const head = at(x, yy)
        const tail = at(x, yy - 1)
        if (head >= 0 && mutable(term, head)) put(term, head, '✦', f.tint, 0.95 * f.gain)
        if (tail >= 0 && mutable(term, tail)) put(term, tail, '·', f.tint, 0.5)
        continue
      }
      const v = u - fall
      if (v >= 1) continue
      const land = at(x, y)
      if (land < 0 || !mutable(term, land)) continue
      const ch = v < 0.15 ? '✷' : v < 0.45 ? '✦' : v < 0.8 ? '✧' : '·'
      put(term, land, ch, f.tint, (v < 0.15 ? 1.2 : 1 - v * 0.6) * f.gain)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = at(x + dx, y + dy)
        if (n >= 0 && mutable(term, n)) blend(term, n, f.tint, 0.35 * (1 - v))
      }
    }
  })
}

export const DIVINE_SPELLS: SpellInfo[] = [
  { label: 'Healing bloom (Gula)', note: 'Flowers open in the floor around the target and close again.', make: bloomFx },
  { label: 'Šamaš flare', note: 'Rays of the sun god spread from the target, turn a little and fade.', make: flareFx, aim: 'monster' },
  { label: 'Gaze of Šamaš', note: 'A ripple runs out across the map and lights up the walls it passes, so the shape of the place shows for a moment.', make: gazeFx },
  { label: 'Ward of Asalluhi', note: "A ward circle is drawn around the target and marked with the gods' star sign, then holds for a few seconds.", make: wardFx },
  { label: "Marduk's storm", note: "Marduk's winds circle the target in streaks, fastest near the middle, then die down.", make: stormFx, aim: 'spot' },
  { label: "Ištar's starfall", note: 'Stars drop onto the floor around the target and fade out.', make: starfallFx, aim: 'spot' },
]
