/**
 * Plays frame animations in the cli-fx text format (github.com/lukeslp/cli-fx): frames separated
 * by `--- Frame N ---` lines, drawn into a box of cells. Denser characters draw brighter, so a
 * block-shaded animation keeps its depth in a single tint.
 */
import { CHARSET, F } from '../core/term'
import { capFps } from './framegen'
import type { CellFx, Region } from './layer'

export interface FrameSet {
  w: number
  h: number
  frames: string[][]
}

export function parseFrames(text: string): FrameSet {
  const frames: string[][] = []
  let cur: string[] | null = null
  for (const line of text.replace(/\r/g, '').split('\n')) {
    if (/^--- Frame \d+ ---\s*$/.test(line)) {
      cur = []
      frames.push(cur)
    } else if (cur) cur.push(line.replace(/\s+$/, ''))
  }
  // Drop blank lines at the end of each frame, then measure.
  for (const f of frames) while (f.length && !f[f.length - 1]) f.pop()
  const h = Math.max(0, ...frames.map(f => f.length))
  const w = Math.max(0, ...frames.map(f => Math.max(0, ...f.map(l => [...l].length))))
  return { w, h, frames }
}

/**
 * Brightness by character. Shading characters already show their density in their shape (░ is a
 * sparse pattern), so dimming them hard as well made light frames vanish: the wire cube's back
 * edges and most of the spinner. They keep at least about 70% of the tint.
 */
const DENSITY: Record<string, number> = { '░': 0.72, '▒': 0.82, '▓': 0.92, '█': 1, '·': 0.75, '.': 0.72, '◇': 0.85, '◆': 1, '○': 0.85, '●': 1, '◉': 1 }

/** True when a set draws with dense blocks (█ ▓): it then plays at 8 frames a second or slower. */
export function brightSet(set: FrameSet): boolean {
  return set.frames.some(f => f.some(l => /[█▓]/.test(l)))
}

/** The frame calm mode and a finished loop hold: the one with the most drawn cells. */
export function stillOf(set: FrameSet): number {
  let best = 0
  let most = -1
  set.frames.forEach((f, i) => {
    let ink = 0
    for (const l of f) for (const ch of l) if (ch !== ' ') ink++
    if (ink > most) [best, most] = [i, ink]
  })
  return best
}

/** A dimmer version of a color, for box borders. */
export function dim(c: number, f = 0.55): number {
  return ((Math.round(((c >> 16) & 255) * f) << 16) | (Math.round(((c >> 8) & 255) * f) << 8) | Math.round((c & 255) * f)) >>> 0
}

export function playFrames(opts: {
  set: FrameSet
  x: number
  y: number
  fps: number
  color: number
  /** Loops before it stops; 0 plays until replaced. */
  loops?: number
  frame?: string
  region?: Region
}): CellFx {
  const { set } = opts
  // No frame file plays faster than 12 frames a second, or 8 when it draws bright blocks.
  const fps = capFps(opts.fps, brightSet(set))
  const r = ((opts.color >> 16) & 255) / 255
  const g = ((opts.color >> 8) & 255) / 255
  const b = (opts.color & 255) / 255
  const still = stillOf(set)
  let snapped = false
  return {
    region: opts.region ?? 'box',
    snap: () => (snapped = true),
    draw(term, t, calm) {
      const total = set.frames.length
      const n = Math.floor(Math.max(0, t) * fps)
      const done = snapped || (!!opts.loops && n >= total * opts.loops)
      // Calm, snapped or finished: hold the fullest frame (a still is still useful).
      const f = set.frames[calm || done ? still : n % total]
      let x0 = opts.x
      let y0 = opts.y
      if (opts.frame) {
        term.box(x0, y0, set.w + 4, set.h + 2, dim(opts.color), opts.frame)
        x0 += 2
        y0 += 1
      }
      for (let yy = 0; yy < set.h; yy++) {
        const chars = [...(f[yy] ?? '')]
        for (let xx = 0; xx < set.w; xx++) {
          const ch = chars[xx] ?? ' '
          if (ch === ' ' || !CHARSET.includes(ch)) {
            term.put(x0 + xx, y0 + yy, ' ', 0, 0, F.UI)
            continue
          }
          const k = DENSITY[ch] ?? 0.85
          term.put(x0 + xx, y0 + yy, ch, ((Math.round(r * k * 255) << 16) | (Math.round(g * k * 255) << 8) | Math.round(b * k * 255)) >>> 0, 0, F.UI)
        }
      }
      return !done || !!opts.frame
    },
  }
}
