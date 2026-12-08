/**
 * Depth looks, part two: water and growing things. Reeds, sand, the Abzu's channels, the Flood,
 * Dilmun's vines, the cedar forest and the Garden of Jewels. Like every look, these tint only
 * floor '.' and wall '#' letters.
 */
import { COLS } from '../core/term'
import { hash1 } from './layer'
import { FLOOR, WALL, type LookDef, type LookFrame, glyphs, mix, noise2, pick, put, tint } from './look-kit'

const [REED, STEM, , RIPPLE, PILE, WATER, CREST, LEAF, CURL, CEDAR, SAPLING, NEEDLE] = glyphs('";/:∴≈∿%&▲△·')

/** Damp ground and scattered reeds along the marsh walls. */
const reeds: LookDef = {
  id: 'reeds',
  label: 'Reed marsh',
  note: 'Reed marsh: reeds stand thick along the walls, and a gust bends some of them now and then.',
  depth: 1,
  paint(f) {
    const k = 0.4 + 0.5 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      if (f.kind[i] === WALL) {
        // Wall faces over the marsh take an olive green at their feet, the rest a dry reed tan.
        tint(f, i, f.face(i) ? 0x8aa060 : 0xb0a070, k * (f.face(i) ? 0.55 : 0.3))
      } else if (f.kind[i] === FLOOR) {
        // A floor letter stays a floor letter (a reed mark would read as an item), so the reeds
        // are color: bright reed green, thickest along the walls, swaying brighter as a gust passes.
        const near = f.wallDist[i] <= 2
        const density = (0.1 + 0.16 * f.s) * (near ? 2.2 : 1)
        if (hash1(i * 2.17) < density) {
          const gust = f.calm ? 0 : Math.max(0, Math.sin(f.t * 0.9 - f.x(i) * 0.22 + hash1(i * 7.19) * 0.8) - 0.55) / 0.45
          tint(f, i, mix(0x8ac050, 0xd8e890, gust * 0.6), Math.min(1, k * 1.5), 1.25 + 0.35 * gust)
        } else tint(f, i, 0x6a8a58, k * (near ? 0.6 : 0.3))
      }
    }
  },
}

/** Sand ripples below weathered sandstone, with darker rock behind the wall faces. */
const sand: LookDef = {
  id: 'sand',
  label: 'Sand drift',
  note: 'Sand drift: slow ochre ripples cross the floor beneath pale, weathered sandstone walls and a faint grain of windblown sand.',
  why: 'a long, dry road',
  depth: 4,
  paint(f) {
    const k = 0.72 + 0.28 * f.s
    const threshold = 0.85 - 0.2 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      if (f.kind[i] === WALL) {
        const x = f.x(i), y = f.y(i)
        const strata = noise2(x * 0.09, y * 0.38, 17)
        const face = f.face(i)
        tint(f, i, face ? mix(0x997258, 0xcfbd95, strata) : mix(0x4a4540, 0x76624e, strata), k, face ? 1 : 0.82)
      } else if (f.kind[i] === FLOOR) {
        const x = f.x(i)
        const y = f.y(i)
        const r = Math.sin(x * 0.9 + y * 0.35 - f.t * 0.25) * 0.7
          + (noise2(x * 0.25, y * 0.45, 2) * 2 - 1) * 0.3
        // Tiny fixed offsets stagger neighboring letters as each ripple passes.
        const ownThreshold = threshold + hash1(i * 4.13) * 0.08
        if (f.at(x - 1, y) === WALL && hash1(i * 2.61) < 0.35 + 0.4 * f.s) put(f, i, PILE, 0xc8a868, k)
        else if (r > ownThreshold) put(f, i, r > ownThreshold + 0.12 ? PILE : RIPPLE, 0xc8a868, k)
        else tint(f, i, mix(0x75634c, 0x99805a, noise2(x * 0.2, y * 0.23, 8)), k * 0.8)
      }
    }
  },
  particles: {
    rate: 0.6,
    make(f, rnd) {
      if (!f.hero) return null
      const i = pick(f.floors, rnd, j => f.kind[j] === FLOOR && f.dist(j) <= f.tune.reach)
      if (i < 0) return null
      return {
        x: f.x(i),
        y: f.y(i),
        p: {
          glyph: '·',
          color: 0xa08858,
          life: 1.2 + rnd() * 0.8,
          vx: 2 + rnd(),
          vy: rnd() * 0.2 - 0.1,
          vz: 0,
          z: 0,
          scale: 0.3,
          spin: 0,
          gravity: 0,
        },
      }
    },
  },
}

function canalWater(f: LookFrame, x: number, y: number): boolean {
  return f.at(x, y) === FLOOR && noise2(x * 0.12, y * 0.35, 4) > 0.62 - 0.12 * f.s
}

function waterNeighbors(f: LookFrame, x: number, y: number): number {
  let count = 0
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && canalWater(f, x + dx, y + dy)) count++
    }
  }
  return count
}

