/**
 * The small frame near the hero. A depth's emblem turns once in a quiet green-grey box.
 * An upgrade takes the color of its tier: a common find stays that quiet green-grey, fine is
 * green, rare blue, epic violet, and a legendary find is gold. A glint runs once around the
 * border, the item's name settles into the caption, and a rare or better find throws a few
 * sparks up around the box. It holds a few seconds. Calm shows it already at rest, a key
 * finishes it, and it is dropped while a monster is in view, so it never covers a fight.
 *
 * The game plays this from src/main.ts.
 */
import { CHARSET, COLS, F, type Term } from '../core/term'
import { RARITY_COLOR } from '../game/game'
import { MAP_H, MAP_X, MAP_Y } from '../game/mapgen'
import { type CellFx, hash1 } from './layer'
import { turningObject, type FrameStyle, type ShapeId } from './shapes'

/** The game's small object frame: one turn at this speed, then it holds until it closes. */
export const GAME_FRAME = { h: 12, minW: 23, maxW: 32, speed: 2.4, seconds: 3.6, emblemDelay: 1.6 } as const

/** A common find has no rarity color of its own, so the frame stays the quiet green-grey. */
export const COMMON_FRAME = 0x6a8a74

/** One lap of the border glint, done well before the frame closes. */
const GLINT_LAP = 1.45

const SPARKS = [0, 0, 5, 8, 12] as const
const GLINT = [0.34, 0.55, 0.72, 0.84, 0.95] as const
/** Marks the name cycles through while it settles into the caption. */
const MARKS = ['·', '✦', '✧', '*', '+']

export interface UpgradeLook {
  /** Frame, title and caption. */
  color: number
  /** The object's shading. */
  tint: number
  /** Glow, shimmer, and the legendary pulse, on the frame. */
  flags: number
  /** Rising sparks. None for a common or fine find. */
  sparks: number
  /** How far the border glint lifts toward a bright point, 0..1. */
  glint: number
  style: FrameStyle
}

/** How an upgrade's frame looks. Tiers are common, fine, rare, epic, legendary. */
export function upgradeLook(tier: number): UpgradeLook {
  const t = Math.max(0, Math.min(4, Number.isFinite(tier) ? Math.floor(tier) : 0))
  const color = t === 0 ? COMMON_FRAME : RARITY_COLOR[t]
  const flags = t >= 4 ? F.GLOW | F.SHIMMER | F.LEGEND : t >= 2 ? F.GLOW | F.SHIMMER : t === 1 ? F.GLOW : 0
  return { color, tint: color, flags, sparks: SPARKS[t], glint: GLINT[t], style: t >= 4 ? 'double' : 'line' }
}

/** The frame's width for a title and caption: wide enough for both (a place name runs to about 22 letters). */
export const frameWidth = (title: string, caption: string) => Math.max(GAME_FRAME.minW, Math.min(GAME_FRAME.maxW, Math.max(title.length, caption.length) + 7))

/** A rectangle of terminal cells. */
export interface CellRect {
  x0: number
  y0: number
  x1: number
  y1: number
}

/**
 * Where the game puts the frame: over the hero (or under, when there is no room above), on the
 * map, and inside `view`, the part of the terminal on screen (a phone's window of the map, or a
 * zoomed desktop), so it is never cut off by the edge. A view too narrow for the frame centers it.
 */
export function framePlace(heroX: number, heroY: number, w: number, h = GAME_FRAME.h, view?: CellRect): CellRect {
  const left = Math.max(MAP_X, Math.ceil(view?.x0 ?? 0))
  const right = Math.min(COLS, Math.floor(view?.x1 ?? COLS))
  const top = Math.max(MAP_Y, Math.ceil(view?.y0 ?? 0))
  const bottom = Math.min(MAP_Y + MAP_H, Math.floor(view?.y1 ?? MAP_Y + MAP_H))
  const x = right - left >= w ? Math.max(left, Math.min(right - w, heroX - Math.floor(w / 2))) : Math.round((left + right - w) / 2)
  let y: number
  if (heroY - h - 1 >= top) y = heroY - h - 1
  else if (heroY + 2 + h <= bottom) y = heroY + 2
  else if (bottom - top >= h) y = heroY - top > bottom - heroY ? top : bottom - h
  else y = Math.round((top + bottom - h) / 2)
  // Never past the map's own edges, even when a small view centers it (the host widens its view).
  const cx = Math.max(MAP_X, Math.min(COLS - w, x))
  const cy = Math.max(MAP_Y, Math.min(MAP_Y + MAP_H - h, y))
  return { x0: cx, y0: cy, x1: cx + w, y1: cy + h }
}

/** A mote the frame asks the scene to throw. `vy` is as scene.particle takes it: negative rises. */
export interface FrameMote {
  glyph: string
  color: number
  life: number
  vx?: number
  vy?: number
  scale?: number
  delay?: number
}

