/**
 * Depth looks, part four: Kur, the land of no return. In the old poems it is the house of dust,
 * where the dead eat clay and dust is their bread. Embers near the lava, falling ash and bones
 * against the walls. Like every look, these change only floor '.' and wall '#' letters.
 */
import { COLS, ROWS } from '../core/term'
import { hash1 } from './layer'
import { FLOOR, WALL, type LookDef, type LookFrame, glyphs, mix, put, shade, sway, tint } from './look-kit'

const [SPARK, EMBER, BED, FLAKE, PILE, SKULL, BONE, SHARD] = glyphs('·•∴·∴%÷∵')

/** Lava cells on screen; without any, a few glowing cracks in the floor stand in for them. */
function heatSources(f: LookFrame): number[] {
  const out: number[] = []
  for (let i = 0; i < f.kind.length; i++) if (f.lava(i)) out.push(i)
  if (out.length) return out
  for (let i = 0; i < f.kind.length; i++) {
    if (f.kind[i] === FLOOR && f.wallDist[i] >= 2 && hash1(i * 8.31) < 0.012) out.push(i)
  }
  return out
}

/** Embers: floor and walls glow near the lava, and sparks climb a few letters and go out. */
const embers: LookDef = {
  id: 'embers',
  label: 'Embers near lava',
  note: 'Embers near lava: the floor and walls glow near the lava, and sparks climb a few letters and go out.',
  why: 'where the lava begins; higher up, glowing cracks stand in',
  depth: 8,
  paint(f) {
    const k = 0.45 + 0.45 * f.s
    const src = heatSources(f)
    const cracks = !src.some(i => f.lava(i))
    const reach = 2.5 + 2 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      if (!f.kind[i]) continue
      const x = f.x(i)
      const y = f.y(i)
      let d = Infinity
      for (const s of src) d = Math.min(d, Math.hypot(x - (s % COLS), (y - ((s / COLS) | 0)) * 2))
      if (cracks && d === 0) {
        put(f, i, BED, 0xc84a20, Math.max(k, 0.8), 0.8 + 0.25 * (f.calm ? 0.5 : sway(f, i, 3.5)))
        continue
      }
      const heat = Math.max(0, 1 - d / (reach * 2))
      if (heat <= 0) {
        if (f.kind[i] === WALL) tint(f, i, 0x6a5a58, k * 0.4)
        continue
      }
      // The glow breathes with the lava: about one slow swell every three seconds.
      const breathe = f.calm ? 0.5 : sway(f, i, 3 + hash1(i * 4.4) * 1.5)
      tint(f, i, f.kind[i] === WALL ? 0xff7038 : 0xe8803a, heat * k * (0.75 + 0.25 * breathe))
      shade(f, i, 1 + 0.25 * heat * breathe)
    }
    if (f.calm) return
    // Sparks: each source sends one up every few seconds, a letter at a time, and it goes out.
    for (const s of src) {
      const sx = s % COLS
      const sy = (s / COLS) | 0
      for (let j = 0; j < 2; j++) {
        const clock = f.t / (2.6 + hash1(s + j * 7) * 1.4) + hash1(s * 0.3 + j)
        const phase = clock % 1
        const climb = Math.floor(phase * 4) + 1
        const drift = Math.round((hash1(Math.floor(clock) * 13 + s + j) - 0.5) * 2 * Math.min(1, phase * 2))
        const x = sx + drift
        const y = sy - climb
        if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue
        const i = y * COLS + x
        if (f.kind[i] !== FLOOR) continue
        put(f, i, phase < 0.5 ? EMBER : SPARK, mix(0xffd070, 0xff6020, phase), 1, 1.25 - phase * 0.5)
      }
    }
  },
  particles: {
    rate: 1.2,
    make(f, rnd) {
      const src: number[] = []
      for (let i = 0; i < f.kind.length; i++) if (f.lava(i)) src.push(i)
      if (!src.length) return null
      const s = src[Math.floor(rnd() * src.length)]
      return {
        x: s % COLS,
        y: (s / COLS) | 0,
        p: { glyph: '·', color: 0xffa040, life: 1.2 + rnd() * 0.8, vx: (rnd() - 0.5) * 0.6, vy: -(1.2 + rnd() * 0.8), vz: 0, z: 1.2, scale: 0.35, spin: 0, gravity: 0 },
      }
    },
  },
}

/** Ash falls slowly in your light and settles: the floor grays and drifts pile against the walls. */
const ash: LookDef = {
  id: 'ash',
  label: 'Ash fall',
  note: 'Ash fall: gray flakes drift down through your light and settle against the walls over a minute.',
  depth: 9,
  paint(f) {
    const k = 0.45 + 0.45 * f.s
    // Some ash has already settled when you arrive; the rest gathers over a minute.
    const settle = 0.35 + 0.65 * f.grow(60)
    for (let i = 0; i < f.kind.length; i++) {
      const kind = f.kind[i]
      if (kind === WALL) {
        tint(f, i, f.top(i) ? 0xb8b4b0 : 0x7a7470, k * (0.5 + 0.4 * settle))
        continue
      }
      if (kind !== FLOOR) continue
      const drift = f.wallDist[i] <= 1 && hash1(i * 5.3) < (0.15 + 0.3 * f.s) * settle
      if (drift) put(f, i, PILE, 0xa8a4a0, k, 0.9)
      else tint(f, i, 0x8a8682, k * (0.35 + 0.5 * settle))
    }
    if (f.calm || !f.hero) return
    const [hx, hy] = f.hero
    const R = f.tune.reach * 1.3
    const n = Math.round(10 + 20 * f.s)
    for (let j = 0; j < n; j++) {
      // A flake falls about a row every two seconds, swaying a letter either way.
      const fall = 0.4 + hash1(j * 2.3) * 0.3
      const rows = R
      const wy = (((hash1(j * 4.1) * rows + f.t * fall) % rows) + rows) % rows - rows / 2
      const wx = (hash1(j * 7.7) - 0.5) * R * 2.4 + Math.sin(f.t * 0.5 + j * 1.7) * 1.2
      const x = Math.round(hx + wx)
      const y = Math.round(hy + wy)
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue
      const i = y * COLS + x
      if (f.kind[i] !== FLOOR || !f.seen(i)) continue
      put(f, i, FLAKE, 0xe0dcd8, 1, 1)
    }
  },
}

/** Bones gathered against the walls of the house of dust; a few lie out in the open. */
const bones: LookDef = {
  id: 'bones',
  label: 'Bone-strewn',
  note: 'Bone-strewn: bones lie gathered against the walls, with a few out in the open.',
  depth: 9,
  paint(f) {
    const k = 0.45 + 0.45 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      const kind = f.kind[i]
      if (kind === WALL) {
        tint(f, i, 0x8a8070, k * 0.6)
        continue
      }
      if (kind !== FLOOR) continue
      const d = f.wallDist[i]
      const chance = (0.06 + 0.12 * f.s) * (d <= 1 ? 1.5 : d === 2 ? 0.6 : 0.2)
      const r = hash1(i * 3.37)
      if (r < chance) {
        const pick = hash1(i * 9.1)
        const glyph = pick < 0.35 ? BONE : pick < 0.7 ? SKULL : SHARD
        put(f, i, glyph, mix(0xc8bca0, 0xe8e0c8, hash1(i * 1.7)), k, 0.85)
      } else tint(f, i, 0x7a705c, k * 0.4)
    }
  },
}

export const KUR_LOOKS: LookDef[] = [embers, ash, bones]
