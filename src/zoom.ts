/**
 * A mouse or a trackpad zooms the whole terminal. The wheel (and a pinch, which arrives as the
 * same gesture) zooms toward the pointer. Dragging pans. Zoomed all the way out is the ordinary
 * screen. While you play, the view follows you and recentres when you near its edge; a drag or a
 * zoom holds where you put it until you next step. 0, or a double-click on empty floor, returns
 * the whole screen. The zoom is remembered in this browser. Menus and the other screens stay the
 * whole screen: only play, aiming and the stairs prompt use the zoom.
 *
 * The side panel and the message lines are part of the same picture, so they grow with the map.
 * When the window has room it keeps the panel, and the lines at the top or the foot, in view.
 */
import { COLS, ROWS } from './core/term'
import { Game } from './game/game'
import { MAP_H, MAP_W, MAP_X, MAP_Y, idx, inBounds } from './game/mapgen'
import { T } from './game/types'

/** Closest zoom: as close as a phone's pinch (ZOOM_MIN in src/mobile.ts). Columns across. */
export const ZOOM_MIN_COLS = 20
/** The ordinary screen: every column. */
export const ZOOM_MAX_COLS = COLS
/** The first trip into the Reed Marsh briefly starts closer, without changing a saved zoom. */
export const FIRST_MARSH_COLS = 50
/** The first-floor focus lasts exactly as long as the Reed Marsh wall reveal. */
export const FIRST_MARSH_FOCUS_MS = 4000
/** Remembered per browser, apart from the phone's own zoom. */
export const ZOOM_KEY = 'umbral-desktop-zoom-v1'
/**
 * How fast the wheel zooms. A typical notch is about a hundred pixels, and a trackpad pinch
 * arrives as a stream of smaller ones. Positive deltaY (wheel down) shows more of the screen.
 */
export const WHEEL_GAIN = 0.0022
/** Two clicks this close, on the same empty floor, return the whole screen. */
export const DOUBLE_MS = 500

