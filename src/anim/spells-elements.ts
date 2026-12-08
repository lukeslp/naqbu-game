/**
 * Spells of the elements: Girra's fire, frost, Adad's lightning, a poison cloud, acid and
 * Tiamat's flood. Like every spell they only redraw floor and wall letters (see spells.ts), so a
 * monster, item, door, the stairs or the player always reads as itself.
 */
import type { Term } from '../core/term'
import { type CellFx, ease, hash1, mutable } from './layer'
import {
  type SpellFrame,
  type SpellInfo,
  type SpellOpts,
  ROW_ASPECT,
  at,
  blend,
  cellX,
  cellY,
  eachNear,
  envelope,
  h2,
  isWall,
  lineCells,
  paintCell,
  rng,
  spellFx,
  vnoise,
} from './spells'

type RGB = [number, number, number]
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const mix = (a: readonly number[], b: readonly number[], k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const WHITE: RGB = [1, 1, 1]

/** A per-cell clock tick at `hz`, offset per cell so neighbors never change in step. */
const tick = (i: number, t: number, hz: number) => Math.floor(t * hz + hash1(i * 3.7) * hz)

// ── Fire trail ─────────────────────────────────────────────────────────────────────────

/**
 * Girra's fire runs along the floor from the caster to the target, burns for a moment and cools
 * to embers. The reach sets how wide the trail is.
 */
export function fireTrailFx(o: SpellOpts): CellFx {
  let plan: { cell: number[]; t0: number[]; heat: number[] } | null = null
  const build = (f: SpellFrame) => {
    const path = lineCells(f.fromX, f.fromY, f.cx, f.cy)
    const best = new Map<number, [number, number]>()
    const reach = Math.ceil(f.R)
    const run = 0.35 * f.dur
    path.forEach(([x, y], n) => {
      if (n === 0 && path.length > 1) return
      const t0 = (n / Math.max(1, path.length - 1)) * run
      for (let dy = -Math.ceil(reach / ROW_ASPECT); dy <= Math.ceil(reach / ROW_ASPECT); dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const d = Math.hypot(dx, dy * ROW_ASPECT)
          if (d > f.R) continue
          const i = at(x + dx, y + dy)
          if (i < 0) continue
          const t = t0 + d * 0.05
          const heat = d === 0 ? 1 : 0.8 - 0.4 * (d / (f.R + 0.01))
          const had = best.get(i)
          if (!had) best.set(i, [t, heat])
          else best.set(i, [Math.min(had[0], t), Math.max(had[1], heat)])
        }
      }
    })
    const out = { cell: [] as number[], t0: [] as number[], heat: [] as number[] }
    for (const [i, [t, h]] of best) {
      out.cell.push(i)
      out.t0.push(t)
      out.heat.push(h)
    }
    return out
  }
  return spellFx(o, { color: 0xff8a30, radius: 1.5, seconds: 1.6 }, (term, f) => {
    plan ??= build(f)
    const burn = 0.45 * f.dur
    const ember: RGB = [f.tint[0] * 0.6, f.tint[1] * 0.22, f.tint[2] * 0.15]
    const hot = mix(f.tint, [1, 0.95, 0.6], 0.6)
    for (let k = 0; k < plan.cell.length; k++) {
      const i = plan.cell[k]
      if (!mutable(term, i)) continue
      const s = f.t - plan.t0[k]
      if (s < 0) continue
      const heat = (s < 0.08 ? s / 0.08 : Math.max(0, 1 - (s - 0.08) / burn)) * plan.heat[k]
      if (heat <= 0.02) continue
      const col = heat < 0.5 ? mix(ember, f.tint, heat / 0.5) : mix(f.tint, hot, (heat - 0.5) / 0.5)
      const glow = Math.min(1.3, 0.75 + 0.35 * heat * f.gain)
      if (isWall(term, i)) {
        // Walls beside the trail glow; they never catch.
        blend(term, i, col, heat * 0.6, glow)
        continue
      }
      const pick = h2(i, tick(i, f.t, 7) + f.seed)
      let ch: string
      if (heat > 0.72) ch = pick < 0.5 ? '^' : pick < 0.8 ? '*' : '✶'
      else if (heat > 0.42) ch = pick < 0.6 ? '^' : '"'
      else if (heat > 0.18) ch = pick < 0.5 ? '.' : '·'
      else {
        blend(term, i, col, heat * 3)
        continue
      }
      paintCell(term, i, ch, col[0] * glow, col[1] * glow, col[2] * glow)
    }
  })
}

