/**
 * Monster styles: one continuous character effect (region 'mobs') that gives every monster in
 * view its own small touch, drawn into the same letters as everything else:
 * - its own letter leans toward a tint or pulses gently (ghosts fade a little, never below 60%),
 * - the floor letters near it take marks: tracks, frost, scorch, puddles, webs, shadow,
 * - and now and then it gives off a glyph particle.
 * The named foes get a flourish of their own (Humbaba's seven radiances, Pazuzu's four wings,
 * Enki's sweet water and the me). The styles themselves are data, in ./mobstyles-roster.ts.
 *
 * Rules (see layer.ts): only floor and wall cells are marked (`mutable`), and only by tint: their
 * letters never change. A monster's own letter is only tinted, never hidden or moved. Calm mode keeps the static tints and nothing else: no
 * marks, no motion, no particles. A key press (snap) skips the short fade-in of new arrivals;
 * the styles themselves keep running until they are stopped.
 */
import { COLS, ROWS, glyphIndex, type Term } from '../core/term'
import type { Game } from '../game/game'
import { type CellFx, ease, hash1, mutable, rgb } from './layer'
import { MOB_STYLES, TRAIL_KINDS, type FloorSpec, type MobStyle, type MoteSpec } from './mobstyles-roster'

export * from './mobstyles-roster'

/** The parts of a monster the styles read. */
export interface MobLike {
  uid: number
  def: { id: string; glyph: string }
  x: number
  y: number
  hp: number
  awake?: boolean
}

/** What the styles need from a game (the Game class fits; tests pass a small fake). */
export interface MobSource {
  lv: { monsters: readonly MobLike[] }
  p: { x: number; y: number }
  monsterVisible(m: MobLike): boolean
  /** A friendly creature can use a different letter without changing its shared definition. */
  monsterGlyph?(m: MobLike): string
  cellX(x: number): number
  cellY(y: number): number
  /** Is this level cell in view right now? Marks stay off remembered floor. Default: yes. */
  canSee?(x: number, y: number): boolean
}

/** Where particles go (TerminalScene fits). */
export interface ParticleSink {
  particle(cx: number, cy: number, o: { glyph: string; color: number; life: number; vx?: number; vy?: number; vz?: number; z?: number; scale?: number; spin?: number; gravity?: number; delay?: number; ox?: number; oy?: number }): void
}

export type MobStrength = 'quiet' | 'lively'

export interface MobStyleOpts {
  /** 'quiet' (the default) or 'lively': more particles, wider marks, a stronger pulse. */
  strength?: (monster?: MobLike) => MobStrength
  /** Optional audition treatment. Never change the shared roster to try a specimen. */
  resolveStyle?: (monster: MobLike, style: MobStyle) => MobStyle
  /** Optional particle rate multiplier, including named-foe emissions. Defaults to one. */
  particleRate?: (monster: MobLike) => number
}

/** Seconds a newly seen monster's marks take to fade in (a key press skips it). */
const ARRIVE = 0.6
/** Seconds a footprint lasts. */
const PRINT_LIFE = 10

interface Step {
  x: number
  y: number
  at: number
}

interface MobState {
  since: number
  lastSeen: number
  x: number
  y: number
  trail: Step[]
  acc: number[]
  phase: number
}

const G = new Map<string, number>()
const gi = (ch: string) => {
  let v = G.get(ch)
  if (v === undefined) G.set(ch, (v = glyphIndex(ch)))
  return v
}

/** Mixes cell i's color toward `c` by k (0..1). */
function lean(term: Term, i: number, c: number, k: number): void {
  if (k <= 0) return
  const [r, g, b] = rgb(c)
  const j = i * 3
  term.color[j] += (r - term.color[j]) * k
  term.color[j + 1] += (g - term.color[j + 1]) * k
  term.color[j + 2] += (b - term.color[j + 2]) * k
}

const frac = (v: number) => v - Math.floor(v)