/** Meandering fresh water channels with green banks and slow crests. */
const canals: LookDef = {
  id: 'canals',
  label: 'Abzu canals',
  note: 'Abzu canals: channels of slow fresh water wind through the halls between green banks.',
  why: 'the sweet water under Eridu',
  depth: 10,
  paint(f) {
    const k = 0.4 + 0.5 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      if (f.kind[i] === WALL) {
        tint(f, i, 0x8aa0b8, k * 0.3)
      } else if (f.kind[i] === FLOOR) {
        const x = f.x(i)
        const y = f.y(i)
        if (canalWater(f, x, y)) {
          const crest = Math.sin(x * 0.8 - f.t * 0.7 + y * 1.9) > 0.75
          put(f, i, crest ? CREST : WATER, crest ? 0x80b4e0 : 0x3a6ab8, Math.min(1, k + 0.25), crest ? 0.85 : 1)
        } else if (waterNeighbors(f, x, y) > 0) tint(f, i, 0x58a070, Math.min(1, k + 0.1))
      }
    }
  },
}

/**
 * Floodwater stands along the walls, one to three letters deep with the strength option, and a
 * line of foam laps at its edge: a slow wave runs along the shore, so the foam comes and goes.
 */
const flood: LookDef = {
  id: 'flood',
  label: 'Flooded edges',
  note: 'Flooded edges: water stands along the walls, and foam laps at its edge on a slow tide.',
  why: 'the water that no hand may touch',
  depth: 8,
  paint(f) {
    const k = 0.55 + 0.4 * f.s
    const deep = 1 + Math.round(f.s * 2)
    for (let i = 0; i < f.kind.length; i++) {
      if (f.kind[i] === WALL) {
        tint(f, i, f.face(i) ? 0x7898a8 : 0x5a6a78, k * 0.6)
        continue
      }
      if (f.kind[i] !== FLOOR) continue
      const d = f.wallDist[i]
      // The tide: a wave about twenty letters long that takes fourteen seconds to pass.
      const tide = f.calm ? 0.5 : 0.5 + 0.5 * Math.sin((f.t / 14) * Math.PI * 2 - f.x(i) * 0.3 - f.y(i) * 0.6)
      if (d < deep || (d === deep && tide > 0.35)) put(f, i, WATER, d === 1 ? 0x2e6a9a : 0x3c7eaa, k)
      else if (d === deep + (tide > 0.35 ? 1 : 0) && tide > 0.15) put(f, i, CREST, 0x9cc4dc, k * (0.5 + 0.5 * tide), 0.8)
    }
  },
}

/**
 * Seeping water at Ganzir, the gate of the underworld: the gate walls are wet and run with slow
 * seeps, water pools along their feet, a glint drifts through the pools, and a little mist rises
 * off them. Tint only, so walls and floors keep their letters.
 */
const seep: LookDef = {
  id: 'seep',
  label: 'Seeping water',
  note: 'Seeping water: the walls run wet, water pools along their feet with a slow glint passing through it, and mist rises off the pools.',
  why: 'where water seeps through the gate of the underworld',
  depth: 2,
  paint(f) {
    const k = 0.45 + 0.4 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      const x = f.x(i)
      const y = f.y(i)
      if (f.kind[i] === WALL) {
        if (!f.face(i)) {
          tint(f, i, 0x2c4c5a, k * 0.55)
          continue
        }
        // Seeps: a few wall faces run darker and wetter, each brightening slowly as water runs down it.
        const seepHere = hash1(x * 0.73 + y * 1.37) < 0.22 + 0.12 * f.s
        const run = f.calm ? 0.5 : 0.5 + 0.5 * Math.sin(f.t * 0.7 + hash1(x * 3.1 + y) * 6.28)
        tint(f, i, seepHere ? mix(0x2a6a80, 0x6ab0c8, run * 0.6) : 0x3a5e6c, k * (seepHere ? 0.75 : 0.5))
        continue
      }
      if (f.kind[i] !== FLOOR) continue
      // Pools: the floor along the walls takes the water's color, and a glint drifts through them.
      // Strong and bright enough to stay blue through 100 ft's sixteen colors, where a faint tint
      // snaps back to gray.
      if (f.wallDist[i] === 1) {
        const glint = f.calm ? 0 : Math.max(0, Math.sin(f.t / 6 * Math.PI * 2 - x * 0.22 - y * 0.4)) ** 6
        tint(f, i, mix(0x3a8ac0, 0xc8ecff, glint * 0.7), Math.min(1, k * 1.35 + 0.2 * glint), 1.2 + 0.4 * glint)
      } else if (f.wallDist[i] === 2) tint(f, i, 0x3a7ea8, k * 0.6, 1.1)
    }
  },
  particles: {
    rate: 0.5,
    make(f, rnd) {
      if (!f.hero) return null
      // Mist off a pool near the hero, rising slowly and drifting.
      const i = pick(f.floors, rnd, j => f.kind[j] === FLOOR && f.wallDist[j] === 1 && f.dist(j) <= f.tune.reach)
      if (i < 0) return null
      return {
        x: f.x(i),
        y: f.y(i),
        p: { glyph: '·', color: 0xa8cad8, life: 2.2 + rnd() * 1.2, vx: rnd() * 0.4 - 0.2, vy: -0.25 - rnd() * 0.2, vz: 0, z: 0, scale: 0.35, spin: 0, gravity: 0 },
      }
    },
  },
}

