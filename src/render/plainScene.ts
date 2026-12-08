/**
 * The plain terminal: for a browser that will not start WebGL2 (or `?renderer=plain`). It draws
 * the same 80×30 grid with a 2D canvas, in the terminal font and each cell's own color, and keeps
 * the parts of the 3D scene the game relies on: the frame (a phone's map window, a desktop zoom),
 * which cell a tap lands on, and where a cell sits on the page. Effects, morphs, looks and swells
 * are left out; their calls do nothing, so the game plays the same, only plainer.
 */
import { CHARSET, COLS, POTION_GLYPH, ROWS, SCROLL_GLYPH, WEDGE_GLYPHS } from '../core/term'
import type { Term } from '../core/term'
import type { Presentation } from '../game/game'
import type { Atlas } from './atlas'
import type { MorphRect } from './morph'
import { DEFAULT_TUNING, type ViewTuning } from './tuning'
import type { Theme } from './scene'

type Rect = { x0: number; y0: number; x1: number; y1: number }

export class PlainScene {
  readonly plain = true
  readonly cellW = 1
  readonly cellH: number
  intensity = 1
  cleanDisplay = false
  tabletDisplay = false
  cedarFloor = false
  sandFloor = false
  readonly tuning: ViewTuning = { ...DEFAULT_TUNING }
  readonly themes = { relief: false, dream: false }
  readonly relief = { gap: 4.2, close: 0.7, turn: 0 }
  drift = 0
  onSwellPeak: ((dx: number, dy: number) => void) | null = null
  cover = false
  cutMotion = false
  effectClock: (() => number) | null = null
  fillGlass = false
  private readonly ctx: CanvasRenderingContext2D
  private frame: Rect = { x0: 0, y0: 0, x1: COLS, y1: ROWS }
  private band = { top: 0, bottom: 0, left: 0, right: 0 }
  private fit: { centerRow: number; minRow: number; maxRow: number } | null = null
  /** Cell size in CSS pixels, and the page position of cell (0, 0). */
  private px = { w: 10, h: 20, ox: 0, oy: 0 }

  constructor(readonly canvas: HTMLCanvasElement, readonly atlas: Atlas, private readonly family = 'UmbralTerm') {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No 2D canvas')
    this.ctx = ctx
    this.cellH = 1 / atlas.aspect
    this.resize()
  }

  /** The canvas as laid out, in CSS pixels (resize measures it). */
  private vw = 0
  private vh = 0

  dispose(): void {}

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    // The canvas as laid out (see GL resize): the window's size can lag a rotation on iOS.
    const box = this.canvas.getBoundingClientRect()
    this.vw = Math.round(box.width) || window.innerWidth
    this.vh = Math.round(box.height) || window.innerHeight
    this.canvas.width = Math.round(this.vw * dpr)
    this.canvas.height = Math.round(this.vh * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.layout()
  }

  setFrame(frame: Rect | null, band: { top: number; bottom: number; left?: number; right?: number } = { top: 0, bottom: 0 }, fit?: { centerRow: number; minRow: number; maxRow: number }): void {
    this.frame = frame ?? { x0: 0, y0: 0, x1: COLS, y1: ROWS }
    this.band = { top: band.top, bottom: band.bottom, left: band.left ?? 0, right: band.right ?? 0 }
    this.fit = fit ?? null
    this.layout()
  }

  /** The frame on screen: by width on a phone (centered on the fit row), else contained whole. */
  private layout(): void {
    const w = Math.max(1, this.vw - this.band.left - this.band.right)
    const h = Math.max(1, this.vh - this.band.top - this.band.bottom)
    const f = this.frame
    const cols = Math.max(1, f.x1 - f.x0), rows = Math.max(1, f.y1 - f.y0)
    const aspect = this.cellH // cell height in cell widths
    const cw = this.fit ? w / cols : Math.min(w / cols, h / (rows * aspect))
    const ch = cw * aspect
    const v = this.visibleCells()
    const ox = this.band.left + (w - (v.x1 - v.x0) * cw) / 2 - v.x0 * cw
    const oy = this.band.top + (h - (v.y1 - v.y0) * ch) / 2 - v.y0 * ch
    this.px = { w: cw, h: ch, ox, oy }
  }