export interface ObjectFrameOpts {
  shape: ShapeId
  title: string
  caption: string
  /** Seconds before the frame may appear. */
  delay?: number
  /** Cell aspect. A function is read when the frame appears, so a caller can build the effect first. */
  aspect: number | (() => number)
  /**
   * False while a monster is in view: the frame is dropped rather than covering a fight.
   * Defaults to showing at once (the lab's preview buttons).
   */
  quiet?: () => boolean
  /** The hero's cell, read when the frame appears. */
  hero: () => { x: number; y: number } | null
  /** The part of the terminal on screen, read when the frame appears; the frame keeps inside it. */
  view?: () => CellRect | null
  /** Told where the frame went, so the host can keep it in view while it plays. */
  placed?: (rect: CellRect) => void
  /** Rarity tier 0..4. Set for an upgrade; a depth emblem leaves it off and stays plain. */
  tier?: number
  /** Rising motes. Asked once, for a rare or better find, and never in calm or after a key. */
  emit?: (x: number, y: number, mote: FrameMote) => void
}

function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.min(255, Math.round((((a >> s) & 255) * (1 - t)) + (((b >> s) & 255) * t)))
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

function scale(c: number, k: number): number {
  const ch = (s: number) => Math.min(255, Math.round(((c >> s) & 255) * k))
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

/** The words drawn on the frame's top and bottom edges, and where they sit. */
function edgeLabels(x: number, y: number, w: number, h: number, title: string, caption: string): { top: [number, number] | null; bottom: [number, number] | null; body: string; col: number; row: number } {
  const room = w - 4
  const shown = (s: string) => (s && room > 2 ? ` ${s.slice(0, room - 2)} ` : '')
  const topStr = shown(title)
  const body = caption && room > 2 ? caption.slice(0, room - 2) : ''
  const botStr = body ? ` ${body} ` : ''
  return {
    top: topStr ? [x + 2, x + 2 + topStr.length] : null,
    bottom: botStr ? [x + Math.floor((w - botStr.length) / 2), x + Math.floor((w - botStr.length) / 2) + botStr.length] : null,
    body,
    col: x + Math.floor((w - botStr.length) / 2) + 1,
    row: y + h - 1,
  }
}

function borderCells(x: number, y: number, w: number, h: number): [number, number][] {
  const cells: [number, number][] = []
  for (let i = 0; i < w; i++) cells.push([x + i, y])
  for (let j = 1; j < h - 1; j++) cells.push([x + w - 1, y + j])
  for (let i = w - 1; i >= 0; i--) cells.push([x + i, y + h - 1])
  for (let j = h - 2; j >= 1; j--) cells.push([x, y + j])
  return cells
}

/** The name settles left to right into the caption. Past the flare, the frame's own letters stand. */
function settleCaption(term: Term, labels: ReturnType<typeof edgeLabels>, t: number, color: number): void {
  const letters = [...labels.body]
  letters.forEach((ch, i) => {
    if (ch === ' ') return
    const left = 0.08 + i * 0.04 - t
    const col = labels.col + i
    if (left > 0) {
      const pick = MARKS[Math.floor(hash1(i * 13.1 + Math.floor(t * 14)) * MARKS.length)]
      term.put(col, labels.row, pick, scale(color, 0.45), 0, F.UI)
    } else if (left > -0.16) term.put(col, labels.row, ch, mix(color, 0xffffff, 0.55), 0, F.UI | F.GLOW)
  })
}

function paintGlint(term: Term, x: number, y: number, color: number, flags: number): void {
  const ch = CHARSET[term.glyph[y * COLS + x]]
  if (!ch || ch === ' ') return
  term.put(x, y, ch, color, 0, F.UI | F.GLOW | flags)
}

/** A bright point runs once around the border, skipping the title and the caption. */
function runGlint(term: Term, x: number, y: number, w: number, h: number, t: number, look: UpgradeLook, labels: ReturnType<typeof edgeLabels>): void {
  if (t < 0 || t >= GLINT_LAP) return
  const skip = (px: number, py: number) => {
    const top = labels.top
    const bot = labels.bottom
    return (top !== null && py === y && px >= top[0] && px < top[1]) || (bot !== null && py === y + h - 1 && px >= bot[0] && px < bot[1])
  }
  const cells = borderCells(x, y, w, h).filter(([px, py]) => !skip(px, py))
  if (!cells.length) return
  const i = Math.min(cells.length - 1, Math.floor((t / GLINT_LAP) * cells.length))
  const toward = look.style === 'double' ? 0xfff6d0 : 0xffffff
  const head = mix(look.color, toward, look.glint)
  paintGlint(term, cells[i][0], cells[i][1], head, look.flags)
  if (i > 0) paintGlint(term, cells[i - 1][0], cells[i - 1][1], mix(look.color, head, 0.5), look.flags)
}

/** Glow and shimmer on the box; the legendary pulse stays on the border, so the object does not swell. */
function dress(term: Term, x: number, y: number, w: number, h: number, flags: number): void {
  if (!flags) return
  const edgeFlags = F.UI | flags
  const innerFlags = F.UI | (flags & (F.GLOW | F.SHIMMER))
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) {
      const k = j * COLS + i
      const ink = term.glyph[k] !== 0 || term.color[k * 3] !== 0 || term.color[k * 3 + 1] !== 0 || term.color[k * 3 + 2] !== 0
      if (!ink) continue
      const edge = j === y || j === y + h - 1 || i === x || i === x + w - 1
      term.flags[k] = edge ? edgeFlags : innerFlags
    }
  }
}