export interface ViewFrame {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface Tap {
  t: number
  col: number
  row: number
  /** Empty floor, so a second click there returns the whole screen. */
  empty: boolean
}

export function fullFrame(): ViewFrame {
  return { x0: 0, y0: 0, x1: COLS, y1: ROWS }
}

export function clampCols(cols: number): number {
  return Math.max(ZOOM_MIN_COLS, Math.min(ZOOM_MAX_COLS, cols))
}

/** A saved zoom, or the whole screen when the browser has none or it cannot be read. */
export function loadZoomCols(raw: string | null): number {
  if (raw == null || raw === '') return ZOOM_MAX_COLS
  const n = Number(raw)
  if (!Number.isFinite(n) || n < ZOOM_MIN_COLS || n > ZOOM_MAX_COLS) return ZOOM_MAX_COLS
  return n
}

/** Line and page wheel modes, turned into pixels. */
export function wheelPixels(deltaY: number, deltaMode: number, pageHeight: number): number {
  if (deltaMode === 1) return deltaY * 16
  if (deltaMode === 2) return deltaY * pageHeight
  return deltaY
}

export function colsAfterWheel(cols: number, deltaY: number): number {
  if (!deltaY) return clampCols(cols)
  return clampCols(cols * Math.exp(deltaY * WHEEL_GAIN))
}

export function frameSize(cols: number): { w: number; h: number } {
  const w = clampCols(cols)
  return { w, h: (w * ROWS) / COLS }
}

/** Keep the window inside the terminal. Its width and height stay put. */
export function clampFrame(frame: ViewFrame): ViewFrame {
  const w = Math.min(COLS, frame.x1 - frame.x0)
  const h = Math.min(ROWS, frame.y1 - frame.y0)
  const x0 = Math.max(0, Math.min(COLS - w, frame.x0))
  const y0 = Math.max(0, Math.min(ROWS - h, frame.y0))
  return { x0, y0, x1: x0 + w, y1: y0 + h }
}

/**
 * A new zoom that keeps the cell under the pointer under the pointer. All the way out is the
 * whole screen, wherever the pointer sits.
 */
export function zoomToward(frame: ViewFrame, cols: number, ax: number, ay: number): ViewFrame {
  const { w, h } = frameSize(cols)
  if (w >= COLS - 1e-3) return fullFrame()
  const w0 = frame.x1 - frame.x0
  const h0 = frame.y1 - frame.y0
  const fx = w0 > 1e-6 ? (ax - frame.x0) / w0 : 0.5
  const fy = h0 > 1e-6 ? (ay - frame.y0) / h0 : 0.5
  const x0 = ax - fx * w
  const y0 = ay - fy * h
  return clampFrame({ x0, y0, x1: x0 + w, y1: y0 + h })
}

/**
 * A render-only opening frame for the first Reed Marsh arrival. A player already closer keeps
 * their own frame; otherwise the hero stays under the same part of the screen as ordinary zoom.
 * This never changes MapZoom's saved columns, frame or held state.
 */
export function firstMarshFrame(frame: ViewFrame | null, col: number, row: number): ViewFrame {
  if (frame && frame.x1 - frame.x0 <= FIRST_MARSH_COLS) return frame
  // The whole side panel stays in view: the frame starts at the left edge and
  // widens, if it must, to keep the hero a few columns inside its right edge.
  const w = clampCols(Math.max(FIRST_MARSH_COLS, col + 8))
  if (w >= COLS - 1e-3) return fullFrame()
  const near = zoomToward(fullFrame(), w, col, row)
  return { x0: 0, y0: near.y0, x1: w, y1: near.y1 }
}

/** Only a player's first downward Naqbu descent gets the brief opening frame. */
export function firstMarshFocusUntil(depth: number, first: boolean, via: string, ownsRun: boolean, wolf: boolean, quiet: boolean, now: number): number {
  return depth === 1 && first && via === 'down' && ownsRun && !wolf && !quiet ? now + FIRST_MARSH_FOCUS_MS : -1
}

/** Slide the window. Positive dx shows columns further to the right. */
export function panBy(frame: ViewFrame, dx: number, dy: number): ViewFrame {
  return clampFrame({ x0: frame.x0 + dx, y0: frame.y0 + dy, x1: frame.x1 + dx, y1: frame.y1 + dy })
}

/** The same margins as the level's own window, and less when the zoomed window is smaller. */
function edgeMargin(span: number, cap: number): number {
  return Math.max(1, Math.min(cap, Math.floor(span / 5)))
}

/** Origins that keep `pos` clear of the window's edge, and the window inside the terminal. */
function originRange(pos: number, span: number, margin: number, limit: number): [number, number] {
  const max = Math.max(0, limit - span)
  if (span - margin * 2 <= 0) {
    const c = Math.max(0, Math.min(max, pos - span / 2))
    return [c, c]
  }
  let lo = pos - (span - margin)
  let hi = pos - margin
  lo = Math.max(0, Math.min(max, lo))
  hi = Math.max(0, Math.min(max, hi))
  if (lo > hi) {
    const c = Math.max(0, Math.min(max, pos - span / 2))
    return [c, c]
  }
  return [lo, hi]
}

/**
 * Stay put while you are clear of the edge. When you are not, slide just enough, and prefer the
 * side panel (the left edge) and, vertically, the status line or else the message lines, whenever
 * that still leaves you clear of the edge.
 */
export function followFrame(frame: ViewFrame, col: number, row: number): ViewFrame {
  const px = col + 0.5
  const py = row + 0.5
  const w = frame.x1 - frame.x0
  const h = frame.y1 - frame.y0
  if (w >= COLS - 1e-3 && h >= ROWS - 1e-3) return fullFrame()
  const mx = edgeMargin(w, 8)
  const my = edgeMargin(h, 5)
  const clearX = px >= frame.x0 + mx && px <= frame.x1 - mx
  const clearY = py >= frame.y0 + my && py <= frame.y1 - my
  if (clearX && clearY) return frame
  let x0 = frame.x0
  let y0 = frame.y0
  if (!clearX) {
    const range = originRange(px, w, mx, COLS)
    x0 = range[0] <= 0 && 0 <= range[1] ? 0 : Math.max(range[0], Math.min(range[1], px - w / 2))
  }
  if (!clearY) {
    const range = originRange(py, h, my, ROWS)
    const foot = ROWS - h
    y0 = range[0] <= 0 && 0 <= range[1] ? 0 : range[0] <= foot && foot <= range[1] ? foot : Math.max(range[0], Math.min(range[1], py - h / 2))
  }
  return { x0, y0, x1: x0 + w, y1: y0 + h }
}

/** A second click on the same empty floor, soon enough to be a double-click. */
export function doubleTap(prev: Tap | null, col: number, row: number, t: number): boolean {
  return !!prev && prev.empty && prev.col === col && prev.row === row && t >= prev.t && t - prev.t < DOUBLE_MS
}

/** Seen floor with nothing on it: not you, a monster, an item, a door or the stairs. */
export function openFloor(g: Game, col: number, row: number): boolean {
  if (g.mode !== 'play' || !g.lv || !g.p) return false
  if (col < MAP_X || row < MAP_Y || col >= MAP_X + MAP_W || row >= MAP_Y + MAP_H) return false
  const x = col - MAP_X + g.viewX
  const y = row - MAP_Y + g.viewY
  if (!inBounds(g.lv, x, y)) return false
  const i = idx(g.lv, x, y)
  if (g.lv.seen[i] !== 1) return false
  if ((g.lv.tiles[i] as T) !== T.FLOOR) return false
  if (g.p.x === x && g.p.y === y) return false
  if (g.monsterAt(x, y)) return false
  if (g.lv.items.some(it => it.x === x && it.y === y)) return false
  return true
}

/**
 * The desktop zoom: how many columns are in view, and the window those columns frame. A drag or
 * a zoom holds the window until you step.
 */
export class MapZoom {
  cols: number
  frame: ViewFrame
  /** You dragged or zoomed; the view waits here until you step. */
  held = false
  /** The button is down and the view is following the pointer. */
  dragging = false
  private holdAt: { x: number; y: number } | null = null
  private origin: { x: number; y: number; frame: ViewFrame; sx: number; sy: number } | null = null