  visibleCells(): Rect {
    const f = this.frame
    if (!this.fit) return { ...f }
    const w = Math.max(1, this.vw - this.band.left - this.band.right)
    const h = Math.max(1, this.vh - this.band.top - this.band.bottom)
    const ch = (w / Math.max(1, f.x1 - f.x0)) * this.cellH
    const halfRows = h / ch / 2
    const { centerRow: want, minRow, maxRow } = this.fit
    const c = maxRow - minRow <= halfRows * 2 ? (minRow + maxRow) / 2 : Math.max(minRow + halfRows, Math.min(maxRow - halfRows, want))
    return { x0: f.x0, x1: f.x1, y0: c - halfRows, y1: c + halfRows }
  }

  render(term: Term, _pres: Presentation, _dt: number, _time: number): void {
    const { ctx } = this
    const { w, h, ox, oy } = this.px
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, this.vw, this.vh)
    ctx.font = `${Math.max(6, h * 0.82)}px ${this.family}, ui-monospace, monospace`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const v = this.visibleCells()
    const y0 = Math.max(0, Math.floor(v.y0)), y1 = Math.min(ROWS, Math.ceil(v.y1))
    const x0 = Math.max(0, Math.floor(v.x0)), x1 = Math.min(COLS, Math.ceil(v.x1))
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * COLS + x
        const g = term.glyph[i]
        if (!g) continue
        let ch = CHARSET[g] ?? '?'
        if (ch === POTION_GLYPH) ch = '!'
        else if (ch === SCROLL_GLYPH) ch = '?'
        else if (ch === WEDGE_GLYPHS.lowerRight) ch = '◢'
        else if (ch === WEDGE_GLYPHS.lowerLeft) ch = '◣'
        else if (ch === WEDGE_GLYPHS.upperLeft) ch = '◤'
        else if (ch === WEDGE_GLYPHS.upperRight) ch = '◥'
        if (ch === ' ') continue
        const a = term.alpha[i]
        if (a <= 0.02) continue
        const r = Math.round(Math.min(1, term.color[i * 3]) * 255)
        const gg = Math.round(Math.min(1, term.color[i * 3 + 1]) * 255)
        const b = Math.round(Math.min(1, term.color[i * 3 + 2]) * 255)
        ctx.fillStyle = `rgba(${r},${gg},${b},${Math.min(1, a) * this.intensity})`
        ctx.fillText(ch, ox + (x + 0.5) * w, oy + (y + 0.5) * h)
      }
    }
  }

  cellAt(clientX: number, clientY: number): { x: number; y: number } | null {
    const { w, h, ox, oy } = this.px
    const x = (clientX - ox) / w, y = (clientY - oy) / h
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null
    return { x, y }
  }

  pick(clientX: number, clientY: number): [number, number] | null {
    const c = this.cellAt(clientX, clientY)
    return c ? [Math.floor(c.x), Math.floor(c.y)] : null
  }

  cellToScreen(col: number, row: number): { x: number; y: number } {
    const { w, h, ox, oy } = this.px
    return { x: ox + (col + 0.5) * w, y: oy + (row + 0.5) * h }
  }

  // ── Effects the plain terminal leaves out ─────────────────────────────────────────────
  setTheme(_t: Theme): void {}
  levelTransition(): void {}
  hurtPulse(_amount: number): void {}
  glitchPulse(_v = 1): void {}
  flashPulse(_v = 0.6): void {}
  powerCycle(): void {}
  burst(_cx: number, _cy: number, _glyph: string, _color: number, _count: number, _power: number, _big = false): void {}
  particle(_cx: number, _cy: number, _o: unknown): void {}
  pulseLens(_cx: number, _cy: number, _strength: number, _seconds: number): void {}
  hitSpark(_cx: number, _cy: number, _color: number, _crit = false): void {}
  bolt(_path: [number, number][], _color: number): void {}
  beginMorph(..._args: unknown[]): void {}
  morphWithin(_rect: MorphRect | null, _center: [number, number] | null = null, _cells: readonly MorphRect[] | null = null): void {}
  setLitMask(_mask: ArrayLike<number> | null): void {}
  startSwell(_o: { amp: number; angle: number; heavy: boolean; seconds?: number }): boolean { return false }
  get swelling(): boolean { return false }
  stopSwell(): void {}
  snapMorph(): void {}
  setMorphProgress(_progress: number | null): void {}
  setMorphTime(_timeSeconds: number | null): void {}
  clearTransientEffects(): void {}
  primeAudition(_pres: Presentation): void {}
  startMarginSheet(_opts?: { seconds?: number; color?: number; centerRow?: number }): void {}
  stopMarginSheet(): void {}
  get morphing(): boolean { return false }
}
