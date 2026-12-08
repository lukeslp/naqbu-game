/** Frame generators: fire and light. Gibil's fire, Nusku's lamp, and the eye of Pazuzu. */
import { type FrameGen, noise3, shade, slopeChar } from './framegen'

const GROUP = 'Frames: fire and light'
const TAU = Math.PI * 2
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => t * t * (3 - 2 * t)

/** Smooth value noise, sampled between the integer lattice points of noise3. */
function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = ease(x - ix)
  const fy = ease(y - iy)
  return mix(mix(noise3(ix, iy, 7), noise3(ix + 1, iy, 7), fx),
    mix(noise3(ix, iy + 1, 7), noise3(ix + 1, iy + 1, 7), fx), fy)
}

/** Gibil's gently rising tongues of fire burn in a low bronze brazier. */
const gibilFire: FrameGen = {
  id: 'gibil-fire',
  label: 'Fire (Gibil)',
  title: 'Gibil',
  group: GROUP,
  note: 'Gibil burns in a bronze brazier, with gentle tongues of fire and drifting sparks.',
  colors: [0xff9a3c, 0xffe9a8, 0xc0451f, 0xa47b45],
  bright: true,
  period: 96,
  still: 0,
  make(w, h) {
    const cx = (w - 1) / 2
    const half = w * 0.3
    const rim = h - 2
    return (c, n) => {
      const t = ((n % 96) + 96) % 96
      for (let y = 0; y < rim; y++) {
        const rise = (rim - 1 - y) / (rim - 1)
        const width = half * (1 - rise * 0.45)
        for (let x = Math.ceil(cx - half); x <= Math.floor(cx + half); x++) {
          // Translate the noise upward, crossfading two copies one period apart.
          const nx = (x - cx) / Math.max(2, w * 0.055) + 13
          const ny = y / Math.max(2, h * 0.2)
          const f = mix(smoothNoise(nx, ny + t * 0.035), smoothNoise(nx, ny + (t - 96) * 0.035), t / 96)
          const side = Math.max(0, 1 - ((x - cx) / width) ** 2)
          const heat = side * (1 - rise * 0.9) * (0.55 + f * 0.9) - rise * (1 - f) * 0.85
          if (heat <= 0.07) continue
          const hot = Math.min(1, heat)
          c.put(x, y, shade('·:∴░▒▓█', hot), 0.25 + hot * 0.6, hot > 0.76 ? 1 : hot > 0.34 ? 0 : 2)
        }
      }
      for (let i = 0; i < 4; i++) {
        const age = ((t / 96 + i / 4) % 1)
        const x = Math.round(cx + Math.sin(i * 2.3) * half * 0.45 + Math.sin(age * TAU + i) * 1.5)
        const y = Math.round((rim - 2) * (1 - age))
        const k = 0.18 + Math.sin(age * Math.PI) * 0.45
        if (c.get(x, y) === ' ') c.put(x, y, i % 2 ? '·' : '•', k, 1)
      }
      const left = Math.ceil(cx - half)
      const right = Math.floor(cx + half)
      for (let x = left; x <= right; x++) c.put(x, rim, '▀', 0.8, 3)
      for (let x = left + 2; x <= right - 2; x++) c.put(x, h - 1, x === left + 2 || x === right - 2 ? '▄' : '█', 0.5, 3)
    }
  },
}

/** Nusku's small teardrop flame sways above the spout of a clay oil lamp. */
const nuskuLamp: FrameGen = {
  id: 'nusku-lamp',
  label: 'Lamp flame (Nusku)',
  title: 'Nusku',
  group: GROUP,
  note: 'A small flame sways on a clay oil lamp, with a faint halo and an occasional wisp of smoke.',
  colors: [0xffb347, 0xffefbd, 0xa0683a],
  period: 64,
  still: 0,
  make(w, h, aspect) {
    const width = Math.min(24, Math.max(9, Math.round(w * 0.32)))
    const left = Math.floor((w - width) / 2)
    const spout = left + width - 2
    const base = h - 3
    const height = Math.min(8, Math.max(2, Math.round(h * 0.28)))
    // A taller flame is a little wider too.
    const girth = Math.max(1.6, height * 0.5)
    return (c, n) => {
      const phase = TAU * n / 64
      const tall = height + 0.5 + 0.5 * Math.sin(phase * 2)
      for (let y = Math.max(0, base - Math.ceil(tall) - 2); y <= base; y++) {
        const up = base - y
        const bend = Math.sin(phase) * Math.min(1, up / tall)
        const center = spout + bend
        const radius = up < tall ? Math.max(0.35, Math.sin(Math.PI * (up + 0.7) / (tall + 1)) * girth) : 0
        for (let x = spout - Math.ceil(girth) - 2; x <= spout + Math.ceil(girth) + 2; x++) {
          const d = Math.abs(x - center)
          if (up < tall && d <= radius) {
            const core = up < tall * 0.6 && d < Math.max(0.6, radius * 0.4)
            c.put(x, y, core ? '▓' : d < radius * 0.65 ? '▒' : '░', core ? 0.85 : 0.7, core ? 1 : 0)
          } else if ((x + 2 * y) % 4 === 0 && Math.hypot(x - center, (up - tall * 0.45) / aspect) < tall / aspect * 0.7 + 1) {
            c.put(x, y, '·', 0.2, 0)
          }
        }
      }
      // A short smoke packet rises during the middle of the loop and fades at both ends.
      const age = ((n % 64) + 64) % 64 / 64
      if (age > 0.2 && age < 0.8) {
        const travel = (age - 0.2) / 0.6
        const sy = Math.round((base - height - 2) * (1 - travel))
        const sx = spout + Math.round(Math.sin(travel * Math.PI) * 2)
        c.put(sx, sy, '·', 0.16 + Math.sin(travel * Math.PI) * 0.1, 2)
      }
      for (let x = left + 1; x < left + width; x++) c.put(x, h - 2, x >= spout ? '▀' : '▄', 0.75, 2)
      for (let x = left + 2; x < spout; x++) c.put(x, h - 1, x === left + 2 || x === spout - 1 ? '▄' : '█', 0.6, 2)
    }
  },
}