  constructor(saved: string | null) {
    this.cols = loadZoomCols(saved)
    this.frame = fullFrame()
  }

  stored(): string {
    return String(Math.round(this.cols * 100) / 100)
  }

  reset(): void {
    this.cols = ZOOM_MAX_COLS
    this.frame = fullFrame()
    this.held = false
    this.holdAt = null
    this.dragging = false
    this.origin = null
  }

  /** Make the window match `cols` before a zoom, a drag or a follow step uses it. */
  private synced(player: { x: number; y: number }): void {
    const { w, h } = frameSize(this.cols)
    if (w >= COLS - 1e-3) {
      this.frame = fullFrame()
      return
    }
    const sw = this.frame.x1 - this.frame.x0
    const sh = this.frame.y1 - this.frame.y0
    if (Math.abs(sw - w) <= 0.05 && Math.abs(sh - h) <= 0.05) return
    const ax = this.held ? (this.frame.x0 + this.frame.x1) / 2 : player.x + 0.5
    const ay = this.held ? (this.frame.y0 + this.frame.y1) / 2 : player.y + 0.5
    this.frame = zoomToward(fullFrame(), this.cols, ax, ay)
  }

  /** Wheel or pinch. The cell under the pointer stays under it. Returns whether the zoom changed. */
  wheel(pixels: number, ax: number, ay: number, player: { x: number; y: number }): boolean {
    this.synced(player)
    const next = colsAfterWheel(this.cols, pixels)
    if (Math.abs(next - this.cols) < 1e-6) return false
    this.cols = next
    if (next >= COLS - 1e-3) {
      this.reset()
      return true
    }
    this.frame = zoomToward(this.frame, next, ax, ay)
    this.held = true
    this.holdAt = { x: player.x, y: player.y }
    return true
  }

  /** Remember where the drag started. `sx` and `sy` are pixels per column and row. */
  grasp(clientX: number, clientY: number, sx: number, sy: number, player: { x: number; y: number }): void {
    this.synced(player)
    this.origin = { x: clientX, y: clientY, frame: { ...this.frame }, sx, sy }
    this.dragging = false
  }

  /**
   * The pointer moved far enough to be a drag. The letters follow it. False when there is nothing
   * to pan (already the whole screen, or the pointer has not been grasped).
   */
  dragTo(clientX: number, clientY: number, player: { x: number; y: number }): boolean {
    const o = this.origin
    if (!o || Math.abs(o.sx) < 0.5 || Math.abs(o.sy) < 0.5) return false
    if (this.cols >= COLS - 1e-3) return false
    // Dragging right pulls the letters right, so the window looks further left.
    const dx = (clientX - o.x) / o.sx
    const dy = (clientY - o.y) / o.sy
    this.frame = panBy(o.frame, -dx, -dy)
    this.held = true
    this.holdAt = { x: player.x, y: player.y }
    this.dragging = true
    return true
  }

  /** The button is up. A drag still holds the view until you step. */
  release(): void {
    this.origin = null
    this.dragging = false
  }

  /**
   * Each frame on the map. The window, or null for the whole screen (zoomed all the way out, or
   * any screen that is not the map).
   */
  step(col: number, row: number): ViewFrame | null {
    if (this.held && this.holdAt && (this.holdAt.x !== col || this.holdAt.y !== row)) {
      this.held = false
      this.holdAt = null
    }
    this.synced({ x: col, y: row })
    if (this.cols >= COLS - 1e-3) return null
    if (!this.held) this.frame = followFrame(this.frame, col, row)
    return this.frame
  }
}
