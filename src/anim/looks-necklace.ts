/**
 * The goddess's necklace: a rainbow theme. In the Flood story the mother goddess lifts her lapis
 * necklace and swears by it that she will never forget those days; the passage is often read as
 * the first rainbow.
 *
 * The spectrum runs as a diagonal band across the map, one full turn of hue every `band` columns,
 * so neighboring letters stay close in color and the map reads as a gradient, not noise. Hues are
 * picked in OKLCH at one fixed lightness, so every color is equally bright and nothing flashes as
 * the band drifts. Walls take the strongest color each hue allows; floor dots take a fraction of
 * it. Only floor and wall letters change, so monsters, items, doors, stairs and the hero keep
 * their own colors and stand out as the only things breaking the spectrum.
 */
import { COLS } from '../core/term'
import { FLOOR, WALL, type LookDef } from './look-kit'

export interface NecklaceOpts {
  /** Columns per full spectrum (about 60). */
  band: number
  /** Floor saturation as a fraction of the wall's (about 0.3). */
  floorSat: number
  /** Seconds per full turn of the drift; 0 holds it still. */
  drift: number
}

export const NECKLACE_DEFAULTS: NecklaceOpts = { band: 60, floorSat: 0.3, drift: 40 }

/** OKLCH lightness of the walls and the floor dots (the original floor is darker than the walls). */
const WALL_L = 0.78
const FLOOR_L = 0.66
/** A row is about 2.3 columns tall, so this slope makes the band run at 45 degrees on screen. */
const ROW = 2.3
const STEPS = 720

const enc = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)

/** OKLCH to linear sRGB (may fall outside 0..1 when the chroma is out of gamut). */
function oklchLinear(L: number, C: number, hue: number): [number, number, number] {
  const a = C * Math.cos(hue)
  const b = C * Math.sin(hue)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

const inGamut = (c: [number, number, number]) => c.every(v => v >= -1e-4 && v <= 1 + 1e-4)

/** The largest chroma at lightness L and this hue that sRGB can show. */
export function maxChroma(L: number, hue: number): number {
  let lo = 0
  let hi = 0.4
  for (let n = 0; n < 24; n++) {
    const mid = (lo + hi) / 2
    if (inGamut(oklchLinear(L, mid, hue))) lo = mid
    else hi = mid
  }
  return lo
}

/** sRGB (0..1, gamma encoded) for an OKLCH color, clamped into range. */
export function oklch(L: number, C: number, hue: number): [number, number, number] {
  const [r, g, b] = oklchLinear(L, C, hue)
  const cl = (v: number) => enc(Math.min(1, Math.max(0, v)))
  return [cl(r), cl(g), cl(b)]
}

/** The perceived lightness (OKLab L) of a gamma-encoded sRGB color, for tests. */
export function oklabL(r: number, g: number, b: number): number {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995331 * G + 0.1073969689 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return 0.2104542553 * l + 0.793617785 * m - 0.0040720409 * s
}

/**
 * The strongest chroma around the hue circle at lightness L, smoothed: sRGB's limit has sharp peaks
 * (pure green reaches far further than its neighbors), which would show as hard stripes in the
 * band. A running minimum over 50 degrees, then a 30-degree blur, stays inside the limit
 * everywhere and turns smoothly.
 */
export function chromaCurve(L: number): Float32Array {
  const raw = new Float32Array(STEPS)
  for (let h = 0; h < STEPS; h++) raw[h] = maxChroma(L, (h / STEPS) * Math.PI * 2)
  const wrap = (h: number) => ((h % STEPS) + STEPS) % STEPS
  const lowW = Math.round((STEPS * 25) / 360)
  const low = new Float32Array(STEPS)
  for (let h = 0; h < STEPS; h++) {
    let m = Infinity
    for (let d = -lowW; d <= lowW; d++) m = Math.min(m, raw[wrap(h + d)])
    low[h] = m
  }
  const blurW = Math.round((STEPS * 15) / 360)
  const out = new Float32Array(STEPS)
  for (let h = 0; h < STEPS; h++) {
    let sum = 0
    for (let d = -blurW; d <= blurW; d++) sum += low[wrap(h + d)]
    out[h] = sum / (blurW * 2 + 1)
  }
  return out
}

let wallLut: Float32Array | null = null
const floorLuts = new Map<number, Float32Array>()
let floorCurve: Float32Array | null = null

/** Wall colors around the hue circle: as saturated as each hue allows at WALL_L (smoothed). */
function walls(): Float32Array {
  if (wallLut) return wallLut
  const curve = chromaCurve(WALL_L)
  wallLut = new Float32Array(STEPS * 3)
  for (let h = 0; h < STEPS; h++) wallLut.set(oklch(WALL_L, curve[h], (h / STEPS) * Math.PI * 2), h * 3)
  return wallLut
}

/** Floor colors at FLOOR_L, `sat` of the wall's saturation. */
function floors(sat: number): Float32Array {
  const key = Math.round(sat * 100)
  let lut = floorLuts.get(key)
  if (lut) return lut
  floorCurve ??= chromaCurve(FLOOR_L)
  lut = new Float32Array(STEPS * 3)
  for (let h = 0; h < STEPS; h++) lut.set(oklch(FLOOR_L, floorCurve[h] * (key / 100), (h / STEPS) * Math.PI * 2), h * 3)
  floorLuts.set(key, lut)
  return lut
}

/** The hue (0..1 of a turn) at a cell, `t` seconds into the drift. */
export function necklaceHue(x: number, y: number, t: number, o: NecklaceOpts): number {
  const turn = o.drift > 0 ? t / o.drift : 0
  const h = (x + y * ROW) / Math.max(8, o.band) - turn
  return h - Math.floor(h)
}

/** The theme as a look (it shares the 'look' region: wearing it takes off any depth look). */
export function necklace(opts: () => NecklaceOpts = () => NECKLACE_DEFAULTS): LookDef {
  return {
    id: 'necklace',
    label: "The goddess's necklace",
    note: "The goddess's necklace: the lapis necklace the mother goddess lifted after the Flood, often read as the first rainbow. Only the floor and walls take its colors.",
    why: 'where the pane of cold glass works as a prism',
    depth: 5,
    paint(f) {
      const o = opts()
      const wl = walls()
      const fl = floors(Math.min(1, Math.max(0, o.floorSat)))
      const c = f.term.color
      for (let i = 0; i < f.kind.length; i++) {
        const kind = f.kind[i]
        if (kind !== FLOOR && kind !== WALL) continue
        const kk = f.p(i)
        if (kk <= 0) continue
        const h = Math.floor(necklaceHue(i % COLS, (i / COLS) | 0, f.t, o) * STEPS) % STEPS
        const lut = kind === WALL ? wl : fl
        // Remembered letters stay dimmer than letters in sight, as they are without the theme.
        const m = f.lit[i]
        for (let ch = 0; ch < 3; ch++) c[i * 3 + ch] = c[i * 3 + ch] * (1 - kk) + lut[h * 3 + ch] * m * kk
      }
    },
  }
}