function planSparks(x: number, y: number, w: number, h: number, tier: number, look: UpgradeLook): { x: number; y: number; mote: FrameMote }[] {
  const glyphs = tier >= 4 ? ['✦', '✧', '·', '*'] : ['·', '✦', '*', '✧']
  const out: { x: number; y: number; mote: FrameMote }[] = []
  for (let i = 0; i < look.sparks; i++) {
    const side = i % 3
    const u = hash1(i * 17.3 + 2.1)
    let px: number
    let py: number
    let vx: number
    if (side === 0) {
      px = x
      py = y + 1 + Math.floor(u * Math.max(1, h - 2))
      vx = -(0.12 + hash1(i * 1.7) * 0.28)
    } else if (side === 1) {
      px = x + w - 1
      py = y + 1 + Math.floor(hash1(i * 3.3) * Math.max(1, h - 2))
      vx = 0.12 + hash1(i * 1.9) * 0.28
    } else {
      px = x + 1 + Math.floor(u * Math.max(1, w - 2))
      py = y
      vx = (hash1(i * 4.4) - 0.5) * 0.35
    }
    out.push({
      x: px,
      y: py,
      mote: {
        glyph: glyphs[i % glyphs.length],
        color: tier >= 4 && i % 2 === 0 ? mix(look.color, 0xfff4cc, 0.6) : look.color,
        life: 0.65 + hash1(i * 2.2) * (tier >= 4 ? 0.7 : 0.35),
        vx,
        vy: -(0.55 + hash1(i * 8.1) * 0.75),
        scale: (tier >= 4 ? 0.5 : 0.36) + hash1(i * 6.6) * 0.28,
        delay: hash1(i * 5.5) * (tier >= 4 ? 0.55 : 0.35),
      },
    })
  }
  return out
}

/**
 * A turning object in a small frame near the hero, once round and then holding, for a few
 * seconds after `delay`. With a tier, the frame is that upgrade's reward.
 */
export function objectFrame(opts: ObjectFrameOpts): CellFx {
  const delay = opts.delay ?? 0
  const quiet = opts.quiet ?? (() => true)
  let inner: CellFx | null = null
  let snapped = false
  let sparked = false
  let box: { x: number; y: number; w: number; h: number } | null = null
  const look = opts.tier === undefined ? null : upgradeLook(opts.tier)
  return {
    region: 'box',
    snap: () => {
      snapped = true
      inner?.snap()
    },
    draw(term, t, calm) {
      if (t < delay) return true
      if (t >= delay + GAME_FRAME.seconds && !inner) return false
      if (!inner) {
        if (!quiet()) return false
        const at = opts.hero()
        if (!at) return false
        const w = frameWidth(opts.title, opts.caption)
        const r = framePlace(at.x, at.y, w, GAME_FRAME.h, opts.view?.() ?? undefined)
        opts.placed?.(r)
        box = { x: r.x0, y: r.y0, w, h: GAME_FRAME.h }
        const frameTitle = opts.title.slice(0, w - 7)
        const frameCaption = opts.caption.slice(0, w - 7)
        inner = turningObject({
          shape: opts.shape,
          x: box.x,
          y: box.y,
          w,
          h: GAME_FRAME.h,
          aspect: typeof opts.aspect === 'function' ? opts.aspect() : opts.aspect,
          mode: 'once',
          speed: GAME_FRAME.speed,
          frame: frameTitle,
          caption: frameCaption,
          ...(look ? { frameStyle: look.style, frameColor: look.color, color: 'tint' as const, tint: look.tint } : {}),
        })
        if (snapped) inner.snap()
        if (look && opts.emit && !calm && !snapped && !sparked) {
          sparked = true
          for (const s of planSparks(box.x, box.y, box.w, box.h, opts.tier ?? 0, look)) opts.emit(s.x, s.y, s.mote)
        }
      }
      const local = t - delay
      if (local >= GAME_FRAME.seconds) return false
      const rest = calm || snapped
      inner.draw(term, local, rest)
      if (look && box) {
        const frameTitle = opts.title.slice(0, box.w - 7)
        const frameCaption = opts.caption.slice(0, box.w - 7)
        const labels = edgeLabels(box.x, box.y, box.w, box.h, frameTitle, frameCaption)
        dress(term, box.x, box.y, box.w, box.h, look.flags)
        if (!rest) {
          settleCaption(term, labels, local, look.color)
          runGlint(term, box.x, box.y, box.w, box.h, local, look, labels)
        }
      }
      return true
    },
  }
}
