/**
 * Depth looks, part one: scribes, builders and temples. Each look restyles only the map's floor
 * '.' and wall '#' letters (look-kit.ts enforces the rules) and is an audition for a future
 * per-depth graphics era. More looks live in looks-nature.ts, looks-sky.ts and looks-kur.ts;
 * `LOOKS` gathers them all for the lab, shallowest first.
 */
import { hash1 } from './layer'
import { FLOOR, WALL, type LookDef, glyphs, mix, put, shade, tint } from './look-kit'
import { NATURE_LOOKS } from './looks-nature'
import { SKY_LOOKS } from './looks-sky'
import { KUR_LOOKS } from './looks-kur'

const [RULE, PRINT, BRICK] = glyphs('─▼▀')

/** Clay-pressed wedges: horizontal, vertical and the corner wedge (Winkelhaken). */
const WEDGES = glyphs('▶▶▶▼▼▼◁▷▽')

/** Cuneiform walls: the faces of the walls fill with pressed wedges, like lines on a tablet. */
const cuneiform: LookDef = {
  id: 'cuneiform',
  label: 'Cuneiform walls',
  note: 'Cuneiform walls: wedges pressed into the wall faces, and now and then a scribe presses a new one near you.',
  why: 'where scribes cut their styluses',
  depth: 1,
  paint(f) {
    const k = 0.45 + 0.45 * f.s
    const density = 0.25 + 0.5 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      const kind = f.kind[i]
      if (kind === WALL) {
        if (!f.face(i)) {
          tint(f, i, 0x8a6e50, k * 0.7)
          continue
        }
        if (hash1(i * 0.77) > density) {
          tint(f, i, 0xb09070, k)
          continue
        }
        // A slow stylus: now and then a wedge near you is pressed again and fades back.
        let g = WEDGES[Math.floor(hash1(i * 1.13) * WEDGES.length)]
        let bright = 1
        if (!f.calm && f.dist(i) < f.tune.reach * 1.5 && f.seen(i)) {
          const clock = f.t / 4.5 + hash1(i * 0.37) * 9
          const slot = Math.floor(clock)
          if (hash1(i * 5.1 + slot * 3.3) < 0.05) {
            const phase = clock % 1
            bright = 1 + 0.35 * Math.max(0, 1 - phase * 3)
            if (phase < 0.12) g = WEDGES[Math.floor(hash1(i * 2.7 + slot) * WEDGES.length)]
          }
        }
        put(f, i, g, 0xd0a878, k, 0.9 * bright)
      } else if (kind === FLOOR) tint(f, i, 0x8a7a62, k * 0.4)
    }
  },
}

/**
 * Clay tablet: the floor is soft clay ruled into lines, and your steps press wedges into it. The
 * clay dries from dark to pale over a minute; the prints smooth over after half a minute.
 */
const tablet: LookDef = {
  id: 'tablet',
  label: 'Clay tablet',
  note: 'Clay tablet: a ruled floor of wet clay that takes your footprints and dries pale over a minute.',
  why: 'the city of Enki, god of wisdom and craft',
  depth: 0,
  paint(f) {
    const k = 0.45 + 0.45 * f.s
    const dry = f.grow(60)
    const clay = mix(0x8a6444, 0xc8a47c, dry)
    for (let i = 0; i < f.kind.length; i++) {
      const kind = f.kind[i]
      if (kind === WALL) tint(f, i, mix(clay, 0xe0c8a0, 0.3), k * (f.face(i) ? 0.9 : 0.6))
      else if (kind === FLOOR) {
        // Every fourth row is a ruled line, as on a school tablet.
        if (f.y(i) % 4 === 1) put(f, i, RULE, clay, k * 0.8, 0.55)
        else tint(f, i, clay, k * 0.6)
      }
    }
    for (const { i, at } of f.trail) {
      if (f.kind[i] !== FLOOR) continue
      const age = f.calm ? 0 : f.elapsed - at
      const left = 1 - age / 30
      if (left <= 0) continue
      put(f, i, PRINT, mix(clay, 0x4a3020, 0.5), Math.min(1, left * 2) * (0.6 + 0.4 * f.s), 1.1)
    }
  },
}

