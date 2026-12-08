/** Frame generators: the sky. Šamaš the sun, Sin the moon, Ištar's star and their company. */
import { type FrameGen, noise3, polar, rng, shade, slopeChar } from './framegen'

const GROUP = 'Frames: sky'
const TAU = Math.PI * 2

/** Šamaš: a glowing disk with straight rays turning slowly and dotted heat rays running outward. */
const sun: FrameGen = {
  id: 'samas-sun',
  label: 'Šamaš sun (rays)',
  title: 'Šamaš',
  group: GROUP,
  note: 'Šamaš, the sun: straight rays turn slowly, heat runs out along the dotted ones.',
  colors: [0xffc54d, 0xfff0bf, 0xd77f2a],
  bright: true,
  period: 96,
  make(w, h, aspect) {
    const p = polar(w, h, aspect)
    const r0 = p.R * 0.34
    const rays = 16
    return (c, n) => {
      const turn = (n / 96) * (TAU / (rays / 2))
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const [, , d, a] = p.at(x, y)
          if (d <= r0) {
            const k = d / r0
            c.put(x, y, k < 0.45 ? '█' : k < 0.8 ? '▓' : '▒', 0.8 - k * 0.3, 1)
            continue
          }
          if (d > p.R + 0.5) continue
          const step = TAU / rays
          const j = Math.round((a - turn) / step)
          const off = Math.sin(a - turn - j * step) * d
          const fade = 1 - ((d - r0) / (p.R - r0)) * 0.65
          if (((j % 2) + 2) % 2 === 0) {
            if (Math.abs(off) < 0.55) c.put(x, y, slopeChar(Math.cos(turn + j * step), Math.sin(turn + j * step)), fade, 0)
          } else if (Math.abs(off) < 0.6 && d < p.R * 0.85) {
            // Heat: dots that run outward along the ray, a step per frame.
            const pulse = (((d - n * 0.5) % 3) + 3) % 3
            if (pulse < 1) c.put(x, y, '•', fade * 0.9, 2)
            else if (pulse < 2) c.put(x, y, '·', fade * 0.6, 2)
          }
        }
      }
      c.put(Math.round(p.cx), Math.round(p.cy), '✦', 0.9, 0)
    }
  },
}

/** Sin, the moon: a full cycle of phases, with the dark of the disk faintly there. */
const PHASES = ['new moon', 'waxing crescent', 'first quarter', 'waxing gibbous', 'full moon', 'waning gibbous', 'last quarter', 'waning crescent']
const moon: FrameGen = {
  id: 'sin-moon',
  label: "Sin's moon (phases)",
  title: 'Sin',
  group: GROUP,
  note: 'Sin, the moon, waxes to full and wanes again; the unlit part stays faintly visible.',
  colors: [0xdfe6ff, 0xffffff, 0x6f7aa0],
  bright: true,
  period: 64,
  still: 10,
  make(w, h, aspect) {
    const label = h >= 12
    const p = polar(w, label ? h - 2 : h, aspect)
    const r = p.R * 0.88
    return (c, n) => {
      const ph = n / 64
      for (let y = 0; y < (label ? h - 2 : h); y++) {
        for (let x = 0; x < w; x++) {
          const [dx, dy, d] = p.at(x, y)
          if (d > r) continue
          const u = dx / r
          const v = dy / r
          const xt = Math.cos(TAU * ph) * Math.sqrt(Math.max(0, 1 - v * v))
          const lit = ph <= 0.5 ? u > xt : u < -xt
          if (lit) {
            const limb = Math.sqrt(Math.max(0, 1 - u * u - v * v))
            const sea = noise3(x * 3 + 1, y * 5 + 2) < 0.18
            c.put(x, y, sea ? '▒' : shade('▒▓█', 0.25 + limb * 0.75), 0.45 + limb * 0.35, sea ? 2 : 0)
          } else if (d > r - 1.2 || noise3(x, y, 7) < 0.12) c.put(x, y, '·', 0.3, 2)
        }
      }
      if (label) c.center(h - 1, PHASES[Math.round(ph * 8) % 8], 0.75, 2)
    }
  },
}

