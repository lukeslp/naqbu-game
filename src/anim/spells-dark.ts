/**
 * Darker spells: a summoning portal, fear, blinking out and in, an earthquake that jitters the
 * letters in place, and the shadow of Ereškigal. Floor and wall letters only (see spells.ts).
 */
import { type CellFx, ease, hash1, mutable } from './layer'
import {
  type SpellInfo, type SpellOpts, spellFx, eachNear, blend, shade, G, angle,
  at, cellX, cellY, isFloor, isWall, lineCells, envelope, COLS, ROWS,
} from './spells'

const DOT = G('.')
const MID_DOT = G('·')
const noise = (i: number, q: number, seed: number) => hash1(i * 17.13 + q * 113.7 + seed * 31.9)

/** Opens a turning portal in the map letters, then closes it. */
export function portalFx(o: SpellOpts): CellFx {
  return spellFx(o, { color: 0xb070ff, radius: 7, seconds: 2.2 }, (term, f) => {
    const strength = envelope(f.p)
    const r = f.R * envelope(f.p, 0.3, 0.3)
    if (r <= 0 || strength <= 0) return
    const tick = Math.floor(f.t * 8) / 8
    eachNear(term, f.cx, f.cy, r, (i, d) => {
      const arm = Math.sin(3 * angle(i, f.cx, f.cy) - d * 0.7 + tick * 4) > (f.strong ? 0.35 : 0.55)
      if (Math.abs(d - r) < 1) {
        term.glyph[i] = G(noise(i, 0, f.seed) < 0.35 ? '○' : '·')
        blend(term, i, f.tint, 0.55 * strength, Math.min(1.15, f.gain))
      } else if (arm) {
        term.glyph[i] = G(d > r * 0.66 ? '◌' : d > r * 0.33 ? '○' : '◎')
        blend(term, i, f.tint, 0.65 * strength, Math.min(1.15, f.gain))
      } else {
        shade(term, i, 1 - 0.55 * strength)
      }
    })
  }, (term, f) => {
    eachNear(term, f.cx, f.cy, f.R * 0.7 + 0.7, (i, d) => {
      if (Math.abs(d - f.R * 0.7) >= 0.7) return
      term.glyph[i] = G('○')
      blend(term, i, f.tint, 0.55)
    })
  })
}

/** Closes a dim violet shadow around the target and trembles the floor. */
export function fearFx(o: SpellOpts): CellFx {
  return spellFx(o, { color: 0x6a5a8a, radius: 14, seconds: 1.8 }, (term, f) => {
    const strength = envelope(f.p)
    if (strength <= 0) return
    const front = f.R * (1 - 0.65 * strength)
    const q = Math.floor(f.t * 8)
    eachNear(term, f.cx, f.cy, f.R, (i, d) => {
      if (d >= front) {
        blend(term, i, f.tint, Math.min(0.8, 0.6 * f.gain) * strength)
        shade(term, i, 1 - 0.4 * strength)
      }
      if (Math.abs(d - front) >= 1.5) return
      if (isFloor(term, i)) {
        const n = noise(i, q, f.seed)
        term.glyph[i] = G(n < 1 / 3 ? '.' : n < 2 / 3 ? '⁚' : '·')
      } else if (d < front) {
        shade(term, i, 1 - 0.4 * strength)
      }
    })
  })
}

/** Folds the floor inward at the caster and opens it at the target. */
export function blinkFx(o: SpellOpts): CellFx {
  const line = lineCells(o.fromX ?? o.cx, o.fromY ?? o.cy, o.cx, o.cy)
  return spellFx(o, { color: 0x9fe8ff, radius: 5, seconds: 1.1 }, (term, f) => {
    const strength = envelope(f.p)
    if (strength <= 0) return
    if (f.p <= 0.45) {
      const phase = f.p / 0.45
      const r = f.R * (1 - ease(phase))
      eachNear(term, f.fromX, f.fromY, f.R, (i, d) => {
        if (!isFloor(term, i)) return
        // A faint tint lingers over the folded floor while the last ring contracts.
        blend(term, i, f.tint, strength * (d < r ? 0.3 : 0.12 * (1 - phase)), Math.min(1.1, f.gain))
        if (Math.abs(d - r) >= 1.2) return
        term.glyph[i] = G(noise(i, 0, f.seed) < 0.65 ? '·' : '•')
        blend(term, i, f.tint, 0.55 * strength * (1 - phase), Math.min(1.1, f.gain))
      })
    }
    if (f.p >= 0.4) {
      const phase = (f.p - 0.4) / 0.6
      const r = f.R * ease(phase)
      eachNear(term, f.cx, f.cy, f.R, (i, d) => {
        if (!isFloor(term, i) || Math.abs(d - r) >= 1.2) return
        const n = noise(i, 0, f.seed + 1)
        term.glyph[i] = G(n < 0.6 ? '·' : n < 0.9 ? '•' : '○')
        blend(term, i, f.tint, 0.65 * strength * (1 - phase), Math.min(1.1, f.gain))
      })
    }
    if (f.p >= 0.35 && f.p <= 0.55) {
      const fade = envelope((f.p - 0.35) / 0.2, 0.25, 0.25)
      for (let n = 0; n < line.length; n += 3) {
        const [x, y] = line[n]
        const i = at(x, y)
        if (i < 0 || !mutable(term, i)) continue
        term.glyph[i] = G('·')
        blend(term, i, f.tint, 0.25 * fade)
      }
    }
  })
}

