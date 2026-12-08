/**
 * Depth looks, part three: light and sky. Sun and moon throw shadows off the walls, stars sit on
 * the tops of the walls, frost creeps out from them and dust turns in the light. Like every look,
 * these change only floor '.' and wall '#' letters.
 */
import { COLS, ROWS } from '../core/term'
import { hash1 } from './layer'
import { FLOOR, WALL, type LookDef, type LookFrame, glyphs, mix, put, shade, sway, tint } from './look-kit'

const [MOTE, GLINT, STAR, STAR2, STAR3, SPARK, RIME, CRYSTAL] = glyphs('·•✦✧✶•·✧')
const STARS = [STAR, STAR, STAR2, STAR3, STAR3, SPARK]

/**
 * How deep in shadow a floor cell is, 0..1, for light falling from up-left (`dir` 1) or up-right
 * (`dir` -1). A wall shades the cells below it and to the far side, up to `len` rows.
 */
function shadow(f: LookFrame, i: number, dir: number, len: number): number {
  const x = f.x(i)
  const y = f.y(i)
  let s = 0
  // A row is about twice as tall as a column is wide, so each row of shadow reaches two columns.
  const steps = Math.ceil(len * 2)
  for (let k = 1; k <= steps; k++) {
    const sx = x - dir * k
    const sy = y - Math.round(k / 2)
    if (sx < 0 || sy < 0 || sx >= COLS || sy >= ROWS) break
    if (f.at(sx, sy) === WALL || f.at(x - dir * (k - 1), sy) === WALL) {
      s = Math.max(s, 1 - (k - 1) / (steps + 1))
      break
    }
  }
  return s
}

/** Šamaš's courtyard: warm sun on the open floor and blue shadows that lengthen and shorten. */
const sunlit: LookDef = {
  id: 'sunlit',
  label: 'Sunlit courtyard',
  note: 'Sunlit courtyard: Šamaš lights the open floor gold, and blue wall shadows slowly lengthen and shorten.',
  why: 'a city in the open sun',
  depth: 0,
  paint(f) {
    const k = 0.45 + 0.45 * f.s
    // The shadows reach 1 to 3 rows over a two-minute day; calm holds them at mid-morning.
    const len = 2 - Math.cos((f.t / 120) * Math.PI * 2)
    for (let i = 0; i < f.kind.length; i++) {
      const kind = f.kind[i]
      if (kind === FLOOR) {
        const s = shadow(f, i, 1, len)
        tint(f, i, mix(0xf4d490, 0x4a5a88, s), Math.min(1, k * (0.7 + 0.3 * s) + 0.15))
        shade(f, i, 1.3 - 0.75 * s)
      } else if (kind === WALL) {
        const x = f.x(i)
        const y = f.y(i)
        // A wall facing the sun (floor to its left or above) is bright; one facing away is dim.
        const lit = f.at(x - 1, y) === FLOOR || f.at(x, y - 1) === FLOOR
        tint(f, i, lit ? 0xf8dca8 : 0x7a7488, k * (lit ? 0.85 : 0.7), lit ? 1.05 : 0.7)
      }
    }
  },
}

/** Sîn's light: everything silver and blue, long soft shadows, and a few glints on the floor. */
const moonlit: LookDef = {
  id: 'moonlit',
  label: 'Moonlit',
  note: "Moonlit: Sîn's light turns the halls silver and blue, with long soft shadows and a few slow glints.",
  depth: 5,
  paint(f) {
    const k = 0.5 + 0.45 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      const kind = f.kind[i]
      if (kind === FLOOR) {
        const s = shadow(f, i, -1, 2.5)
        const glint = hash1(i * 3.91) < 0.025 + 0.03 * f.s && s < 0.3
        if (glint) {
          // A glint swells and fades over five to nine seconds; calm holds it half lit.
          const g = f.calm ? 0.5 : sway(f, i, 5 + hash1(i) * 4)
          put(f, i, g > 0.6 ? GLINT : MOTE, 0xe0ecff, k, 0.9 + 0.35 * g)
        } else {
          tint(f, i, mix(0xa8b8d8, 0x26304c, s), k)
          shade(f, i, 1 - 0.45 * s)
        }
      } else if (kind === WALL) {
        const x = f.x(i)
        const y = f.y(i)
        const lit = f.at(x + 1, y) === FLOOR || f.at(x, y - 1) === FLOOR
        tint(f, i, lit ? 0xb4c4e0 : 0x56648a, k, lit ? 0.95 : 0.7)
      }
    }
  },
}

