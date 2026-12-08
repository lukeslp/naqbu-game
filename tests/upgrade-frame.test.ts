/**
 * An upgrade's frame takes its tier's color, a glint runs once around it, the name settles
 * into the caption, and rare and better finds throw a few sparks.
 */
import { describe, expect, it } from 'vitest'
import { CHARSET, COLS, F, ROWS, Term } from '../src/core/term'
import { COMMON_FRAME, GAME_FRAME, framePlace, frameWidth, objectFrame, upgradeLook, type FrameMote } from '../src/anim/object-frame'
import { Game, RARITY_COLOR } from '../src/game/game'

const BOX = new Set([...'─│┌┐└┘═║╔╗╚╝'])
const HERO = { x: 40, y: 16 }
const TITLE = 'Upgrade'
const CAPTION = 'Bow'

function channelSum(color: number): number {
  return ((color >> 16) & 255) / 255 + ((color >> 8) & 255) / 255 + (color & 255) / 255
}

function shot(term: Term): string {
  return `${term.glyph.join(',')}|${term.color.join(',')}|${term.flags.join(',')}`
}

function play(tier?: number, extra: { delay?: number; quiet?: () => boolean; calmEmit?: boolean } = {}) {
  const motes: { x: number; y: number; mote: FrameMote }[] = []
  const fx = objectFrame({
    shape: 'cube',
    title: TITLE,
    caption: CAPTION,
    aspect: 0.5,
    delay: extra.delay,
    tier,
    quiet: extra.quiet,
    hero: () => HERO,
    emit: extra.calmEmit === false ? undefined : (x, y, mote) => motes.push({ x, y, mote }),
  })
  const w = frameWidth(TITLE, CAPTION)
  const place = framePlace(HERO.x, HERO.y, w)
  return { fx, motes, w, place }
}

function draw(tier: number | undefined, t: number, calm = false) {
  const run = play(tier)
  const term = new Term()
  const alive = run.fx.draw(term, t, calm)
  return { ...run, term, alive }
}

/** The brightest box-drawing cell on the border: the glint, while it is running. */
function peak(term: Term, x: number, y: number, w: number, h: number): { at: string; lum: number } {
  let best = -1
  let at = ''
  const consider = (px: number, py: number) => {
    const ch = CHARSET[term.glyph[py * COLS + px]] ?? ''
    if (!BOX.has(ch)) return
    const i = (py * COLS + px) * 3
    const lum = term.color[i] + term.color[i + 1] + term.color[i + 2]
    if (lum > best) {
      best = lum
      at = `${px},${py}`
    }
  }
  for (let i = 0; i < w; i++) {
    consider(x + i, y)
    consider(x + i, y + h - 1)
  }
  for (let j = 1; j < h - 1; j++) {
    consider(x, y + j)
    consider(x + w - 1, y + j)
  }
  return { at, lum: best }
}

function interiorMean(term: Term, x: number, y: number, w: number, h: number): [number, number, number] {
  let n = 0
  let r = 0
  let g = 0
  let b = 0
  for (let j = y + 1; j < y + h - 1; j++) {
    for (let i = x + 1; i < x + w - 1; i++) {
      const k = j * COLS + i
      if (term.glyph[k] === 0) continue
      n++
      r += term.color[k * 3]
      g += term.color[k * 3 + 1]
      b += term.color[k * 3 + 2]
    }
  }
  expect(n).toBeGreaterThan(0)
  return [r / n, g / n, b / n]
}