/** The star spinner: a ring of glyphs chased by a bright head, a star at the center counting. */
const SPIN = '·✢✣✶✷✸✹✺✻✼✽'
const spinner: FrameGen = {
  id: 'star-spinner',
  label: 'Star spinner (·✢✶✻✽)',
  title: 'spinner',
  group: GROUP,
  note: 'A spinner made of star glyphs: a bright head chases around the ring while the center cycles.',
  colors: [0xb8f0c8, 0xffffff, 0x5f9f74],
  period: 60,
  make(w, h, aspect) {
    const p = polar(w, h, aspect)
    const spots = 12
    const ring = Math.max(2.5, p.R * 0.7)
    const pong = [...SPIN, ...[...SPIN].reverse().slice(1, -1)]
    return (c, n) => {
      for (let i = 0; i < spots; i++) {
        const [x, y] = p.cell(ring, (i / spots) * TAU - Math.PI / 2)
        const behind = (((n % spots) - i) % spots + spots) % spots
        const g = behind < 6 ? SPIN[10 - behind * 2 > 0 ? 10 - behind * 2 : 1] : '·'
        c.put(x, y, g, behind < 6 ? 1 - behind * 0.12 : 0.35, behind === 0 ? 1 : behind < 6 ? 0 : 2)
      }
      c.put(Math.round(p.cx), Math.round(p.cy), pong[n % pong.length], 1, 1)
    }
  },
}

/** Ištar's star: an eight-pointed star turning slowly, a dotted rim round a faint body. */
const star: FrameGen = {
  id: 'istar-star',
  label: 'Turning star (Ištar)',
  title: 'Ištar',
  group: GROUP,
  note: "Ištar's eight-pointed star turns slowly, an eighth of a circle per loop, so it never jumps.",
  colors: [0xffd27a, 0xffffff, 0xc7792f],
  period: 40,
  make(w, h, aspect) {
    const p = polar(w, h, aspect)
    const outer = p.R * 0.95
    const inner = outer * 0.5
    return (c, n) => {
      const turn = (n / 40) * (TAU / 8)
      // The star in cell widths (rows divided by aspect), so it is not squashed.
      const pts: [number, number][] = []
      for (let i = 0; i < 16; i++) {
        const r = i % 2 === 0 ? outer : inner
        const a = turn + (i / 16) * TAU - Math.PI / 2
        pts.push([Math.cos(a) * r, Math.sin(a) * r])
      }
      const inside = (x: number, y: number) => {
        const [dx, dy] = p.at(x, y)
        let odd = false
        for (let i = 0, j = 15; i < 16; j = i++) {
          const [xi, yi] = pts[i]
          const [xj, yj] = pts[j]
          if (yi > dy !== yj > dy && dx < ((xj - xi) * (dy - yi)) / (yj - yi) + xi) odd = !odd
        }
        return odd
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x, y)) c.put(x, y, '·', 0.3, 2)
      // The rim as unbroken dotted lines, so the thin points stay joined to the body.
      const at = (i: number): [number, number] => [p.cx + pts[i % 16][0], p.cy + pts[i % 16][1] * aspect]
      for (let i = 0; i < 16; i++) c.line(...at(i), ...at(i + 1), '•', 0.8, 0)
      for (let i = 0; i < 16; i += 2) c.put(...at(i), '✦', 1, 1)
      c.put(Math.round(p.cx), Math.round(p.cy), '✸', 1, 1)
    }
  },
}

/** Planets on their tracks round the sun: every period is a whole number of orbits, so it loops. */
const orbits: FrameGen = {
  id: 'orbits',
  label: 'Orbiting planets',
  title: 'the wanderers',
  group: GROUP,
  note: 'Four wandering stars on their tracks around the sun; the outer one keeps a moon.',
  colors: [0xa9c6ff, 0xffd166, 0x55607a, 0xe7a0ff],
  period: 120,
  make(w, h, aspect) {
    const p = polar(w, h, aspect)
    const planets = [
      { r: 0.3, m: 6, g: '•', slot: 3 },
      { r: 0.5, m: 4, g: '●', slot: 0 },
      { r: 0.72, m: 3, g: '◍', slot: 0 },
      { r: 0.95, m: 2, g: '◉', slot: 1 },
    ]
    return (c, n) => {
      for (const pl of planets) {
        const r = pl.r * p.R
        const dots = Math.max(12, Math.round(r * 5))
        for (let i = 0; i < dots; i++) {
          const [x, y] = p.cell(r, (i / dots) * TAU)
          if (c.get(x, y) === ' ') c.put(x, y, '·', 0.55, 2)
        }
      }
      c.put(Math.round(p.cx), Math.round(p.cy), '☼', 1, 1)
      for (const pl of planets) {
        const a = (n / 120) * pl.m * TAU
        const [x, y] = p.cell(pl.r * p.R, a)
        c.put(x, y, pl.g, 1, pl.slot)
        if (pl.m === 2) {
          // Its moon goes round it six times a year.
          const ma = (n / 120) * 12 * TAU
          c.put(x + Math.round(Math.cos(ma) * 2), y + Math.round(Math.sin(ma) * 2 * aspect), '·', 0.9, 3)
        }
      }
    }
  },
}

