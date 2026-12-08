/**
 * Turning objects drawn in characters, the donut.c way: sample points over each surface, rotate
 * them, keep the nearest point per cell, and pick a character from a brightness ramp by how much
 * that point faces the light.
 *
 * The engine (builder, registry, rasterizer) is shapes-core.ts; each shapes-<shelf>.ts file
 * registers a shelf of objects with registerShape(), and this file loads them all and turns them
 * into effects: one object turning in a box, a turntable gallery and a still contact sheet.
 */
import type { Term } from '../core/term'
import { type CellFx, type Region, ease } from './layer'
import { SHAPES, fitScale, rasterMemory, rasterize, shapeIds, shapePoints, writeRaster, type Raster, type RasterMemory, type RenderOpts, type ShapeId } from './shapes-core'
import './shapes-classic'
import './shapes-weapons'
import './shapes-armor'
import './shapes-treasures'
import './shapes-sacred'
import './shapes-architecture'
import './shapes-geometry'
import './shapes-title'
import './shapes-modern'

export * from './shapes-core'
export { SCRAMBLE_LETTERS, scrambleLength, scrambleWord, wordPoints } from './shapes-title'

/** Shelf names for the lab, in shelf order. */
export const CATEGORY_NAMES: Record<string, string> = {
  classic: 'Classic',
  weapons: 'Weapons',
  armor: 'Armor',
  treasures: 'Treasures',
  sacred: 'Sacred things',
  architecture: 'Architecture',
  geometry: 'Geometry',
}

/** How an object moves. Every mode rests at its hold angle in calm mode or once snapped. */
export const TURN_MODES = {
  once: 'One turn, then hold',
  spin: 'Keep turning',
  rock: 'Rock side to side',
  reveal: 'Quarter-turn reveal',
  step: 'Turntable steps (45°)',
  tumble: 'Tumble (two axes)',
  flip: 'Flip end over end',
  still: 'No turning',
} as const
export type TurnMode = keyof typeof TURN_MODES

export const FRAME_STYLES = {
  line: 'Line frame',
  double: 'Double frame',
  corners: 'Corners only',
  none: 'No frame',
} as const
export type FrameStyle = keyof typeof FRAME_STYLES

/** The default resting angle: a three-quarter view. */
export const HOLD = 0.65

export interface Pose {
  angle: number
  tilt: number
  roll: number
  fit: 'turn' | 'sphere'
  /** True once the object holds still (a 'once' turn has finished, or it never moves). */
  rest: boolean
}

/** Where an object is `t` seconds into its motion. `speed` 1 is the normal pace. */
export function pose(mode: TurnMode, t: number, hold: number, tilt: number, speed = 1): Pose {
  const s = Math.max(0.05, speed)
  const still: Pose = { angle: hold, tilt, roll: 0, fit: 'turn', rest: true }
  switch (mode) {
    case 'still':
      return still
    case 'once': {
      const T = 5 / s
      return t >= T ? still : { ...still, angle: hold + ease(t / T) * Math.PI * 2, rest: false }
    }
    case 'spin':
      return { ...still, angle: hold + t * 0.6 * s, rest: false }
    case 'rock':
      return { ...still, angle: hold + Math.sin(t * 0.9 * s) * 0.55, rest: false }
    case 'reveal': {
      const T = 2.4 / s
      return t >= T ? still : { ...still, angle: hold - (1 - ease(t / T)) * Math.PI * 0.5, rest: false }
    }
    case 'step': {
      const P = 1.6 / s
      const n = Math.floor(t / P)
      const f = Math.min(1, (t - n * P) / (P * 0.3))
      return { ...still, angle: hold + (n + ease(f)) * (Math.PI / 4), rest: false }
    }
    case 'tumble':
      return { angle: hold + t * 0.5 * s, tilt: tilt + Math.sin(t * 0.41 * s) * 0.7, roll: Math.sin(t * 0.27 * s) * 0.35, fit: 'sphere', rest: false }
    case 'flip':
      return { angle: hold, tilt: tilt + t * 1.1 * s, roll: 0, fit: 'sphere', rest: false }
  }
}

