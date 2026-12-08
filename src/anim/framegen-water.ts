/** Frame generators: water. Enki's sweet waters, the tide, rain on a canal and the Tigris. */
import { type FrameGen, noise3, rng } from './framegen'

const GROUP = 'Frames: water'
const TAU = Math.PI * 2

/** Enki's still water catches five drops, each sending a round ring out across the surface. */
const ripple: FrameGen = {
  id: 'enki-ripple',
  label: 'Water ripple (Enki)',
  title: 'Enki',
  group: GROUP,
  note: "Drops fall into Enki's still water, leaving rings that spread and fade.",
  colors: [0x6fc8ff, 0xe8f8ff, 0x3a6a9a],
  period: 96,
  still: 32,
  make(w, h, aspect) {
    const speed = Math.min(w, h / aspect) / 100
    return (c, n) => {
      const t = n % 96
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const grain = noise3(x, y, 12)
          if (grain < 0.18) c.put(x, y, '·', 0.18 + grain * 0.38, 2)
        }
      }
      const rand = rng(718)
      for (let drop = 0; drop < 5; drop++) {
        const dx = Math.round((0.15 + rand() * 0.7) * (w - 1))
        const dy = Math.round((0.15 + rand() * 0.7) * (h - 1))
        const start = drop * 19 + Math.floor(rand() * 8)
        // The previous period's drops keep their rings when the loop wraps.
        for (const shift of [0, -96]) {
          const age = t - start - shift
          if (age < 0 || age >= 56) continue
          if (age === 0) {
            c.put(dx, dy, '•', 0.95, 1)
            continue
          }
          const radius = age * speed
          const fade = 1 - age / 56
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const edge = Math.abs(Math.hypot(x - dx, (y - dy) / aspect) - radius)
              if (edge > 1.1) continue
              const k = 0.15 + 0.65 * fade * (1 - edge / 1.1)
              if (k > c.level(x, y)) c.put(x, y, edge < 0.36 ? '○' : edge < 0.75 ? '◌' : '·', k, edge < 0.36 ? 1 : 0)
            }
          }
        }
      }
    }
  },
}

/** Apsû rises and falls against a sandy slope while little waves wash toward the shore. */
const tide: FrameGen = {
  id: 'apsu-tide',
  label: 'Tide (Apsû)',
  title: 'Apsû',
  group: GROUP,
  note: 'The tide rises and falls against a sandy shore, with a thin wash of white foam.',
  colors: [0x4aa0d8, 0xe8f8ff, 0xc8a96a],
  bright: true,
  period: 120,
  still: 24,
  make(w, h) {
    return (c, n) => {
      const phase = (n % 120) / 120 * TAU
      const level = h * (0.53 + 0.125 * Math.sin(phase))
      for (let x = 0; x < w; x++) {
        const beach = h * (1.65 - 1.48 * x / (w - 1))
        const wave = Math.sin(x / w * TAU * 3 - phase * 5)
        const surface = level + wave * 0.35
        const row = Math.round(surface)
        for (let y = 0; y < h; y++) {
          if (y >= beach) {
            c.put(x, y, y - beach < 0.5 ? '▄' : y - beach < 1 ? '▀' : y - beach < 2.5 ? '▓' : '▒', y - beach < 2.5 ? 0.55 : 0.4, 2)
          } else if (y > row) {
            c.put(x, y, '≈', 0.25 + noise3(x, y, 6) * 0.15, 0)
          }
        }
        if (surface < beach) c.put(x, row, wave > 0.35 ? '∿' : wave < -0.35 ? '~' : '≈', 0.65, 0)
        // A narrow wash follows the waterline a little way up the sand.
        const wash = 0.7 + 0.35 * Math.sin(phase * 5)
        if (Math.abs(beach - surface) < wash) c.put(x, Math.round(beach), '·', 0.8, 1)
      }
    }
  },
}