/** Tiamat's sea green, blue, and violet plasma flows inside a dotted ellipse. */
const tiamatPlasma: FrameGen = {
  id: 'tiamat-plasma',
  label: 'Plasma (Tiamat)',
  title: 'Tiamat',
  group: GROUP,
  note: 'Sea green, blue, and violet waves flow slowly inside a dotted ellipse.',
  colors: [0x3fd0b0, 0x4a6cff, 0xb05cff],
  bright: true,
  period: 120,
  still: 0,
  make(w, h, aspect) {
    const cx = (w - 1) / 2
    const cy = (h - 1) / 2
    return (c, n) => {
      const t = TAU * n / 120
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const u = (x - cx) / cx
          const v = (y - cy) / cy
          const r = Math.hypot(u, v)
          if (r > 1) continue
          if (r > 1 - 0.8 / cy) {
            c.put(x, y, '·', 0.25, 0)
            continue
          }
          const radial = Math.hypot(x - cx, (y - cy) / aspect) / cx
          const value = 0.5 + (Math.sin(u * 5 + t) + Math.sin(v * 4 - t)
            + Math.sin((u + v) * 3 + t) + Math.sin(radial * 7 - t)) / 8
          c.put(x, y, shade(' ·░▒▓', value), 0.2 + value * 0.65, Math.min(2, Math.floor(value * 3)))
        }
      }
    }
  },
}

/** Pazuzu's amber eye scans its surroundings and closes once before looking ahead again. */
const pazuzuEye: FrameGen = {
  id: 'pazuzu-eye',
  label: 'Eye (Pazuzu)',
  title: 'Pazuzu',
  group: GROUP,
  note: 'Pazuzu looks left, right, and up beneath a heavy brow, then blinks and looks ahead.',
  colors: [0xc8d860, 0xff5040, 0x6f7a30],
  period: 96,
  still: 0,
  make(w, h, aspect) {
    const cx = (w - 1) / 2
    const cy = Math.round(h * 0.53)
    const rx = w * 0.35
    const ry = Math.max(1.6, h * 0.22)
    const looks = [[0, 0], [-1, 0], [0, 0], [1, 0], [0, -1], [0, 0], [0, 0]]
    return (c, n) => {
      const t = ((n % 96) + 96) % 96
      const segment = Math.min(5, Math.floor(t / 16))
      const f = ease(Math.max(0, Math.min(1, (t % 16 - 8) / 8)))
      const ix = Math.round(cx + mix(looks[segment][0], looks[segment + 1][0], f) * rx * 0.35)
      const iy = cy + Math.round(mix(looks[segment][1], looks[segment + 1][1], f) * ry * 0.3)
      const open = t >= 84 && t <= 90 ? Math.abs(t - 87) / 3 : 1
      const radius = Math.max(1, ry * 0.68 / aspect)
      for (let x = Math.ceil(cx - rx); x <= Math.floor(cx + rx); x++) {
        const u = (x - cx) / rx
        const arch = (1 - u * u) * ry
        const top = Math.round(cy - arch * open)
        const bottom = Math.round(cy + arch * open)
        c.put(x, Math.round(cy - arch - 1), '▄', 0.65, 2)
        for (let y = top + 1; y < bottom; y++) {
          const d = Math.hypot(x - ix, (y - iy) / aspect)
          if (h <= 10) {
            if (x === ix && y === iy) c.put(x, y, '◉', 1, 1)
          } else if (d <= radius) {
            if (d >= radius * 0.58) c.put(x, y, '○', 0.85, 0)
            else c.put(x, y, '●', 0.95, 1)
          }
        }
        const slope = 2 * ry * u * open / rx / aspect
        c.put(x, top, slopeChar(1, slope), 0.85, 0)
        if (bottom !== top) c.put(x, bottom, slopeChar(1, -slope), 0.65, 0)
      }
    }
  },
}

export const GENS: FrameGen[] = [gibilFire, nuskuLamp, tiamatPlasma, pazuzuEye]