describe('upgrade tier colors', () => {
  it('uses the rarity colors, and keeps a common find quiet', () => {
    expect(upgradeLook(0)).toMatchObject({ color: COMMON_FRAME, tint: COMMON_FRAME, sparks: 0, style: 'line', flags: 0 })
    expect(upgradeLook(0).color).not.toBe(RARITY_COLOR[0])
    for (const tier of [1, 2, 3, 4]) {
      const look = upgradeLook(tier)
      expect(look.color, String(tier)).toBe(RARITY_COLOR[tier])
      expect(look.tint, String(tier)).toBe(RARITY_COLOR[tier])
    }
    expect(upgradeLook(1).sparks).toBe(0)
    expect(upgradeLook(1).flags & F.GLOW).toBe(F.GLOW)
    expect(upgradeLook(1).flags & F.SHIMMER).toBe(0)
    expect(upgradeLook(2).sparks).toBeGreaterThan(0)
    expect(upgradeLook(2).flags & F.SHIMMER).toBe(F.SHIMMER)
    expect(upgradeLook(3).sparks).toBeGreaterThan(upgradeLook(2).sparks)
    expect(upgradeLook(4).sparks).toBeGreaterThan(upgradeLook(3).sparks)
    expect(upgradeLook(4).style).toBe('double')
    expect(upgradeLook(4).flags & F.LEGEND).toBe(F.LEGEND)
    expect(upgradeLook(4).glint).toBeGreaterThan(upgradeLook(0).glint)
    expect(upgradeLook(-2).color).toBe(COMMON_FRAME)
    expect(upgradeLook(9).color).toBe(RARITY_COLOR[4])
  })

  it('paints the frame, the title and the object in the tier color', () => {
    const hues: [number, (rgb: [number, number, number]) => boolean][] = [
      [0, ([r, g, b]) => g >= r && g >= b],
      [1, ([r, g, b]) => g > r && g > b],
      [2, ([r, g, b]) => b > r && b > g],
      [3, ([r, g, b]) => b > r && r > g],
      [4, ([r, g, b]) => r > g && g > b],
    ]
    for (const [tier, hue] of hues) {
      const { term, place } = draw(tier, 0.2, true)
      const look = upgradeLook(tier)
      const corner = place.y0 * COLS + place.x0
      expect(CHARSET[term.glyph[corner]], String(tier)).toBe(tier === 4 ? '╔' : '┌')
      const i = corner * 3
      expect(term.color[i] + term.color[i + 1] + term.color[i + 2], String(tier)).toBeCloseTo(channelSum(look.color), 5)
      expect(term.row(place.y0), String(tier)).toContain(TITLE)
      const titleAt = term.row(place.y0).indexOf(TITLE)
      const tc = (place.y0 * COLS + titleAt) * 3
      expect(term.color[tc] + term.color[tc + 1] + term.color[tc + 2], String(tier)).toBeCloseTo(channelSum(look.color), 5)
      expect(hue(interiorMean(term, place.x0, place.y0, place.x1 - place.x0, GAME_FRAME.h)), String(tier)).toBe(true)
      const flags = term.flags[corner]
      expect(flags & F.LEGEND, String(tier)).toBe(tier === 4 ? F.LEGEND : 0)
      expect(flags & F.SHIMMER, String(tier)).toBe(tier >= 2 ? F.SHIMMER : 0)
      expect(flags & F.GLOW, String(tier)).toBe(tier >= 1 ? F.GLOW : 0)
    }
  })

  it('leaves a depth emblem in the quiet green-grey, with no sparks', () => {
    const { term, place, motes } = draw(undefined, 0.05, false)
    const corner = place.y0 * COLS + place.x0
    expect(CHARSET[term.glyph[corner]]).toBe('┌')
    const i = corner * 3
    expect(term.color[i] + term.color[i + 1] + term.color[i + 2]).toBeCloseTo(channelSum(COMMON_FRAME), 5)
    expect(term.flags[corner] & (F.GLOW | F.SHIMMER | F.LEGEND)).toBe(0)
    expect(term.row(place.y0 + GAME_FRAME.h - 1)).toContain(CAPTION)
    expect(motes).toEqual([])
  })
})

