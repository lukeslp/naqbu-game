import { describe, expect, it } from 'vitest'
import { COLS, ROWS } from '../src/core/term'
import { Game } from '../src/game/game'
import { idx, MAP_X, MAP_Y, MAP_W, MAP_H } from '../src/game/mapgen'
import { T } from '../src/game/types'
import { HELP, HELP_GROUPS, HELP_PAGES } from '../src/game/view'
import { ZOOM_MIN } from '../src/mobile'
import {
  DOUBLE_MS,
  FIRST_MARSH_COLS,
  FIRST_MARSH_FOCUS_MS,
  MapZoom,
  WHEEL_GAIN,
  ZOOM_MAX_COLS,
  ZOOM_MIN_COLS,
  colsAfterWheel,
  doubleTap,
  firstMarshFrame,
  firstMarshFocusUntil,
  followFrame,
  fullFrame,
  loadZoomCols,
  openFloor,
  panBy,
  wheelPixels,
  zoomToward,
  type ViewFrame,
} from '../src/zoom'

describe('zooming the terminal', () => {
  it('matches the phone at its closest, and the whole screen at its furthest', () => {
    expect(ZOOM_MIN_COLS).toBe(ZOOM_MIN)
    expect(ZOOM_MAX_COLS).toBe(COLS)
  })

  it('turns the wheel into columns, and stops at either end', () => {
    expect(colsAfterWheel(40, 0)).toBe(40)
    expect(colsAfterWheel(40, 100)).toBeCloseTo(40 * Math.exp(100 * WHEEL_GAIN), 5)
    expect(colsAfterWheel(40, -100)).toBeLessThan(40)
    expect(colsAfterWheel(ZOOM_MIN_COLS, -500)).toBe(ZOOM_MIN_COLS)
    expect(colsAfterWheel(COLS, 500)).toBe(COLS)
    expect(wheelPixels(2, 1, 1000)).toBe(32)
    expect(wheelPixels(1, 2, 800)).toBe(800)
    expect(wheelPixels(40, 0, 800)).toBe(40)
  })

  it('remembers a zoom, and treats a blank or a broken one as the whole screen', () => {
    expect(loadZoomCols(null)).toBe(COLS)
    expect(loadZoomCols('')).toBe(COLS)
    expect(loadZoomCols('nope')).toBe(COLS)
    expect(loadZoomCols('10')).toBe(COLS)
    expect(loadZoomCols('90')).toBe(COLS)
    expect(loadZoomCols('34.5')).toBe(34.5)
  })

  it('zooms toward a cell, and all the way out is exactly the whole screen', () => {
    const full = fullFrame()
    const at = { x: 40, y: 15 }
    const f = zoomToward(full, 40, at.x, at.y)
    expect((at.x - f.x0) / (f.x1 - f.x0)).toBeCloseTo(at.x / COLS, 5)
    expect((at.y - f.y0) / (f.y1 - f.y0)).toBeCloseTo(at.y / ROWS, 5)
    expect(f.x1 - f.x0).toBeCloseTo(40, 5)
    expect(f.y1 - f.y0).toBeCloseTo(15, 5)
    expect(zoomToward(f, COLS, 10, 10)).toEqual({ x0: 0, y0: 0, x1: COLS, y1: ROWS })
  })

  it('keeps a zoomed-out window inside the terminal', () => {
    const tight: ViewFrame = { x0: 0, y0: 0, x1: 20, y1: 7.5 }
    const out = zoomToward(tight, 70, 1, 1)
    expect(out.x0).toBe(0)
    expect(out.y0).toBe(0)
    expect(out.x1 - out.x0).toBeCloseTo(70, 5)
    expect(out.y1).toBeLessThanOrEqual(ROWS)
  })

  it('frames a first Reed Marsh arrival closer without disturbing a closer saved view', () => {
    const opening = firstMarshFrame(null, 40, 15)
    expect(opening.x1 - opening.x0).toBeCloseTo(FIRST_MARSH_COLS, 5)
    expect(opening.y1 - opening.y0).toBeCloseTo(FIRST_MARSH_COLS * ROWS / COLS, 5)
    // The whole side panel shows, and a hero far to the right widens the frame rather than leaving it.
    expect(opening.x0).toBe(0)
    const far = firstMarshFrame(null, 60, 15)
    expect([far.x0, far.x1]).toEqual([0, 68])
    expect(firstMarshFrame(null, 75, 15)).toEqual({ x0: 0, y0: 0, x1: COLS, y1: ROWS })
    const saved = { x0: 12, y0: 5, x1: 52, y1: 20 }
    expect(firstMarshFrame(saved, 40, 15)).toBe(saved)
  })

  it('focuses only a player’s first downward Reed Marsh arrival, never Calm visuals', () => {
    expect(firstMarshFocusUntil(1, true, 'down', true, false, false, 200)).toBe(200 + FIRST_MARSH_FOCUS_MS)
    for (const c of [
      { depth: 1, first: true, via: 'start', owns: true, wolf: false, quiet: false },
      { depth: 1, first: false, via: 'down', owns: true, wolf: false, quiet: false },
      { depth: 1, first: true, via: 'down', owns: false, wolf: false, quiet: false },
      { depth: 1, first: true, via: 'down', owns: true, wolf: true, quiet: false },
      { depth: 1, first: true, via: 'down', owns: true, wolf: false, quiet: true },
      { depth: 2, first: true, via: 'down', owns: true, wolf: false, quiet: false },
    ]) {
      expect(firstMarshFocusUntil(c.depth, c.first, c.via, c.owns, c.wolf, c.quiet, 200)).toBe(-1)
    }
  })

  it('pans, and stops at the edge of the terminal', () => {
    expect(panBy({ x0: 10, y0: 4, x1: 50, y1: 19 }, 3, -1)).toEqual({ x0: 13, y0: 3, x1: 53, y1: 18 })
    expect(panBy({ x0: 0, y0: 0, x1: 40, y1: 15 }, -5, -5)).toEqual({ x0: 0, y0: 0, x1: 40, y1: 15 })
  })

  it('stays put while you are clear of the edge', () => {
    const frame: ViewFrame = { x0: 10, y0: 5, x1: 60, y1: 23.75 }
    expect(followFrame(frame, 30, 12)).toBe(frame)
  })

  it('slides to the side panel when you near the left edge and there is room', () => {
    const frame: ViewFrame = { x0: 10, y0: 5, x1: 60, y1: 23.75 }
    expect(followFrame(frame, 16, 12)).toEqual({ x0: 0, y0: 5, x1: 50, y1: 23.75 })
  })

  it('keeps the message lines when you near the bottom and they fit', () => {
    const frame: ViewFrame = { x0: 0, y0: 0, x1: 40, y1: 15 }
    // High on the map: the lines at the foot do not fit, so the window only drops enough.
    expect(followFrame(frame, 20, 12).y0).toBeCloseTo(5, 5)
    // Low on the map: the window sits on the message lines.
    const low = followFrame(frame, 20, 22)
    expect(low.y0).toBeCloseTo(15, 5)
    expect(low.y1).toBeCloseTo(30, 5)
  })
})