/** Light rain falls between reeds and leaves little spreading rings on a quiet canal. */
const canalRain: FrameGen = {
  id: 'canal-rain',
  label: 'Rain on a canal',
  title: 'the canal',
  group: GROUP,
  note: 'Light rain falls on a reed-lined canal, leaving small splashes and fading rings.',
  colors: [0x5aa8d8, 0xcfe6ff, 0x8a7a5a],
  period: 96,
  still: 26,
  make(w, h, aspect) {
    const bank = Math.floor(h * 2 / 3)
    const count = Math.max(1, Math.floor(w * bank / 30))
    return (c, n) => {
      for (let y = bank; y < h; y++) {
        for (let x = 0; x < w; x++) c.put(x, y, y === bank ? '▀' : '≈', y === bank ? 0.5 : 0.3, y === bank ? 2 : 0)
      }
      const rand = rng(4401)
      for (let i = 0; i < count; i++) {
        const x = 2 + Math.floor(rand() * (w - 4))
        const target = bank + 1 + Math.floor(rand() * (h - bank - 1))
        const cycle = i % 2 === 0 ? 24 : 32
        const age = (n + Math.floor(rand() * cycle)) % cycle
        const fall = cycle - 5
        if (age < fall) {
          const y = Math.floor(age / fall * target)
          c.put(x, y, '│', 0.45, 1)
          if (y > 0) c.put(x, y - 1, '·', 0.23, 1)
        } else {
          const splash = age - fall
          if (splash === 0) c.put(x, target, '·', 0.75, 1)
          else if (splash <= 3) {
            const radius = splash * 0.65
            for (let yy = Math.max(bank + 1, target - 1); yy <= Math.min(h - 1, target + 1); yy++) {
              for (let xx = x - 2; xx <= x + 2; xx++) {
                if (Math.abs(Math.hypot(xx - x, (yy - target) / aspect) - radius) < 0.6) {
                  c.put(xx, yy, splash === 1 ? '○' : '◌', 0.65 - splash * 0.13, 1)
                }
              }
            }
          }
        }
      }
      for (const x of [1, 3, w - 4, w - 2]) {
        c.put(x, bank - 1, '│', 0.5, 2)
        c.put(x, bank - 2, x % 2 === 0 ? '∆' : '▲', 0.6, 2)
      }
    }
  },
}

/** The Tigris winds between green banks, carrying a few pale glints steadily downstream. */
const river: FrameGen = {
  id: 'idigna-river',
  label: 'River (Idigna)',
  title: 'Idigna',
  group: GROUP,
  note: 'The Tigris (Idigna) winds between green banks as ripples and pale glints drift downstream.',
  colors: [0x4f9fe0, 0xd8f0ff, 0x6a9a4a],
  period: 96,
  still: 24,
  make(w, h) {
    const half = h / 6
    const center = (x: number) => (h - 1) / 2 + Math.sin(x / w * TAU - 0.5) * h * 0.18
    return (c, n) => {
      const travel = (n % 96) / 96
      for (let x = 0; x < w; x++) {
        const mid = center(x)
        const upper = Math.round(mid - half)
        const lower = Math.round(mid + half)
        for (let y = 0; y < h; y++) {
          if (y === upper || y === lower) c.put(x, y, y === upper ? '▄' : '▀', 0.5, 2)
          else if (y > upper && y < lower) {
            const flow = Math.sin(TAU * (x / w * 8 - travel * 8) + (y - mid) * 1.8)
            c.put(x, y, flow > 0.2 ? '~' : '≈', 0.29 + (flow + 1) * 0.08, 0)
          } else if (Math.abs(y - mid) < half + 2 && noise3(x, y, 41) < 0.4) {
            c.put(x, y, '·', 0.28, 2)
          }
        }
        if (x % 11 === 4 && upper > 0) c.put(x, upper - 1, '│', 0.5, 2)
      }
      for (let i = 0; i < 5; i++) {
        const x = Math.floor(((travel + i / 5) % 1) * w)
        const y = Math.round(center(x) + Math.sin(i * 2.4) * half * 0.45)
        c.put(x, y, '∿', 0.72, 1)
      }
    }
  },
}

export const GENS: FrameGen[] = [ripple, tide, canalRain, river]