/** A box for an object: its border and title (and a caption on the bottom edge), interior cleared. */
export function drawFrame(term: Term, x: number, y: number, w: number, h: number, style: FrameStyle, color: number, title = '', caption = ''): void {
  if (style === 'line') term.box(x, y, w, h, color)
  else {
    term.fill(x, y, w, h)
    if (style === 'double') {
      for (let i = x + 1; i < x + w - 1; i++) {
        term.put(i, y, '═', color)
        term.put(i, y + h - 1, '═', color)
      }
      for (let j = y + 1; j < y + h - 1; j++) {
        term.put(x, j, '║', color)
        term.put(x + w - 1, j, '║', color)
      }
    }
    if (style !== 'none') {
      const [a, b, c, d] = style === 'double' ? ['╔', '╗', '╚', '╝'] : ['┌', '┐', '└', '┘']
      term.put(x, y, a, color)
      term.put(x + w - 1, y, b, color)
      term.put(x, y + h - 1, c, color)
      term.put(x + w - 1, y + h - 1, d, color)
    }
  }
  const room = w - 4
  if (title && room > 2) term.text(x + 2, y, ` ${title.slice(0, room - 2)} `, color)
  if (caption && room > 2) {
    const s = ` ${caption.slice(0, room - 2)} `
    term.text(x + Math.floor((w - s.length) / 2), y + h - 1, s, color)
  }
}

export interface TurningOpts extends Omit<RenderOpts, 'roll' | 'fit' | 'time'> {
  shape: ShapeId
  x: number
  y: number
  w: number
  h: number
  aspect: number
  mode: TurnMode
  /** With a title, a frame is drawn around the object (see frameStyle). */
  frame?: string
  frameStyle?: FrameStyle
  frameColor?: number
  caption?: string
  region?: Region
  /** 1 is the normal pace. */
  speed?: number
  /** Radians added to the shape's own tilt. */
  tiltOffset?: number
}

/** Samples per cell side unless a caller asks otherwise: a smooth, depth-tested render (see RenderOpts.samples). */
export const DEFAULT_SAMPLES = 4

function renderOpts(o: TurningOpts | RenderOpts, p: Pose, time: number, memory?: RasterMemory): RenderOpts {
  const samples = o.samples ?? DEFAULT_SAMPLES
  // The classic one-point look keeps its flicker: no held characters.
  return { ramp: o.ramp, light: o.light, color: o.color, tint: o.tint, edges: o.edges, roll: p.roll, fit: p.fit, time, samples, memory: samples > 1 ? memory : undefined }
}

/**
 * A turning object in a block of cells. 'once' makes one slow turn and holds a three-quarter
 * view; the other modes keep moving until a key snaps them. With `frame`, a box with a title is
 * drawn around it.
 */
export function turningObject(opts: TurningOpts): CellFx {
  const def = SHAPES[opts.shape]
  const pts = shapePoints(opts.shape)
  const hold = def.hold ?? HOLD
  const tilt = def.tilt + (opts.tiltOffset ?? 0)
  const memory = rasterMemory()
  let snapped = false
  return {
    region: opts.region ?? 'box',
    snap: () => (snapped = true),
    draw(term, t, calm) {
      const p = calm || snapped ? pose('still', 0, hold, tilt) : pose(opts.mode, t, hold, tilt, opts.speed)
      let { x, y, w, h } = opts
      if (opts.frame !== undefined) {
        drawFrame(term, x, y, w, h, opts.frameStyle ?? 'line', opts.frameColor ?? 0x6a8a74, opts.frame, opts.caption)
        x += 1
        y += 1
        w -= 2
        h -= 2
      }
      writeRaster(term, rasterize(pts, p.angle, p.tilt, w, h, opts.aspect, renderOpts(opts, p, calm || snapped ? 0 : t, memory)), x, y)
      return true
    },
  }
}

export interface ShelfOpts extends Omit<RenderOpts, 'roll' | 'fit' | 'time'> {
  x: number
  y: number
  w: number
  h: number
  aspect: number
  ids?: ShapeId[]
  frameStyle?: FrameStyle
  frameColor?: number
  speed?: number
  tiltOffset?: number
  region?: Region
}

/** Contact-sheet tiles: art on top, the name (up to 13 letters) underneath. */
const TILE_W = 14
const TILE_H = 7

/** How many tiles fit on one contact sheet page in a box of w x h (inside its frame). */
export function sheetCapacity(w: number, h: number): number {
  return Math.max(1, Math.floor((w - 2) / TILE_W)) * Math.max(1, Math.floor((h - 2) / TILE_H))
}