/** Mud brick: the walls are laid in courses of sun-dried brick, each brick a slightly different tone. */
const mudbrick: LookDef = {
  id: 'mudbrick',
  label: 'Mud brick',
  note: 'Mud brick: walls laid in courses of sun-dried brick, each brick a slightly different tone.',
  why: 'the first city, built of mud brick',
  depth: 0,
  paint(f) {
    const k = 0.5 + 0.45 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      const kind = f.kind[i]
      if (kind === WALL) {
        const x = f.x(i)
        const y = f.y(i)
        // Bricks three letters long, every other course offset; the top half of each letter is the
        // brick and the dark lower half is the mortar between courses.
        const run = x + (y % 2 ? 2 : 0)
        const brick = Math.floor(run / 3) * 31 + y * 57
        const joint = run % 3 === 0
        const tone = joint ? 0x7a6048 : mix(0xa8805a, 0xd4ac78, hash1(brick * 0.913))
        put(f, i, BRICK, tone, k, f.face(i) ? 1 : 0.75)
      } else if (kind === FLOOR) tint(f, i, 0x9a8466, k * 0.35)
    }
  },
}

/** Worn blue-gray stone: quiet, fixed tones, while the dream moves walls out of the light. */
const ishtar: LookDef = {
  id: 'ishtar',
  label: 'Worn gate stone',
  note: 'Worn gate stone: subdued blue-gray walls above a dim slate floor. The colors hold still.',
  why: 'which Inanna passed on her way down',
  depth: 3,
  paint(f) {
    const k = 0.78 + 0.22 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      if (f.kind[i] === WALL) {
        const tone = mix(0x536d82, 0x738e94, hash1(i * 0.913))
        tint(f, i, tone, k, f.face(i) ? 1 : 0.82)
      } else if (f.kind[i] === FLOOR) tint(f, i, 0x45545e, k)
    }
  },
}

/** Torch flicker: a warm pool around the hero whose brightness drifts, slowly and letter by letter. */
const torch: LookDef = {
  id: 'torch',
  label: 'Torch flicker',
  note: 'Torch flicker: a warm pool of light around you that wavers slowly, letter by letter, never a strobe.',
  why: 'where your torch is the only sun',
  depth: 6,
  paint(f) {
    const R = f.tune.reach
    const amp = 0.05 + 0.12 * f.s
    // The whole flame breathes (under half a beat a second), and each letter has its own drift.
    const flame = Math.sin(f.t * 1.7) * 0.45 + Math.sin(f.t * 2.9 + 1.3) * 0.3 + Math.sin(f.t * 0.6) * 0.25
    const radius = R * (1 + 0.05 * flame)
    for (let i = 0; i < f.kind.length; i++) {
      if (!f.kind[i]) continue
      const near = Math.max(0, 1 - f.dist(i) / radius)
      if (near <= 0 || !f.seen(i)) {
        shade(f, i, 0.82)
        continue
      }
      const own = Math.sin(f.t * 1.3 + hash1(i * 7.7) * 6.28) * 0.6 + Math.sin(f.t * 2.1 + hash1(i * 3.1) * 6.28) * 0.4
      tint(f, i, 0xffc070, near * near * (0.25 + 0.45 * f.s))
      shade(f, i, 0.82 + 0.18 * Math.sqrt(near) + amp * near * (flame * 0.6 + own * 0.4))
    }
  },
}

export const SCRIBE_LOOKS: LookDef[] = [cuneiform, tablet, mudbrick, ishtar, torch]

/** Every depth look, shallowest depth first (a stable sort keeps each file's order). */
export const LOOKS: LookDef[] = [...SCRIBE_LOOKS, ...NATURE_LOOKS, ...SKY_LOOKS, ...KUR_LOOKS].sort((a, b) => a.depth - b.depth)