describe('holding a zoom until you step', () => {
  it('a drag holds the window, and the next step lets it follow again', () => {
    const z = new MapZoom('40')
    const first = z.step(40, 15)!
    expect(first.x1 - first.x0).toBeCloseTo(40, 5)
    const player = { x: 40, y: 15 }
    z.grasp(0, 0, 10, 10, player)
    expect(z.dragTo(30, 0, player)).toBe(true)
    expect(z.frame.x0).toBeCloseTo(first.x0 - 3, 5)
    const dragged = { ...z.frame }
    expect(z.step(40, 15)).toEqual(dragged)
    z.release()
    expect(z.dragging).toBe(false)
    expect(z.held).toBe(true)
    const edge = Math.floor(dragged.x0)
    const followed = z.step(edge, 15)!
    expect(followed.x0).not.toBeCloseTo(dragged.x0, 1)
  })

  it('the wheel holds too, and zooming all the way out clears it', () => {
    const z = new MapZoom(null)
    expect(z.step(40, 15)).toBeNull()
    expect(z.wheel(-100, 20, 10, { x: 40, y: 15 })).toBe(true)
    expect(z.cols).toBeLessThan(COLS)
    expect(z.held).toBe(true)
    const held = { ...z.frame }
    expect(z.step(40, 15)).toEqual(held)
    expect(z.wheel(5000, 20, 10, { x: 40, y: 15 })).toBe(true)
    expect(z.cols).toBe(COLS)
    expect(z.step(40, 15)).toBeNull()
  })

  it('will not pan the whole screen, and remembers what the wheel settled on', () => {
    const z = new MapZoom(null)
    z.grasp(0, 0, 10, 10, { x: 40, y: 15 })
    expect(z.dragTo(40, 0, { x: 40, y: 15 })).toBe(false)
    const close = new MapZoom('20')
    expect(close.wheel(-1000, 10, 10, { x: 10, y: 10 })).toBe(false)
    expect(close.cols).toBe(20)
    const z2 = new MapZoom(null)
    z2.wheel(-200, 40, 15, { x: 40, y: 15 })
    expect(loadZoomCols(z2.stored())).toBe(Math.round(z2.cols * 100) / 100)
  })

  it('counts a second click on the same empty floor', () => {
    const tap = { t: 1000, col: 20, row: 10, empty: true }
    expect(doubleTap(tap, 20, 10, 1000 + DOUBLE_MS - 1)).toBe(true)
    expect(doubleTap(tap, 20, 10, 1000 + DOUBLE_MS)).toBe(false)
    expect(doubleTap(tap, 21, 10, 1200)).toBe(false)
    expect(doubleTap({ ...tap, empty: false }, 20, 10, 1200)).toBe(false)
    expect(doubleTap(null, 20, 10, 1200)).toBe(false)
  })
})