/** A night sky: the stars twinkle gently, and once a loop a shooting star crosses. */
const STARS = '·⋆✦✧+'
const sky: FrameGen = {
  id: 'night-sky',
  label: 'Night sky (twinkle)',
  title: 'the night',
  group: GROUP,
  note: 'Stars twinkle slowly; once each loop a shooting star crosses. Nothing flashes.',
  colors: [0xcfd8ff, 0xffffff, 0x7d88b8],
  period: 96,
  make(w, h) {
    const rand = rng(w * 131 + h)
    const stars = Array.from({ length: Math.max(8, Math.round((w * h) / 12)) }, () => ({
      x: Math.floor(rand() * w),
      y: Math.floor(rand() * h),
      g: STARS[Math.floor(rand() ** 2.2 * STARS.length)],
      m: 1 + Math.floor(rand() * 3),
      ph: rand() * TAU,
    }))
    return (c, n) => {
      for (const s of stars) {
        const tw = 0.5 + 0.5 * Math.sin((n / 96) * s.m * TAU + s.ph)
        c.put(s.x, s.y, s.g, 0.3 + tw * 0.6, s.g === '·' ? 2 : 0)
      }
      // The shooting star: frames 30..45, from the upper left toward the lower right.
      const f = n - 30
      if (f >= 0 && f < 16) {
        const hx = Math.round(w * 0.15 + f * (w * 0.045))
        const hy = Math.round(h * 0.12 + f * (h * 0.035))
        for (let t = 1; t <= 4; t++) c.put(hx - t * 2, hy - t, t < 3 ? '─' : '·', 0.8 - t * 0.15, 2)
        c.put(hx, hy, '✦', 1, 1)
      }
    }
  },
}

/** An eclipse: Sin's dark disk crosses Šamaš, the corona shows at the middle, and he returns. */
const eclipse: FrameGen = {
  id: 'eclipse',
  label: 'Eclipse (Sin over Šamaš)',
  title: 'eclipse',
  group: GROUP,
  note: 'An eclipse: the dark moon slides over the sun, the corona shows, and the light comes back.',
  colors: [0xffc54d, 0xfff0bf, 0x8a5a2a],
  bright: true,
  period: 96,
  make(w, h, aspect) {
    const p = polar(w, h, aspect)
    const r = p.R * 0.5
    return (c, n) => {
      // The moon's center slides from left to right across the sun, slowing at the middle.
      const s = n / 95
      const mx = p.cx + (-Math.cos(s * Math.PI)) * p.R * 1.2 + 0
      const cover = Math.max(0, 1 - Math.abs(mx - p.cx) / (r * 2))
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const [, dy, d, a] = p.at(x, y)
          const md = Math.hypot(x - mx, dy)
          if (md <= r) {
            if (d <= r) c.put(x, y, '█', 0.07 + 0.05 * (1 - cover), 2)
            continue
          }
          if (d <= r) {
            const k = d / r
            c.put(x, y, k < 0.5 ? '█' : k < 0.85 ? '▓' : '▒', 0.8 - k * 0.3, 1)
          } else if (cover > 0.85 && d < r + 2.2) {
            // The corona: thin rays only while the sun is covered.
            const ray = Math.abs(Math.sin(a * 6)) > 0.75
            if (ray) c.put(x, y, d < r + 1.2 ? '∴' : '·', 0.25 + (cover - 0.85) * 4, 0)
          }
        }
      }
    }
  },
}

export const GENS: FrameGen[] = [sun, moon, star, eclipse, spinner, orbits, sky]