/** Writes a still contact sheet page: each object at rest with its name. Returns the page count. */
function drawSheet(term: Term, o: ShelfOpts, ids: ShapeId[], page: number, cache: Map<string, Raster>, caption = ''): number {
  const cols = Math.max(1, Math.floor((o.w - 2) / TILE_W))
  const rows = Math.max(1, Math.floor((o.h - 2) / TILE_H))
  const per = cols * rows
  const pages = Math.max(1, Math.ceil(ids.length / per))
  const pg = ((page % pages) + pages) % pages
  drawFrame(term, o.x, o.y, o.w, o.h, o.frameStyle ?? 'line', o.frameColor ?? 0x6a8a74, pages > 1 ? `${ids.length} objects · page ${pg + 1} of ${pages}` : `${ids.length} objects`, caption)
  // Center the grid in the box.
  const ox = o.x + 1 + Math.floor((o.w - 2 - cols * TILE_W) / 2)
  const oy = o.y + 1 + Math.floor((o.h - 2 - rows * TILE_H) / 2)
  ids.slice(pg * per, pg * per + per).forEach((id, k) => {
    const def = SHAPES[id]
    const tx = ox + (k % cols) * TILE_W
    const ty = oy + Math.floor(k / cols) * TILE_H
    const key = `${pg}:${id}`
    let r = cache.get(key)
    if (!r) {
      const tilt = def.tilt + (o.tiltOffset ?? 0)
      r = rasterize(shapePoints(id), def.hold ?? HOLD, tilt, TILE_W - 1, TILE_H - 1, o.aspect, { ramp: o.ramp, light: o.light === 'orbit' ? 'key' : o.light, color: o.color, tint: o.tint, edges: o.edges, samples: o.samples ?? DEFAULT_SAMPLES })
      cache.set(key, r)
    }
    writeRaster(term, r, tx, ty, false)
    const name = def.name.slice(0, TILE_W - 1)
    term.text(tx + Math.floor((TILE_W - 1 - name.length) / 2), ty + TILE_H - 1, name, 0xb8cbbd)
  })
  return pages
}

/** How many contact sheet pages `count` objects take in a w x h box. */
export function sheetPages(count: number, w: number, h: number): number {
  return Math.max(1, Math.ceil(count / sheetCapacity(w, h)))
}

/** Every object (or `ids`) as a still grid with names. Pages hold as many as fit the box. */
export function contactSheet(opts: ShelfOpts & { page: number }): CellFx {
  const ids = opts.ids ?? shapeIds()
  const cache = new Map<string, Raster>()
  return {
    region: opts.region ?? 'box',
    snap: () => {},
    draw(term) {
      drawSheet(term, opts, ids, opts.page, cache)
      return true
    },
  }
}

/**
 * A turntable that shows every object in turn: one full turn each, with its name and note. A key
 * stops it on the current object, at rest. In calm mode it is a still contact sheet instead.
 */
export function turntableGallery(opts: ShelfOpts & { start?: number; onShow?: (id: ShapeId, i: number) => void }): CellFx {
  const all = opts.ids ?? shapeIds()
  // Begin at `start` and wrap round, so a gallery restarted with new options keeps its place.
  const s0 = (((opts.start ?? 0) % all.length) + all.length) % all.length
  const ids = [...all.slice(s0), ...all.slice(0, s0)]
  const per = 4 / Math.max(0.05, opts.speed ?? 1)
  const cache = new Map<string, Raster>()
  const memory = rasterMemory()
  let snappedAt: number | null = null
  let lastT = 0
  let shown = -1
  return {
    region: opts.region ?? 'box',
    snap: () => (snappedAt ??= lastT),
    draw(term, t, calm) {
      lastT = t
      if (calm && snappedAt === null) {
        drawSheet(term, opts, all, 0, cache, 'Calm mode: all at rest')
        return true
      }
      const tt = snappedAt ?? t
      const i = Math.floor(tt / per) % ids.length
      const id = ids[i]
      const def = SHAPES[id]
      const n = (i + s0) % all.length
      if (i !== shown) {
        shown = i
        memory.w = 0 // a new object: nothing to hold over from the last one
        opts.onShow?.(id, n)
      }
      const hold = def.hold ?? HOLD
      const tilt = def.tilt + (opts.tiltOffset ?? 0)
      const f = (tt - Math.floor(tt / per) * per) / per
      const p: Pose = snappedAt !== null ? pose('still', 0, hold, tilt) : { angle: hold + ease(Math.min(1, f / 0.85)) * Math.PI * 2, tilt, roll: 0, fit: 'turn', rest: false }
      drawFrame(term, opts.x, opts.y, opts.w, opts.h, opts.frameStyle ?? 'line', opts.frameColor ?? 0x6a8a74, `${def.name} · ${n + 1} of ${all.length}`, def.note ?? '')
      writeRaster(term, rasterize(shapePoints(id), p.angle, p.tilt, opts.w - 2, opts.h - 2, opts.aspect, renderOpts(opts, p, snappedAt ?? t, memory)), opts.x + 1, opts.y + 1)
      return true
    },
  }
}

/** The cells-per-unit scale a shape gets in a box (for effects that move a shape across the screen). */
export function shapeScale(id: ShapeId, w: number, h: number, aspect: number, tiltOffset = 0): number {
  return fitScale(shapePoints(id), SHAPES[id].tilt + tiltOffset, w, h, aspect).scale
}