/** The engine, on any source. Use createMobStyles for a real game. */
export function mobStylesFx(src: MobSource, sink: ParticleSink, opts: MobStyleOpts = {}): CellFx {
  const states = new Map<number, MobState>()
  let level: unknown = null
  let lastT = -1
  let seed = 0x2f6e2b1
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const emitted: number[] = []

  return {
    region: 'mobs',
    snap() {
      for (const s of states.values()) s.since = -1e9
    },
    draw(term, t, calm) {
      const dt = lastT < 0 ? 0 : Math.max(0, Math.min(0.1, t - lastT))
      lastT = t
      if (src.lv !== level) {
        states.clear()
        level = src.lv
      }
      let lively = opts.strength?.() === 'lively'
      const live = !calm
      // Particle budget: sparse by design.
      const perFrame = lively ? 4 : 2
      const perSecond = lively ? 30 : 12
      while (emitted.length && t - emitted[0] > 1) emitted.shift()
      let frameLeft = perFrame
      const emit = (cx: number, cy: number, o: Parameters<ParticleSink['particle']>[2]) => {
        if (calm || frameLeft <= 0 || emitted.length >= perSecond) return
        frameLeft--
        emitted.push(t)
        sink.particle(cx, cy, o)
      }

      /**
       * A mark on a floor cell, its color mixed from the floor's by `amt`. While a monster is
       * arriving (k < 1) the marks appear cell by cell instead of all at once.
       */
      const showing = (i: number, k: number) => k >= 1 || hash1(i * 1.37 + 0.5) < k
      // Map cells keep their letters: a monster's mark on the floor or a wall is a tint, never a
      // new letter (a stray mark on the floor reads as an item; a marked wall stops reading as
      // wall). `_ch` names the mark each style stands for.
      const put = (i: number, _ch: string, c: number, amt: number, k: number) => {
        lean(term, i, c, showing(i, k) ? amt * (0.5 + 0.5 * k) : amt * k * 0.5)
      }

      const ox = src.cellX(0)
      const oy = src.cellY(0)
      const seen = (cx: number, cy: number) => !src.canSee || src.canSee(cx - ox, cy - oy)
      const cell = (cx: number, cy: number) => (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS ? -1 : cy * COLS + cx)
      const floorAt = (cx: number, cy: number) => {
        const i = cell(cx, cy)
        return i >= 0 && mutable(term, i) && term.layer[i] === 0 && seen(cx, cy) ? i : -1
      }
      const wallAt = (cx: number, cy: number) => {
        const i = cell(cx, cy)
        return i >= 0 && mutable(term, i) && term.layer[i] === 1 && seen(cx, cy) ? i : -1
      }
      /** Calls f for every floor or wall cell within r of (cx, cy) (rows count double: cells are tall). */
      const area = (cx: number, cy: number, r: number, f: (i: number, d: number, dx: number, dy: number, wall: boolean) => void) => {
        const ry = Math.ceil(r / 2) + 1
        for (let dy = -ry; dy <= ry; dy++) {
          for (let dx = -r - 1; dx <= r + 1; dx++) {
            if (!dx && !dy) continue
            const d = Math.hypot(dx, dy * 2)
            if (d > r + 0.9) continue
            let i = floorAt(cx + dx, cy + dy)
            let wall = false
            if (i < 0) {
              i = wallAt(cx + dx, cy + dy)
              wall = true
            }
            if (i >= 0) f(i, d, dx, dy, wall)
          }
        }
      }

      const alive = new Set<number>()
      for (const m of src.lv.monsters) {
        if (m.hp <= 0 || !src.monsterVisible(m)) continue
        lively = opts.strength?.(m) === 'lively'
        const baseStyle = MOB_STYLES[m.def.id]
        if (!baseStyle) continue
        const style = opts.resolveStyle?.(m, baseStyle) ?? baseStyle
        const particleDt = dt * Math.max(0, Math.min(1, opts.particleRate?.(m) ?? 1))
        const cx = src.cellX(m.x)
        const cy = src.cellY(m.y)
        const i = cell(cx, cy)
        // Only a monster whose own letter is on screen (not under a menu, not scrolled away).
        if (i < 0 || term.glyph[i] !== gi(src.monsterGlyph?.(m) ?? m.def.glyph) || term.layer[i] < 2 || term.layer[i] >= 3) continue
        alive.add(m.uid)
        let s = states.get(m.uid)
        if (!s) {
          s = { since: t, lastSeen: t, x: m.x, y: m.y, trail: [], acc: [0, 0, 0, 0], phase: hash1(m.uid * 7.31) * Math.PI * 2 }
          states.set(m.uid, s)
        }
        s.lastSeen = t
        if (s.x !== m.x || s.y !== m.y) {
          // A step leaves a print; a jump (a blink, being brought) starts a fresh trail.
          if (Math.max(Math.abs(s.x - m.x), Math.abs(s.y - m.y)) <= 2) s.trail.unshift({ x: s.x, y: s.y, at: t })
          else s.trail.length = 0
          s.x = m.x
          s.y = m.y
        }
        while (s.trail.length > 12 || (s.trail.length && t - s.trail[s.trail.length - 1].at > PRINT_LIFE)) s.trail.pop()
        const k = calm ? 1 : ease((t - s.since) / ARRIVE)

        for (const spec of style.floor ?? []) drawFloor(spec, cx, cy, s, k)
        if (live && style.flourish) flourish(style, cx, cy, s, k, particleDt)
        styleGlyph(term, i, style, t, s.phase, calm, lively)
        if (live) for (let n = 0; n < (style.motes?.length ?? 0); n++) motes(style.motes![n], n, cx, cy, s, particleDt, !!m.awake)
      }
      for (const [uid, s] of states) if (!alive.has(uid) && t - s.lastSeen > 1) states.delete(uid)
      return true

      // ── Floor marks ─────────────────────────────────────────────────────────────────
      function drawFloor(spec: FloorSpec, cx: number, cy: number, s: MobState, k: number): void {
        if (TRAIL_KINDS.includes(spec.kind)) {
          if (calm) return
          const n = Math.min(s.trail.length, Math.round(spec.size * (lively ? 1.5 : 1)))
          const marks = [...(spec.glyphs ?? '·')]
          for (let j = 0; j < n; j++) {
            const e = s.trail[j]
            const f = Math.max(0, 1 - (t - e.at) / PRINT_LIFE) * (1 - j / (n + 1))
            const i = floorAt(src.cellX(e.x), src.cellY(e.y))
            if (i < 0 || f <= 0) continue
            if (spec.kind === 'prints') put(i, marks[j % marks.length], spec.color, 0.9 * f, k)
            else if (spec.kind === 'gravel') put(i, marks[(j + e.x) % marks.length], spec.color, 0.9 * f, k)
            else if (spec.kind === 'slime') put(i, '·', spec.color, (0.55 + 0.35 * Math.sin(t * 3 - j)) * f, k)
            else {
              const ember = hash1(i * 2.1 + Math.floor(t * 2.5)) > 0.85
              put(i, ember ? '·' : '░', ember ? 0xff8a3a : spec.color, (ember ? 0.9 : 0.75) * f, k)
            }
          }
          if (spec.kind === 'scorch') {
            area(cx, cy, 1, (i, _d, _dx, _dy, wall) => {
              if (wall) lean(term, i, spec.color, 0.25 * k)
              else if (hash1(i * 3.3) < 0.5) put(i, '░', spec.color, 0.6, k)
            })
          } else if (spec.kind === 'gravel') {
            const marks = [...(spec.glyphs ?? '·')]
            area(cx, cy, 1, (i, _d, _dx, _dy, wall) => {
              if (!wall && hash1(i * 4.7) < 0.35) put(i, marks[i % marks.length], spec.color, 0.7, k)
            })
          }
          return
        }
        const R = spec.size + (lively ? 1 : 0)
        const fall = (d: number) => Math.max(0, 1 - d / (R + 1))
        switch (spec.kind) {
          case 'frost':
            area(cx, cy, R, (i, d, _dx, _dy, wall) => {
              const f = fall(d)
              lean(term, i, spec.color, (wall ? 0.35 : 0.6) * f * k)
              if (!live || wall) return
              if (hash1(i * 3.7 + Math.floor(t * 1.2)) > 0.96) put(i, '✧', 0xe8f4ff, 0.7, k)
              else if (hash1(i * 7.1) < 0.3 + 0.35 * f) put(i, '·', 0xd8ecff, 0.35 + 0.3 * f, k)
            })
            break
          case 'bearer': {
            // Enki as the water-bearer on the seals: a crown over him, a stream from each
            // shoulder falling into a still pool at his feet. It is a pose, so Calm keeps it;
            // only the water moves, slowly and continuously.
            const mark = (dx: number, dy: number, c: number, amt: number) => {
              const i = floorAt(cx + dx, cy + dy)
              if (i >= 0) put(i, '~', c, amt, k)
            }
            const flow = (dy: number, side: number) => (live ? 0.5 + 0.5 * Math.sin(t * 1.4 - dy * 1.6 + (side > 0 ? 0.6 : 0)) : 0.5)
            mark(0, -1, 0xf5d580, 0.6)
            for (const side of [-1, 1]) {
              mark(side, 0, 0x78daca, 0.45 + 0.15 * flow(0, side))
              mark(side, 1, spec.color, 0.4 + 0.25 * flow(1, side))
            }
            for (let dx = -2; dx <= 2; dx++) mark(dx, 2, 0x2a90b0, 0.5 + (live ? 0.1 * Math.sin(t * 0.7 + dx * 0.9) : 0))
            break
          }
          case 'puddle':
            area(cx, cy, R, (i, d, _dx, _dy, wall) => {
              if (wall || hash1(i * 5.3) > 0.8) return
              lean(term, i, spec.color, 0.6 * fall(d) * k)
              // A glint runs across the water.
              if (live && Math.sin(t * 2.2 - d * 1.3) > 0.8) lean(term, i, 0xd8ecff, 0.35 * k)
            })
            break
          case 'shadow':
            area(cx, cy, R, (i, d, _dx, _dy, wall) => {
              const f = fall(d)
              lean(term, i, spec.color, 0.5 * f * k)
              if (live && !wall && hash1(i * 6.7) < 0.2 + 0.5 * f) put(i, '░', spec.color, 0.9, k)
            })
            break
          case 'web':
            area(cx, cy, R, (i, _d, dx, dy, wall) => {
              if (wall) return lean(term, i, spec.color, 0.2 * k)
              let byWall = false
              for (let ny = -1; ny <= 1 && !byWall; ny++) for (let nx = -1; nx <= 1; nx++) if (wallAt(cx + dx + nx, cy + dy + ny) >= 0) byWall = true
              if (!byWall || hash1(i * 2.9) > 0.6) return
              if (live) put(i, '※', spec.color, 0.75, k)
              else lean(term, i, spec.color, 0.3)
            })
            break
          case 'spores':
            area(cx, cy, R, (i, d, _dx, _dy, wall) => {
              if (wall) return
              if (!live) return lean(term, i, spec.color, 0.2 * fall(d))
              if (hash1(i * 4.1 + Math.floor(t / 3) * 13.7) < 0.3 * fall(d) + 0.08) put(i, '∵', spec.color, 0.8, k)
            })
            break
          case 'heat':
            area(cx, cy, R, (i, d, _dx, _dy, wall) => {
              lean(term, i, spec.color, 0.35 * fall(d) * k)
              // The air shimmers over the hot floor.
              if (live && !wall && hash1(i * 6.3 + Math.floor(t * 3)) > 0.75) lean(term, i, 0xffd8a0, 0.25 * k)
            })
            break
          case 'void':
            area(cx, cy, R, (i, d, _dx, _dy, wall) => {
              lean(term, i, spec.color, 0.6 * fall(d) * k)
              if (live && !wall && d < R * 0.75) put(i, '·', spec.color, 0.5, k)
            })
            break
          case 'wind':
            if (!live) break
            area(cx, cy, R, (i, d, dx, dy, wall) => {
              if (wall || d < 1) return
              const x = cx + dx
              const phase = (((x + t * 2.5 + hash1((cy + dy) * 1.7) * 6) % 6) + 6) % 6
              if (phase < 1) put(i, '∿', spec.color, 0.75 * fall(d), k)
            })
            break
          case 'chant':
            if (!live) break
            area(cx, cy, R, (i, d, dx, dy, wall) => {
              if (wall || Math.abs(d - R) > 0.8) return
              const a = Math.atan2(dy * 2, dx) / (Math.PI * 2)
              if (frac(a * 6 + t * 0.15) < 0.4) put(i, '∷', spec.color, 0.8, k)
            })
            break
          case 'moss':
            area(cx, cy, R, (i, d, _dx, _dy, wall) => {
              const f = fall(d)
              lean(term, i, spec.color, 0.3 * f * k)
              if (live && !wall && hash1(i * 8.3) < 0.25 + 0.35 * f) put(i, '∴', spec.color, 0.8, k)
            })
            break
          case 'glimmer':
            if (!live) break
            area(cx, cy, R, (i, _d, _dx, _dy, wall) => {
              if (!wall && hash1(i * 9.7 + Math.floor(t * 1.6)) > 0.92) put(i, '✧', spec.color, 0.85, k)
            })
            break
          case 'gaze': {
            const [hx, hy] = [src.cellX(src.p.x), src.cellY(src.p.y)]
            const steps = Math.max(Math.abs(hx - cx), Math.abs(hy - cy))
            for (let j = 1; j < Math.min(steps, R + 1); j++) {
              const i = floorAt(Math.round(cx + ((hx - cx) * j) / steps), Math.round(cy + ((hy - cy) * j) / steps))
              if (i < 0) continue
              if (live) put(i, '·', spec.color, 0.45 + 0.2 * Math.sin(t * 2 - j * 0.8), k)
              else lean(term, i, spec.color, 0.25)
            }
            break
          }
          case 'ward': {
            const fx = Math.sign(src.cellX(src.p.x) - cx)
            const fy = Math.sign(src.cellY(src.p.y) - cy)
            area(cx, cy, R, (i, d, dx, dy, wall) => {
              if (d < 0.5) return
              const facing = (fx || fy) && dx * fx + dy * fy > 0 && Math.max(Math.abs(dx), Math.abs(dy)) === 1
              if (live && facing && !wall) put(i, '▫', spec.color, 0.5, k)
              else lean(term, i, spec.color, 0.3 * k)
            })
            break
          }
          case 'ooze':
            area(cx, cy, R, (i, d, _dx, _dy, wall) => {
              if (wall || d > R + 0.5) return
              if (live) put(i, '░', spec.color, 0.6, k)
              else lean(term, i, spec.color, 0.3)
            })
            break
        }
      }

      // ── The named foes ──────────────────────────────────────────────────────────────
      function flourish(style: MobStyle, cx: number, cy: number, s: MobState, k: number, dt: number): void {
        switch (style.flourish) {
          case 'radiance': {
            // Humbaba's seven melammu: seven glints on a ring, lit one after another.
            const lit = Math.floor(t / 0.4) % 7
            for (let j = 0; j < 7; j++) {
              const age = (lit - j + 7) % 7
              const b = age === 0 ? 1 : age === 1 ? 0.55 : age === 2 ? 0.28 : 0
              if (!b) continue
              const a = -Math.PI / 2 + (Math.PI * 2 * j) / 7
              const i = floorAt(cx + Math.round(Math.cos(a) * 2.6), cy + Math.round(Math.sin(a) * 1.4))
              if (i >= 0) put(i, age === 0 ? '✦' : '✧', 0xffd860, 0.9 * b, k)
            }
            break
          }
          case 'wings': {
            // Pazuzu's four wings, at his four corners, beating slowly.
            const b = 0.38 + 0.14 * Math.sin(Math.PI * 2 * 0.4 * t)
            const wings: [number, number, string][] = [[-1, -1, '◤'], [1, -1, '◥'], [-1, 1, '◣'], [1, 1, '◢']]
            for (const [dx, dy, ch] of wings) {
              const i = floorAt(cx + dx, cy + dy)
              if (i >= 0) put(i, ch, 0xe09050, b, k)
            }
            break
          }
          case 'snakes': {
            // Lamashtu holds a serpent in each hand; they sway in turn.
            for (const side of [-1, 1]) {
              const i = floorAt(cx + side, cy)
              if (i >= 0) put(i, '∿', 0x6fcf6f, (0.6 + 0.25 * Math.sin(t * 1.6 + (side > 0 ? Math.PI : 0))), k)
            }
            break
          }
          case 'sundisc': {
            // Kusarikku bears the sun disc of Šamaš.
            const i = floorAt(cx, cy - 1)
            if (i >= 0) put(i, '☼', 0xffd860, (0.65 + 0.15 * Math.sin(t * 1.2)), k)
            break
          }
          case 'mane':
            // Urmahlullu's mane: the eight cells around him warm and cool with his breath.
            area(cx, cy, 2, (i, d, _dx, _dy, wall) => {
              if (d > 2.3) return
              const b = 0.3 + 0.1 * Math.sin(t * 0.9)
              if (wall) lean(term, i, 0xffc860, b * k)
              else put(i, '░', 0xb08a40, b, k)
            })
            break
          case 'tail':
            // The mušḫuššu's serpent tail: its last few steps.
            for (let j = 0; j < Math.min(4, s.trail.length); j++) {
              const e = s.trail[j]
              const i = floorAt(src.cellX(e.x), src.cellY(e.y))
              if (i >= 0 && t - e.at < 6) put(i, '∿', 0xd04028, 0.85 * (1 - j / 4), k)
            }
            break
          case 'fever': {
            // Nergal's fever: every few seconds a slow, faint wave rolls out over the floor.
            const p = (t % 4.5) / 1.4
            if (p >= 1) break
            const R = 1 + p * 4.5
            area(cx, cy, 6, (i, d, _dx, _dy, wall) => {
              if (Math.abs(d - R) > 0.7) return
              lean(term, i, 0xc0a030, (wall ? 0.3 : 0.45) * (1 - p) * k)
            })
            break
          }
          case 'abzu': {
            // Enki the water-bearer, over his 'bearer' floor: a crown hangs above him, drops and
            // now and then a fish fall from his shoulders down the two streams, and the pool at
            // his feet ripples. Overlapping lives keep crown and pool steady. No ring pulses out.
            // (acc[0] is his mote; 1-3 are his.)
            s.acc[1] += dt
            if (s.acc[1] >= 1) {
              s.acc[1] -= 1
              emit(cx, cy, { glyph: '^', color: 0xf5d580, life: 2.2, oy: -0.95, scale: 0.75, z: 1.15 })
            }
            s.acc[2] += dt * 2
            if (s.acc[2] >= 1) {
              s.acc[2] -= 1
              emit(cx, cy, { glyph: '~', color: 0x79cbd5, life: 2, ox: (rand() - 0.5) * 3, oy: 2, vx: (rand() - 0.5) * 0.3, scale: 0.75, z: 1.05 })
            }
            s.acc[3] += dt * (lively ? 2.4 : 1.2)
            if (s.acc[3] >= 1) {
              s.acc[3] -= 1
              for (const side of [-1, 1]) {
                const fish = rand() < 0.15
                emit(cx, cy, { glyph: fish ? '◁' : '·', color: fish ? 0x9ae8ff : 0x60d8ff, life: 1.5, ox: side, oy: -0.1, vy: 1.4, scale: fish ? 0.35 : 0.4, z: 1.1 })
              }
            }
            break
          }
        }
      }

      // ── Particles ───────────────────────────────────────────────────────────────────
      function motes(mote: MoteSpec, n: number, cx: number, cy: number, s: MobState, dt: number, awake: boolean): void {
        s.acc[n] += dt * mote.rate * (lively ? 2.5 : 1) * (awake ? 1 : 0.5)
        if (s.acc[n] < 1) return
        s.acc[n] -= 1
        const glyphs = [...mote.glyphs]
        const glyph = glyphs[Math.floor(rand() * glyphs.length)]
        const scale = mote.scale ?? 0.45
        const r1 = rand()
        const r2 = rand()
        const base = { glyph, color: mote.color, scale, z: 1.2 }
        switch (mote.drift) {
          case 'rise':
            return emit(cx, cy, { ...base, life: 1.4 + r1 * 0.6, ox: (r2 - 0.5) * 0.6, oy: -0.35, vx: (r1 - 0.5) * 0.3, vy: -(0.6 + r2 * 0.4) })
          case 'fall':
            return emit(cx, cy, { ...base, life: 1, ox: (r2 - 0.5) * 0.8, oy: -0.4, vy: 0.5 + r1 * 0.3 })
          case 'scatter': {
            const a = r1 * Math.PI * 2
            const v = 0.5 + r2 * 0.4
            return emit(cx, cy, { ...base, life: 0.9, ox: Math.cos(a) * 0.4, oy: Math.sin(a) * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 })
          }
          case 'drip':
            return emit(cx, cy, { ...base, life: 0.8, ox: (r1 - 0.5) * 0.5, oy: 0.35, vy: 0.4, gravity: -1 })
          case 'side':
            return emit(cx, cy, { ...base, life: 1.1, ox: -0.4, oy: (r1 - 0.5) * 0.6, vx: -(1.6 + r2), vy: (r1 - 0.5) * 0.2 })
          case 'inward': {
            const a = r1 * Math.PI * 2
            const life = 1
            return emit(cx, cy, { ...base, life, ox: Math.cos(a) * 2, oy: Math.sin(a), vx: (-Math.cos(a) * 1.8) / life, vy: (-Math.sin(a) * 0.9) / life })
          }
        }
      }
    },
  }
}