// ── Frost ──────────────────────────────────────────────────────────────────────────────

/** Frost creeps out over the floor in crystals and rimes the walls, holds, then melts. */
export function frostFx(o: SpellOpts): CellFx {
  const CRYSTALS = ['*', '✻', '✼', '✽']
  const paint = (term: Term, f: SpellFrame) => {
    const grow = f.calm ? 0.85 : ease(Math.min(1, f.p / 0.55))
    const melt = f.calm || f.p < 0.7 ? 1 : 1 - ease((f.p - 0.7) / 0.3)
    const r = f.R * grow
    const ice = mix(f.tint, WHITE, 0.45)
    const density = f.strong ? 0.5 : 0.28
    eachNear(term, f.cx, f.cy, f.R + 1, (i, d) => {
      if (d > r + 0.5) return
      const fz = clamp01((r - d) / 2.5 + 0.25) * melt
      if (fz <= 0.02) return
      if (isWall(term, i)) {
        blend(term, i, ice, 0.55 * fz, f.gain)
        return
      }
      const hh = h2(i, f.seed)
      if (hh < density) {
        // A crystal; as it melts it shrinks to a drop.
        const ch = fz > 0.45 ? CRYSTALS[Math.floor(h2(i, f.seed + 1) * CRYSTALS.length)] : '·'
        const k = (0.7 + 0.35 * fz) * f.gain
        paintCell(term, i, ch, ice[0] * k, ice[1] * k, ice[2] * k)
      } else if (!f.calm && grow < 1 && Math.abs(d - r) < 1 && hh < 0.7) {
        // The creeping edge glitters.
        paintCell(term, i, '✧', ice[0] * f.gain, ice[1] * f.gain, ice[2] * f.gain)
      } else blend(term, i, f.tint, 0.4 * fz)
    })
  }
  return spellFx(o, { color: 0x9fd8ff, radius: 11, seconds: 2.2 }, paint, paint)
}

// ── Lightning ──────────────────────────────────────────────────────────────────────────

type Bolt = { cell: number; ch: string; n: number }[]

/** A jagged path from (x0, y0) to (x1, y1) as cells with line letters that follow each step. */
function zigzag(x0: number, y0: number, x1: number, y1: number, jag: number, rand: () => number): Bolt {
  const vx = x1 - x0
  const vy = (y1 - y0) * ROW_ASPECT
  const len = Math.hypot(vx, vy) || 1
  const px = -vy / len
  const py = vx / len
  const segs = Math.max(2, Math.round(len / 5))
  const pts: [number, number][] = [[x0, y0]]
  for (let k = 1; k < segs; k++) {
    const s = k / segs
    const off = (rand() * 2 - 1) * jag
    pts.push([Math.round(x0 + vx * s + px * off), Math.round(y0 + (vy * s + py * off) / ROW_ASPECT)])
  }
  pts.push([x1, y1])
  const cells: [number, number][] = []
  for (let k = 0; k + 1 < pts.length; k++) {
    const seg = lineCells(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1])
    for (let j = k ? 1 : 0; j < seg.length; j++) cells.push(seg[j])
  }
  const out: Bolt = []
  cells.forEach(([x, y], n) => {
    const [nx, ny] = cells[Math.min(cells.length - 1, n + 1)]
    const [qx, qy] = cells[Math.max(0, n - 1)]
    const dx = n + 1 < cells.length ? nx - x : x - qx
    const dy = n + 1 < cells.length ? ny - y : y - qy
    const ch = dy === 0 ? '─' : dx === 0 ? '│' : dx * dy > 0 ? '\\' : '/'
    const i = at(x, y)
    if (i >= 0) out.push({ cell: i, ch, n: n / Math.max(1, cells.length - 1) })
  })
  return out
}

/**
 * Adad's lightning: a zigzag bolt from the caster to the target, drawn in the floor and wall
 * letters it crosses. It strikes twice (a thin line, well under three flashes a second) and
 * leaves a fading afterglow.
 */