describe('the life around an upgrade', () => {
  it('settles the name into the caption, and the glint runs once then is gone', () => {
    const run = play(2)
    const { place } = run
    const early = new Term()
    run.fx.draw(early, 0.02, false)
    expect(early.row(place.y0 + GAME_FRAME.h - 1)).not.toContain(CAPTION)
    expect(early.row(place.y0)).toContain(TITLE)

    const mid = new Term()
    run.fx.draw(mid, 0.45, false)
    const later = new Term()
    run.fx.draw(later, 0.95, false)
    const look = upgradeLook(2)
    const a = peak(mid, place.x0, place.y0, run.w, GAME_FRAME.h)
    const b = peak(later, place.x0, place.y0, run.w, GAME_FRAME.h)
    expect(a.lum).toBeGreaterThan(channelSum(look.color) + 0.15)
    expect(b.lum).toBeGreaterThan(channelSum(look.color) + 0.15)
    expect(a.at).not.toBe(b.at)

    const held = new Term()
    expect(run.fx.draw(held, 3, false)).toBe(true)
    expect(held.row(place.y0 + GAME_FRAME.h - 1)).toContain(CAPTION)
    expect(peak(held, place.x0, place.y0, run.w, GAME_FRAME.h).lum).toBeCloseTo(channelSum(look.color), 4)
    const still = new Term()
    expect(run.fx.draw(still, 3.4, false)).toBe(true)
    expect(shot(held)).toBe(shot(still))
    expect(run.fx.draw(new Term(), 3.6, false)).toBe(false)
  })

  it('draws the end state in calm, and a key finishes it', () => {
    const calm = play(4)
    const a = new Term()
    calm.fx.draw(a, 0.1, true)
    const b = new Term()
    calm.fx.draw(b, 3, true)
    expect(shot(a)).toBe(shot(b))
    expect(a.row(calm.place.y0 + GAME_FRAME.h - 1)).toContain(CAPTION)
    expect(calm.motes).toEqual([])
    expect(peak(a, calm.place.x0, calm.place.y0, calm.w, GAME_FRAME.h).lum).toBeCloseTo(channelSum(upgradeLook(4).color), 4)

    const keyed = play(4)
    keyed.fx.snap()
    const snapped = new Term()
    keyed.fx.draw(snapped, 0.2, false)
    const calmNow = new Term()
    play(4).fx.draw(calmNow, 0.2, true)
    expect(shot(snapped)).toBe(shot(calmNow))
    expect(keyed.motes).toEqual([])

    const moving = play(3)
    moving.fx.draw(new Term(), 0.25, false)
    moving.fx.snap()
    const c = new Term()
    moving.fx.draw(c, 0.4, false)
    const d = new Term()
    moving.fx.draw(d, 2.2, false)
    expect(shot(c)).toBe(shot(d))
    expect(c.row(moving.place.y0 + GAME_FRAME.h - 1)).toContain(CAPTION)
    expect(peak(c, moving.place.x0, moving.place.y0, moving.w, GAME_FRAME.h).lum).toBeCloseTo(channelSum(upgradeLook(3).color), 4)
  })

  it('throws sparks up around the box for rare and better, once', () => {
    for (const tier of [0, 1]) expect(draw(tier, 0.1).motes, String(tier)).toEqual([])
    const rare = play(2)
    rare.fx.draw(new Term(), 0.1, false)
    rare.fx.draw(new Term(), 0.8, false)
    expect(rare.motes).toHaveLength(upgradeLook(2).sparks)
    for (const s of rare.motes) {
      expect(s.mote.color).toBe(RARITY_COLOR[2])
      expect(s.mote.vy ?? 0).toBeLessThan(0)
      expect(CHARSET).toContain(s.mote.glyph)
      const onSide = s.x === rare.place.x0 || s.x === rare.place.x1 - 1
      const onTop = s.y === rare.place.y0
      expect(onSide || onTop).toBe(true)
      expect(s.x).toBeGreaterThanOrEqual(rare.place.x0)
      expect(s.x).toBeLessThan(rare.place.x1)
      expect(s.y).toBeGreaterThanOrEqual(rare.place.y0)
      expect(s.y).toBeLessThan(rare.place.y1)
    }
    const legend = draw(4, 0.1)
    expect(legend.motes.length).toBe(upgradeLook(4).sparks)
    expect(legend.motes.length).toBeGreaterThan(rare.motes.length)
    const frameG = (RARITY_COLOR[4] >> 8) & 255
    expect(legend.motes.some(s => ((s.mote.color >> 8) & 255) > frameG)).toBe(true)
    expect(draw(4, 0.1, true).motes).toEqual([])
  })

  it('stays inside its box, waits out its delay, and is dropped while a monster is in view', () => {
    const { fx, term, place } = draw(2, 0.4)
    expect(fx.region).toBe('box')
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        if (i >= place.x0 && i < place.x1 && j >= place.y0 && j < place.y1) continue
        expect(term.glyph[j * COLS + i], `${i},${j}`).toBe(0)
      }
    }
    const waited = play(2, { delay: GAME_FRAME.emblemDelay })
    const blank = new Term()
    expect(waited.fx.draw(blank, 0.4, false)).toBe(true)
    expect(blank.glyph[place.y0 * COLS + place.x0]).toBe(0)
    expect(waited.motes).toEqual([])
    const shown = new Term()
    expect(waited.fx.draw(shown, GAME_FRAME.emblemDelay + 0.2, false)).toBe(true)
    expect(CHARSET[shown.glyph[place.y0 * COLS + place.x0]]).toBe('┌')

    const dropped = play(4, { quiet: () => false })
    expect(dropped.fx.draw(new Term(), 0.2, false)).toBe(false)
    expect(dropped.motes).toEqual([])
  })
})