describe('empty floor', () => {
  function play(): Game {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.nextSeed = 'empty-floor-zoom'
    g.key('Enter')
    for (const c of 'Zoom') g.key(c)
    g.key('Enter')
    g.key('Tab') // skip the story -> Eridu
    g.changeLevel(1, 'down')
    return g
  }

  it('is a seen floor with nothing on it', () => {
    const g = play()
    expect(openFloor(g, 0, 10)).toBe(false)
    expect(openFloor(g, g.cellX(g.p.x), g.cellY(g.p.y))).toBe(false)
    let floor = false
    let wall = false
    let unseen = false
    for (let y = 0; y < g.lv.h && !(floor && wall && unseen); y++) {
      for (let x = 0; x < g.lv.w; x++) {
        const i = idx(g.lv, x, y)
        const col = g.cellX(x)
        const row = g.cellY(y)
        // Seen terrain may extend past the terminal's camera window.
        if (col < MAP_X || col >= MAP_X + MAP_W || row < MAP_Y || row >= MAP_Y + MAP_H) {
          expect(openFloor(g, col, row)).toBe(false)
          continue
        }
        if (g.lv.seen[i] !== 1) {
          if (!unseen) expect(openFloor(g, col, row)).toBe(false)
          unseen = true
          continue
        }
        const tile = g.lv.tiles[i] as T
        if (tile === T.FLOOR && (x !== g.p.x || y !== g.p.y) && !g.monsterAt(x, y) && !g.lv.items.some(it => it.x === x && it.y === y)) {
          expect(openFloor(g, col, row)).toBe(true)
          floor = true
        } else if (tile === T.WALL || tile === T.DOOR || tile === T.DOWN || tile === T.UP) {
          expect(openFloor(g, col, row)).toBe(false)
          wall = true
        }
      }
    }
    expect(floor).toBe(true)
    const it = g.lv.items[0]
    if (it) expect(openFloor(g, g.cellX(it.x), g.cellY(it.y))).toBe(false)
  })
})

describe('the help line', () => {
  it('fits on the commands screen', () => {
    const line = HELP.find(([k]) => k.includes('wheel'))
    expect(line?.[0].length).toBeLessThanOrEqual(25)
    expect(line?.[1].length).toBeLessThanOrEqual(COLS - 3 - 30)
    // Each page: from row 3, a heading per group, its keys, a blank row; the foot starts at row 26.
    for (const page of HELP_PAGES) {
      const rows = page.reduce((n, gi) => n + 1 + HELP_GROUPS[gi].keys.length + 1, 0)
      expect(3 + rows - 1).toBeLessThanOrEqual(25)
    }
    for (const [k, v] of HELP) {
      expect(k.length).toBeLessThanOrEqual(24)
      expect(v.length).toBeLessThanOrEqual(COLS - 3 - 30)
    }
  })
})