/**
 * The monster's own letter: a lean toward its tint (kept in calm), a gentle pulse, and for
 * ghosts a fade that never drops below 60%. Brightness never falls below 75% of what the game
 * drew, so the letter stays easy to read.
 */
export function styleGlyph(term: Term, i: number, style: MobStyle, t: number, phase: number, calm: boolean, lively = false): void {
  const j = i * 3
  const r0 = term.color[j]
  const g0 = term.color[j + 1]
  const b0 = term.color[j + 2]
  let r = r0
  let g = g0
  let b = b0
  if (style.tint !== undefined && style.lean) {
    const [tr, tg, tb] = rgb(style.tint)
    const k = Math.min(0.45, style.lean)
    r += (tr - r) * k
    g += (tg - g) * k
    b += (tb - b) * k
  }
  if (!calm && style.pulse) {
    const hz = Math.min(2, style.pulse[0])
    const depth = Math.min(0.3, style.pulse[1] * (lively ? 1.5 : 1))
    const f = 1 + depth * Math.sin(Math.PI * 2 * hz * t + phase)
    r *= f
    g *= f
    b *= f
  }
  const was = Math.max(r0, g0, b0)
  const now = Math.max(r, g, b, 1e-6)
  const lift = now < was * 0.75 ? (was * 0.75) / now : 1
  term.color[j] = Math.min(1, r * lift)
  term.color[j + 1] = Math.min(1, g * lift)
  term.color[j + 2] = Math.min(1, b * lift)
  if (!calm && style.fade) {
    const low = Math.max(0.6, style.fade)
    const a = 1 - (1 - low) * (0.5 - 0.5 * Math.cos(Math.PI * 2 * 0.35 * t + phase))
    term.alpha[i] = Math.max(0.6, Math.min(term.alpha[i], a))
  }
}

/** Monster styles for a real game and scene (play it on an FxLayer; it runs until stopped). */
export function createMobStyles(game: Game, scene: ParticleSink, opts: MobStyleOpts = {}): CellFx {
  const src: MobSource = {
    get lv() {
      return game.lv
    },
    get p() {
      return game.p
    },
    monsterVisible: m => game.monsterVisible(m as Parameters<Game['monsterVisible']>[0]),
    monsterGlyph: m => game.monsterGlyph(m as Parameters<Game['monsterGlyph']>[0]),
    cellX: x => game.cellX(x),
    cellY: y => game.cellY(y),
    canSee: (x, y) => game.canSee(x, y),
  }
  return mobStylesFx(src, scene, opts)
}