describe('the upgrade event carries the tier', () => {
  it('says how rare the piece is that just went on', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.key('Enter')
    for (const c of 'Tester') g.key(c)
    g.key('Enter')
    g.key('Tab') // skip the story -> Eridu
    g.events.length = 0
    const it = g.makeItem('skyiron')
    it.hit = 8
    it.dmg = 9
    expect(g.rarity(it)).toBe(4)
    expect(g.addToInv(it)).toBe(true)
    expect(g.autoEquip(it)).toBe(true)
    const up = g.events.find(e => e.t === 'upgrade')
    expect(up).toEqual({ t: 'upgrade', id: 'skyiron', name: g.itemName(it), tier: 4 })
  })
})

describe('the frame keeps on screen', () => {
  const inside = (r: { x0: number; y0: number; x1: number; y1: number }, v: { x0: number; y0: number; x1: number; y1: number }) => r.x0 >= v.x0 && r.y0 >= v.y0 && r.x1 <= v.x1 && r.y1 <= v.y1

  it('stays inside a phone window of the map wherever the hero stands in it', () => {
    // A portrait phone shows about 34 columns and 18 rows around the hero.
    for (const [vx, vy] of [[14, 2], [46, 2], [30, 10], [14, 10], [46, 10]]) {
      const view = { x0: vx, y0: vy, x1: vx + 34, y1: vy + 18 }
      for (let hx = view.x0; hx < view.x1; hx += 3) {
        for (let hy = view.y0; hy < view.y1; hy += 2) {
          const r = framePlace(hx, hy, 32, GAME_FRAME.h, view)
          expect(inside(r, view), `hero ${hx},${hy} in ${JSON.stringify(view)}`).toBe(true)
        }
      }
    }
  })

  it('without a view, sits over the hero on the whole map as before', () => {
    expect(framePlace(40, 20, 23)).toEqual({ x0: 29, y0: 7, x1: 52, y1: 19 })
    expect(framePlace(40, 5, 23)).toEqual({ x0: 29, y0: 7, x1: 52, y1: 19 })
  })

  it('centers on a view too narrow to hold it', () => {
    const r = framePlace(40, 15, 32, GAME_FRAME.h, { x0: 30, y0: 5, x1: 50, y1: 25 })
    expect((r.x0 + r.x1) / 2).toBe(40)
  })

  it('never leaves the map, even centered on a short view at the top (a desktop zoomed close)', () => {
    const r = framePlace(40, 3, 32, GAME_FRAME.h, { x0: 30, y0: 2, x1: 50, y1: 8 })
    expect(r.y0).toBeGreaterThanOrEqual(2)
    expect(r.y1).toBeLessThanOrEqual(28)
    expect(r.x0).toBeGreaterThanOrEqual(14)
    expect(r.x1).toBeLessThanOrEqual(80)
  })
})