/** Stars along the tops of the walls, as if the halls were open to a night sky. */
const starlit: LookDef = {
  id: 'starlit',
  label: 'Starlit wall tops',
  note: 'Starlit wall tops: dark indigo walls with stars along their tops, each brightening and dimming on its own slow clock.',
  why: 'the last stars you see before the underworld',
  depth: 2,
  paint(f) {
    const k = 0.5 + 0.45 * f.s
    const density = 0.14 + 0.22 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      const kind = f.kind[i]
      if (kind === FLOOR) {
        tint(f, i, 0x7880a8, k * 0.35)
        continue
      }
      if (kind !== WALL) continue
      if (f.top(i) && hash1(i * 4.41) < density) {
        const glyph = STARS[Math.floor(hash1(i * 7.3) * STARS.length)]
        const color = [0xfff4d0, 0xd8e4ff, 0xfff8f0, 0xc8d0ff][Math.floor(hash1(i * 2.2) * 4)]
        // Each star breathes on its own clock of 4 to 9 seconds; calm holds them all at rest.
        const b = f.calm ? 0.75 : 0.55 + 0.45 * sway(f, i, 4 + hash1(i * 9.9) * 5)
        put(f, i, glyph, color, Math.max(k, 0.85), b)
      } else tint(f, i, f.face(i) ? 0x40407c : 0x262650, Math.min(1, k + 0.25))
    }
  },
}

/** Frost creeps out from the walls over half a minute, with rime crystals at the edge. */
const frost: LookDef = {
  id: 'frost',
  label: 'Frost rime',
  note: 'Frost rime: frost creeps out from the walls over half a minute, and a few crystals catch the light.',
  why: 'where a pane of cold glass hangs in the dark',
  depth: 5,
  paint(f) {
    const k = 0.45 + 0.45 * f.s
    // A thin rim of frost is there from the start; it creeps out to its full reach in half a minute.
    const reach = (1 + 2 * f.s) * (0.35 + 0.65 * f.grow(30))
    for (let i = 0; i < f.kind.length; i++) {
      const kind = f.kind[i]
      if (kind === WALL) {
        tint(f, i, f.face(i) ? 0xb4d0e8 : 0x7890a8, k, 0.92)
        continue
      }
      if (kind !== FLOOR) continue
      const d = f.wallDist[i]
      // Each letter freezes at its own moment as the front passes, so the edge is ragged.
      const edge = reach - d + hash1(i * 6.7) * 0.9
      if (edge <= 0) {
        tint(f, i, 0x8a9cb0, k * 0.3)
        continue
      }
      const crystal = hash1(i * 2.9) < 0.08 + 0.1 * f.s
      const twinkle = f.calm ? 0.5 : sway(f, i, 6 + hash1(i * 1.9) * 4)
      if (crystal) put(f, i, CRYSTAL, 0xe8f6ff, k, 0.85 + 0.25 * twinkle)
      else put(f, i, RIME, 0xc4dcf0, k * Math.min(1, edge), 0.9)
    }
  },
}

/** Dust turning in the light around the hero: each mote lifts the floor letter it drifts over. */
const motes: LookDef = {
  id: 'motes',
  label: 'Dust motes',
  note: 'Dust motes: specks of dust drift slowly through your light, lifting each floor letter they cross.',
  why: 'where dust turns in your torchlight',
  depth: 6,
  paint(f) {
    const k = 0.45 + 0.45 * f.s
    // A faint warm cast inside the light, so the motes have something to float in.
    for (let i = 0; i < f.kind.length; i++) {
      if (f.kind[i] === FLOOR && f.seen(i)) tint(f, i, 0xc8b48c, k * 0.3 * Math.max(0, 1 - f.dist(i) / (f.tune.reach * 1.6)))
    }
    if (!f.hero) return
    const [hx, hy] = f.hero
    const R = f.tune.reach
    const n = Math.round(8 + 16 * f.s)
    for (let j = 0; j < n; j++) {
      // Each mote wanders a box around the hero on its own slow drift (about a letter a second).
      const vx = (hash1(j * 3.1) - 0.5) * 1.4
      const vy = (hash1(j * 5.7) - 0.5) * 0.6
      const span = R * 2
      const wx = (((hash1(j * 1.3) * span + vx * f.t) % span) + span) % span - R
      const wy = (((hash1(j * 2.9) * R + vy * f.t + Math.sin(f.t * 0.4 + j) * 0.6) % R) + R) % R - R / 2
      const x = Math.round(hx + wx)
      const y = Math.round(hy + wy)
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue
      const i = y * COLS + x
      if (f.kind[i] !== FLOOR || !f.seen(i)) continue
      const near = Math.max(0, 1 - f.dist(i) / (R * 1.4))
      if (near <= 0) continue
      put(f, i, MOTE, 0xfff0c8, Math.min(1, k + 0.3), 1 + 0.5 * near)
    }
  },
  particles: {
    rate: 0.8,
    make(f, rnd) {
      if (!f.hero) return null
      const i = f.floors[Math.floor(rnd() * f.floors.length)]
      if (i === undefined || f.dist(i) > f.tune.reach) return null
      return {
        x: f.x(i),
        y: f.y(i),
        p: { glyph: '·', color: 0xe8d8b0, life: 2.5 + rnd() * 1.5, vx: (rnd() - 0.5) * 0.4, vy: 0.15 + rnd() * 0.2, vz: 0, z: 1.2, scale: 0.3, spin: 0, gravity: 0 },
      }
    },
  },
}

export const SKY_LOOKS: LookDef[] = [sunlit, moonlit, frost, motes, starlit]