export function lightningFx(o: SpellOpts): CellFx {
  let bolts: Bolt[] | null = null
  return spellFx(o, { color: 0x9fc8ff, radius: 2, seconds: 1.0 }, (term, f) => {
    if (!bolts) {
      const r = rng(f.seed)
      bolts = [zigzag(f.fromX, f.fromY, f.cx, f.cy, 1 + f.R * 0.6, r), zigzag(f.fromX, f.fromY, f.cx, f.cy, 1 + f.R * 0.6, r)]
      if (f.strong) {
        // A fork off the second bolt.
        const from = bolts[1][Math.floor(bolts[1].length * (0.35 + r() * 0.3))]
        if (from) {
          const x = cellX(from.cell)
          const y = cellY(from.cell)
          bolts.push(zigzag(x, y, x + Math.round((r() * 2 - 1) * 6), y + Math.round((r() * 2 - 1) * 3), 1, r))
        }
      }
    }
    const strikes = [0.04 * f.dur, 0.38 * f.dur]
    const hot = mix(f.tint, WHITE, 0.55)
    const draw = (bolt: Bolt, s: number, fadeTo: number) => {
      if (s < 0) return
      // Lights up from caster to target over 40 ms, then dims to an afterglow.
      const reach = s / 0.04
      const peak = Math.exp(-s / 0.09)
      const glow = Math.max(peak, 0.28 * (1 - clamp01((s - 0.1) / Math.max(0.05, fadeTo - 0.1))))
      if (glow < 0.06) return
      for (const b of bolt) {
        if (b.n > reach || !mutable(term, b.cell)) continue
        const k = (0.35 + glow * 1.05) * (peak > 0.3 ? f.gain : 1)
        const c = mix(f.tint, hot, glow)
        paintCell(term, b.cell, glow > 0.12 ? b.ch : '·', c[0] * k, c[1] * k, c[2] * k)
      }
    }
    draw(bolts[0], f.t - strikes[0], strikes[1] - strikes[0])
    for (let b = 1; b < bolts.length; b++) draw(bolts[b], f.t - strikes[1], f.dur - strikes[1])
    // Sparks around the spot it hits, at each strike.
    for (const s0 of strikes) {
      const s = f.t - s0 - 0.04
      if (s < 0 || s > 0.16) continue
      const k = (1 - s / 0.16) * f.gain
      eachNear(term, f.cx, f.cy, 2.6, (i, d) => {
        if (d < 0.5 || isWall(term, i) || h2(i, f.seed + s0) > 0.55) return
        paintCell(term, i, '*', hot[0] * k, hot[1] * k, hot[2] * k)
      })
    }
  })
}

// ── Poison cloud ───────────────────────────────────────────────────────────────────────

/** A green cloud rolls over the floor, drifting slowly, and thins away. */
export function poisonFx(o: SpellOpts): CellFx {
  const paint = (term: Term, f: SpellFrame) => {
    // Shading blocks change at most eight times a second.
    const t8 = f.calm ? 0 : Math.floor(f.t * 8) / 8
    const env = f.calm ? 0.85 : envelope(f.p, 0.25, 0.4)
    const spread = f.calm ? 1 : 0.4 + 0.6 * ease(Math.min(1, f.p / 0.4))
    const R = f.R * spread
    const thick = f.strong ? 0.72 : 0.92
    eachNear(term, f.cx, f.cy, R, (i, d) => {
      const n = vnoise(cellX(i) * 0.3 + t8 * 0.6, cellY(i) * 0.6 - t8 * 0.25, f.seed)
      const dens = ((1 - d / R) * 0.9 + n * 0.7 - 0.3) * env
      if (dens <= 0.05) return
      if (isWall(term, i)) {
        blend(term, i, f.tint, Math.min(0.5, dens * 0.6))
        return
      }
      const ch = dens > thick ? '▒' : dens > 0.5 ? '░' : dens > 0.3 ? '∿' : ''
      if (!ch) {
        blend(term, i, f.tint, dens * 0.8)
        return
      }
      const k = Math.min(1, (0.4 + 0.45 * dens) * f.gain)
      paintCell(term, i, ch, f.tint[0] * k, f.tint[1] * k, f.tint[2] * k)
    })
  }
  return spellFx(o, { color: 0x8fd04a, radius: 9, seconds: 3 }, paint, paint)
}

