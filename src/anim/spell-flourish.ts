/**
 * What a spell adds above the map, on top of its letters (spells-*.ts): a brief gravitational lens
 * on the glass, and marks laid out along a spiral that draws itself outward from the caster or
 * inward to the target. The marks are particles over the board, so nothing on the map is hidden
 * or moved, and they are marks and stars, never letters. Calm has none of it.
 */

export interface Spiral {
  /** Marks to lay along the arms, in turn. */
  glyphs: string
  color: number
  /** Arms around the center, how many times each winds, and how far out it reaches (cells across). */
  arms: number
  turns: number
  reach: number
  /** Out: drawn from the center out, drifting outward. In: from the rim in, drifting to the center. */
  dir: 'out' | 'in'
  /** Seconds the whole spiral takes to draw and fade. */
  seconds: number
  /** Marks in all. */
  count: number
  /** Rows a second the marks rise as they go (the healer's bloom drifts up). */
  rise?: number
}

export interface SpellFlourish {
  lens?: { strength: number; seconds: number }
  spiral?: Spiral
}

/** By spellbook label (spells-book.ts). */
export const SPELL_FLOURISH: Record<string, SpellFlourish> = {
  'Namburbi (swirl)': {
    lens: { strength: 0.05, seconds: 0.9 },
    spiral: { glyphs: '·∴*', color: 0xc8a0ff, arms: 2, turns: 1.5, reach: 7, dir: 'in', seconds: 0.9, count: 40 },
  },
  'Blink out and in': {
    lens: { strength: 0.035, seconds: 0.7 },
    spiral: { glyphs: '·*', color: 0xd8d8a8, arms: 2, turns: 1, reach: 5, dir: 'out', seconds: 0.8, count: 28 },
  },
  'Banishing (ring)': {
    lens: { strength: 0.045, seconds: 0.8 },
    spiral: { glyphs: '✶·', color: 0xffe08a, arms: 6, turns: 0.35, reach: 9, dir: 'out', seconds: 0.9, count: 48 },
  },
  'Summoning portal': {
    lens: { strength: 0.06, seconds: 1.2 },
    spiral: { glyphs: '·∴', color: 0xff60c0, arms: 3, turns: 1.2, reach: 6, dir: 'in', seconds: 1.2, count: 42 },
  },
  'Gaze of Šamaš': {
    lens: { strength: 0.025, seconds: 1 },
    spiral: { glyphs: '·✧', color: 0xffd070, arms: 4, turns: 0.8, reach: 12, dir: 'out', seconds: 1.1, count: 48 },
  },
  'Šamaš flare': { spiral: { glyphs: '✶·', color: 0xfff0b0, arms: 8, turns: 0.2, reach: 6, dir: 'out', seconds: 0.6, count: 40 } },
  'Healing bloom (Gula)': { spiral: { glyphs: '✧·', color: 0x8af0a0, arms: 5, turns: 0.6, reach: 3.5, dir: 'out', seconds: 1.2, count: 30, rise: 0.8 } },
  'Ward of Asalluhi': { spiral: { glyphs: '·+', color: 0x9fd8ff, arms: 3, turns: 0.9, reach: 4, dir: 'in', seconds: 0.9, count: 27 } },
  'Shadow of Ereškigal': { lens: { strength: 0.04, seconds: 1.1 } },
  'Lightning (Adad)': { lens: { strength: 0.02, seconds: 0.4 } },
}

/** One mark of a spiral: where it starts (cells from the center, rows down), its drift, and when it appears. */
export interface SpiralMark { ox: number; oy: number; vx: number; vy: number; delay: number; life: number; glyph: string }

/** Rows are about twice as tall as columns are wide. */
const ROW_ASPECT = 2

/** The marks of a spiral, in the order they appear. */
export function spiralMarks(s: Spiral): SpiralMark[] {
  const out: SpiralMark[] = []
  const per = Math.max(1, Math.ceil(s.count / s.arms))
  const glyphs = [...s.glyphs]
  for (let i = 0; i < per; i++) {
    for (let a = 0; a < s.arms; a++) {
      const f = (i + 0.5) / per
      const along = s.dir === 'out' ? f : 1 - f
      const th = (a / s.arms) * Math.PI * 2 + along * s.turns * Math.PI * 2
      const r = 0.6 + along * s.reach
      const ox = Math.cos(th) * r
      const oy = (Math.sin(th) * r) / ROW_ASPECT
      // Each mark drifts along its arm, so the spiral keeps winding as it fades.
      const tx = -Math.sin(th)
      const ty = Math.cos(th) / ROW_ASPECT
      const radial = s.dir === 'out' ? 0.35 : -0.9
      out.push({
        ox, oy,
        vx: tx * 1.6 + ox * radial,
        vy: ty * 1.6 + oy * radial - (s.rise ?? 0),
        delay: f * s.seconds * 0.55,
        life: s.seconds * 0.5,
        glyph: glyphs[(i + a) % glyphs.length],
      })
    }
  }
  return out
}

/** What a flourish needs from the renderer. */
export interface FlourishTarget {
  pulseLens(cx: number, cy: number, strength: number, seconds: number): void
  particle(cx: number, cy: number, o: { glyph: string; color: number; life: number; vx?: number; vy?: number; z?: number; scale?: number; delay?: number; ox?: number; oy?: number }): void
}

/** Plays a spell's flourish at terminal cell (cx, cy); false when the spell has none. */
export function playFlourish(scene: FlourishTarget, label: string, cx: number, cy: number): boolean {
  const f = SPELL_FLOURISH[label]
  if (!f) return false
  if (f.lens) scene.pulseLens(cx, cy, f.lens.strength, f.lens.seconds)
  if (f.spiral) {
    for (const m of spiralMarks(f.spiral)) {
      scene.particle(cx, cy, { glyph: m.glyph, color: f.spiral.color, life: m.life, vx: m.vx, vy: m.vy, delay: m.delay, ox: m.ox, oy: m.oy, z: 1.6, scale: 0.6 })
    }
  }
  return true
}