function vineWall(f: LookFrame, x: number, y: number): boolean {
  if (f.at(x, y) !== WALL || !f.face(y * COLS + x)) return false
  return noise2(x * 0.3, y * 0.5, 9) > 0.62 - 0.17 * f.s
}

/** Leaf clusters cover walls, with hanging tendrils and sparse grass below. */
const vines: LookDef = {
  id: 'vines',
  label: 'Overgrown (Dilmun)',
  note: 'Overgrown: vines from Dilmun, the garden at the edge of the world, cover the walls and trail onto the floor.',
  why: "at the end of the sun's road",
  depth: 7,
  paint(f) {
    const k = 0.4 + 0.5 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      if (!f.kind[i]) continue
      const x = f.x(i)
      const y = f.y(i)
      if (f.kind[i] === WALL) {
        if (vineWall(f, x, y)) {
          const baseLeaf = hash1(i * 2.71) < 0.5
          const slot = Math.floor(f.t / 6 + hash1(i) * 10)
          const swap = hash1(i * 3 + slot) < 0.15
          put(f, i, baseLeaf !== swap ? LEAF : CURL, 0x4a9a40, Math.min(1, k + 0.25))
        } else tint(f, i, 0x6a8a5a, k * 0.4)
      } else if (f.kind[i] === FLOOR) {
        if (vineWall(f, x, y - 1) && hash1(i * 4.37) < 0.5) {
          put(f, i, STEM, 0x5a8a48, Math.min(1, k + 0.2))
        } else if (f.wallDist[i] > 1 && hash1(i * 6.11) < 0.03 + 0.05 * f.s) {
          put(f, i, REED, 0x7a9a50, Math.min(1, k + 0.2))
        }
      }
    }
  },
}

/**
 * The Cedar Forest that Gilgamesh and Enkidu walked into to face Humbaba: the walls become ranks of
 * cedars (triangles, fitting for the polygon era), and the floor is a carpet of needles. A slow
 * wind moves through the treetops.
 */
const cedars: LookDef = {
  id: 'cedars',
  label: 'Cedar forest',
  note: "Cedar forest: the walls become Humbaba's cedars, the floor turns to needles, and a slow wind crosses the trees.",
  why: 'where the trees bear carnelian and lapis',
  depth: 7,
  paint(f) {
    const k = 0.5 + 0.45 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      const kind = f.kind[i]
      const x = f.x(i)
      const y = f.y(i)
      if (kind === WALL) {
        // Quiet keeps deep rock as dark stone; stronger settings plant the whole forest.
        if (!f.face(i) && f.s < 0.6) {
          tint(f, i, 0x2a4030, k)
          continue
        }
        // A gust crosses the forest every ten seconds or so, lightening the trees it passes.
        const gust = f.calm ? 0 : Math.max(0, Math.sin(f.t * 0.6 - x * 0.18 + y * 0.1)) ** 6
        const tone = mix(0x2e6a3a, 0x4e9050, hash1(i * 3.3))
        put(f, i, hash1(i * 6.1) < 0.12 ? SAPLING : CEDAR, mix(tone, 0x8cc070, gust * 0.5), k, f.face(i) ? 1 : 0.7)
      } else if (kind === FLOOR) {
        if (hash1(i * 2.2) < 0.12 + 0.12 * f.s) put(f, i, NEEDLE, 0x8a7448, k)
        else tint(f, i, 0x6a6040, k * 0.5)
      }
    }
  },
}

/** Quiet lapis and teal stone, with a few warm seams catching the light. */
const jewels: LookDef = {
  id: 'jewels',
  label: 'Moonlit jewels',
  note: 'Moonlit jewels: lapis and teal walls hold a few warm gold glints above a dim blue-gray floor.',
  why: 'the garden at the end of the sun\'s road',
  depth: 7,
  paint(f) {
    const k = 0.78 + 0.22 * f.s
    for (let i = 0; i < f.kind.length; i++) {
      const kind = f.kind[i]
      if (kind !== WALL && kind !== FLOOR) continue
      const tone = noise2(f.x(i) * 0.16, f.y(i) * 0.27, 11)
      if (kind === FLOOR) {
        tint(f, i, mix(0x415662, 0x4d6973, tone * 0.35), k)
        continue
      }
      const face = f.face(i)
      const gold = face && f.seen(i) && hash1(i * 3.17) < 0.04
      // The colors hold still; Dumuzi's dream moves the walls with distance and light.
      tint(f, i, gold ? 0xc6ab74 : mix(0x657ba3, 0x649b9c, tone), k, face ? 1 : 0.82)
    }
  },
}

export const NATURE_LOOKS: LookDef[] = [reeds, seep, sand, vines, flood, cedars, jewels, canals]