/** Jitters nearby map letters in place (the screen never shakes), with a little dust and a few crumbling wall letters. */
export function quakeFx(o: SpellOpts): CellFx {
  const glyphs = new Float32Array(COLS * ROWS)
  const sources = new Uint8Array(COLS * ROWS)
  return spellFx(o, { color: 0xc8b080, radius: 16, seconds: 1.6 }, (term, f) => {
    const strength = envelope(f.p)
    if (strength <= 0) return
    const amp = (1 - f.p) ** 2 * (f.strong ? 1.4 : 1)
    // Letters change at most eight times a second.
    const q = Math.floor(f.t * 8)
    glyphs.set(term.glyph)
    for (let i = 0; i < sources.length; i++) sources[i] = mutable(term, i) ? 1 : 0
    const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]]
    eachNear(term, f.cx, f.cy, f.R, (i, d) => {
      const near = 1 - 0.5 * (d / f.R)
      // A rumble: each letter dims a little on its own beat (never in step, never brighter).
      shade(term, i, 1 - 0.22 * strength * amp * near * noise(i, q, f.seed + 19))
      if (noise(i, q, f.seed) < amp * 0.5 * near) {
        // Shaken out of line: the letter shows its neighbor's, so wall edges wobble.
        const [dx, dy] = DIRS[Math.floor(noise(i, q, f.seed + 3) * 4)]
        const source = at(cellX(i) + dx, cellY(i) + dy)
        if (source >= 0 && sources[source] && glyphs[source] !== glyphs[i]) {
          term.glyph[i] = glyphs[source]
          return
        }
        // Same letter next door (open floor): the dot jumps up or down inside its cell.
        if (isFloor(term, i) && glyphs[i] === DOT) term.glyph[i] = MID_DOT
      }
      if (isFloor(term, i) && noise(i, q, f.seed + 7) < 0.06 * amp) {
        term.glyph[i] = G(noise(i, q, f.seed + 11) < 0.5 ? '·' : '.')
        blend(term, i, f.tint, 0.45 * strength)
      } else if (isWall(term, i) && noise(i, 0, f.seed + 13) < 0.06 * (f.strong ? 1.4 : 1)) {
        // A few wall letters crumble for the length of the quake.
        term.glyph[i] = G('░')
        shade(term, i, 1 - 0.3 * strength)
      }
    })
  })
}

/** Drains light inward through the map letters, then lets it return. */
export function shadowFx(o: SpellOpts): CellFx {
  return spellFx(o, { color: 0x405070, radius: 18, seconds: 2.4 }, (term, f) => {
    const strength = envelope(f.p, 0.15, 0.4)
    if (strength <= 0) return
    const front = f.R * (f.p < 0.6 ? 1 - 0.75 * ease(f.p / 0.6) : 0.25 + 0.75 * ease((f.p - 0.6) / 0.4))
    const q = Math.floor(f.t * 8)
    eachNear(term, f.cx, f.cy, f.R, (i, d) => {
      if (d < front) return
      const depth = ease((d - front) / 1.2) * strength
      // Tint first, then dim: at most to 45% (25% when strong), so the map stays readable.
      blend(term, i, f.tint, (f.strong ? 0.1 : 0.07) * depth)
      shade(term, i, 1 - (f.strong ? 0.75 : 0.55) * depth)
      if (Math.abs(d - front) < 1.2 && noise(i, q, f.seed) < (f.strong ? 0.8 : 0.55)) term.glyph[i] = G('░')
    })
  }, (term, f) => {
    eachNear(term, f.cx, f.cy, f.R, (i, d) => {
      if (d >= f.R * 0.5) shade(term, i, 0.55)
    })
  })
}

export const DARK_SPELLS: SpellInfo[] = [
  { label: 'Summoning portal', note: 'A portal opens in the floor, turns, and closes again.', make: portalFx, aim: 'spot' },
  { label: 'Fear', note: 'A dim violet shadow closes in on the target and the floor trembles, then it backs away.', make: fearFx, aim: 'monster' },
  { label: 'Blink out and in', note: 'The floor folds in where you stand and opens again at the target.', make: blinkFx, line: true, aim: 'spot' },
  { label: 'Earthquake', note: 'Floor and wall letters jitter in place and dust settles. The screen itself does not shake.', make: quakeFx },
  { label: 'Shadow of Ereškigal', note: 'The light drains out of the floor toward the target, then slowly comes back.', make: shadowFx, aim: 'spot' },
]