// ── Acid ───────────────────────────────────────────────────────────────────────────────

/** Acid bubbles and pops in the floor and etches the walls nearby for a moment. */
export function acidFx(o: SpellOpts): CellFx {
  const BUBBLE = ['·', '•', '◌', '○', '∴']
  return spellFx(o, { color: 0xc8f040, radius: 6, seconds: 2.2 }, (term, f) => {
    const env = envelope(f.p, 0.12, 0.3)
    const r = f.R * ease(Math.min(1, f.p / 0.25))
    const sites = f.strong ? 0.38 : 0.22
    eachNear(term, f.cx, f.cy, r, (i, d) => {
      const edge = 1 - d / (f.R + 1)
      if (isWall(term, i)) {
        // The wall letter hisses to a shade now and then.
        if (h2(i, tick(i, f.t, 5) + f.seed) < 0.25 * env) {
          const k = 0.55 * f.gain
          paintCell(term, i, '▒', f.tint[0] * k, f.tint[1] * k, f.tint[2] * k)
        } else blend(term, i, f.tint, 0.4 * env * edge)
        return
      }
      const hh = h2(i, f.seed)
      if (hh < sites && env > 0.25) {
        // A bubble grows, pops and starts again, each on its own clock (under eight steps a second).
        const period = 0.7 + h2(i, f.seed + 3) * 0.5
        const u = (((f.t + hh * 7) / period) % 1 + 1) % 1
        const k = (0.55 + 0.4 * u) * env * f.gain
        paintCell(term, i, BUBBLE[Math.min(4, Math.floor(u * 5))], f.tint[0] * k, f.tint[1] * k, f.tint[2] * k)
        return
      }
      blend(term, i, f.tint, 0.3 * env * edge)
    })
  })
}

// ── Flood ──────────────────────────────────────────────────────────────────────────────

/** Tiamat's flood: salt water spreads over the floor in slow waves, laps at the walls and drains. */
export function floodFx(o: SpellOpts): CellFx {
  return spellFx(o, { color: 0x3fa8d8, radius: 14, seconds: 2.8 }, (term, f) => {
    const r = f.R * ease(Math.min(1, f.p / 0.45))
    const drain = f.p < 0.65 ? 1 : 1 - ease((f.p - 0.65) / 0.35)
    const limit = Math.min(r, f.R * drain)
    const foam = mix(f.tint, WHITE, 0.35)
    eachNear(term, f.cx, f.cy, r, (i, d) => {
      if (d > limit) {
        // Damp floor where the water has already gone.
        blend(term, i, f.tint, 0.22 * drain)
        return
      }
      const wet = clamp01((limit - d) / 2)
      if (isWall(term, i)) {
        blend(term, i, f.tint, 0.35 * wet)
        return
      }
      const w = Math.sin(d * 0.9 - f.t * 6 + vnoise(cellX(i) * 0.2, cellY(i) * 0.4, f.seed) * 2)
      const crest = f.strong ? 0.35 : 0.6
      if (w > crest && wet > 0.3) {
        const k = (0.7 + 0.3 * w) * f.gain
        paintCell(term, i, w > 0.85 && f.strong ? '≈' : '∿', foam[0] * k, foam[1] * k, foam[2] * k)
      } else blend(term, i, f.tint, 0.45 * wet)
    })
  })
}

export const ELEMENT_SPELLS: SpellInfo[] = [
  { label: 'Fire trail (Girra)', note: "Girra's fire runs along the floor from you to the target, then cools to embers.", make: fireTrailFx, line: true, aim: 'monster' },
  { label: 'Frost', note: 'Frost creeps out over the floor and rimes the walls, then melts.', make: frostFx },
  { label: 'Lightning (Adad)', note: "Adad's lightning zigzags from you to the target through the floor letters, strikes twice and fades.", make: lightningFx, line: true, aim: 'monster' },
  { label: 'Poison cloud', note: 'A green cloud rolls over the floor and thins out.', make: poisonFx, aim: 'spot' },
  { label: 'Acid hiss', note: 'Acid bubbles in the floor and etches the walls nearby for a moment.', make: acidFx, aim: 'spot' },
  { label: "Tiamat's flood", note: 'Salt water spreads over the floor in slow waves and drains away.', make: floodFx },
]
