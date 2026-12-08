import { describe, expect, it } from 'vitest'
import {
  ARRIVAL_REGION,
  ROAD,
  placeArrival,
  roadCells,
  roadLength,
} from '../src/anim/arrivals'
import { CHARSET, COLS, F, Term } from '../src/core/term'
import type { CellFx } from '../src/anim/layer'

const at = (x: number, y: number) => y * COLS + x
const ch = (t: Term, x: number, y: number) => CHARSET[t.glyph[at(x, y)]]

/** A north-south corridor of floor. The longest run is south; an item ends it. */
function corridor(): Term {
  const t = new Term()
  t.clear()
  for (let y = 6; y <= 24; y++) {
    t.put(40, y, y === 8 ? '@' : '.', 0x888888, y === 8 ? 3 : 0, F.MAP)
    t.put(39, y, '#', 0xaaaaaa, 1, F.MAP)
    t.put(41, y, '#', 0xaaaaaa, 1, F.MAP)
  }
  for (let x = 42; x <= 46; x++) t.put(x, 8, '.', 0x888888, 0, F.MAP)
  t.put(47, 8, 'g', 0x44ff44, 2.5, F.MAP | F.GLOW)
  t.put(40, 20, '!', 0xff44ff, 1.5, F.MAP | F.GLOW)
  t.put(50, 8, '#', 0xaaaaaa, 1, F.MAP)
  return t
}

const draw = (fx: CellFx, t: number, calm: boolean, term: Term) => {
  const on = fx.draw(term, t, calm)
  return on
}

describe('arrivals on the map', () => {
  it('leaves the Seven Gates clear and plays only the short road at 200 ft', () => {
    expect(placeArrival(4, 40, 12)?.region).toBe(ARRIVAL_REGION)
    for (const d of [0, 1, 2, 3, 5, 6, 7, 8, 9, 10]) expect(placeArrival(d, 40, 12)).toBeNull()
    expect(roadLength).toBeCloseTo(3.65)
    expect(roadLength).toBeLessThan(4)
  })
})

describe('the road at 200 ft', () => {
  it('runs south when that way is longest, and stops at anything that is not floor', () => {
    const cells = roadCells(corridor(), 40, 8)
    expect(cells.map(c => c.y)).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19])
    expect(cells.every(c => !c.horiz)).toBe(true)
    const plus = new Term()
    plus.clear()
    plus.put(40, 10, '@', 0xffffff, 3, F.MAP)
    for (let n = 1; n <= 4; n++) {
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) plus.put(40 + dx * n, 10 + dy * n, '.', 0x888888, 0, F.MAP)
    }
    // Past the floor you have seen it runs on into the dark, as far as it reaches inside the map.
    const on = roadCells(plus, 40, 10)
    expect(on).toHaveLength(ROAD.max)
    expect(on.slice(0, 5).map(c => [c.x, c.y])).toEqual([[41, 10], [42, 10], [43, 10], [44, 10], [45, 10]])
    // A wall out in the dark still ends it there, and it takes another way.
    plus.put(45, 10, '#', 0xaaaaaa, 1, F.MAP)
    const west = roadCells(plus, 40, 10)
    expect(west).toHaveLength(ROAD.max)
    expect(west.every(c => c.y === 10 && c.x < 40)).toBe(true)
  })

  it('draws the road outward, leaves footprints, then lets sand pass, and fades', () => {
    const fx = placeArrival(4, 40, 8)!
    const born = corridor()
    draw(fx, ROAD.delay + 0.02, false, born)
    expect(ch(born, 40, 9)).toBe('║')
    expect(ch(born, 40, 10)).toBe('.')
    const step = corridor()
    draw(fx, ROAD.delay + 0.2, false, step)
    expect(ch(step, 40, 9)).toBe('∴')
    const laid = corridor()
    draw(fx, ROAD.delay + 0.7, false, laid)
    expect(ch(laid, 40, 9)).toBe('║')
    const grains = (t: number) => {
      const term = corridor()
      fx.draw(term, t, false)
      const ys: number[] = []
      for (let y = 9; y <= 19; y++) if (ch(term, 40, y) === '·') ys.push(y)
      const road = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19].filter(y => ch(term, 40, y) === '║' || ch(term, 40, y) === '·' || ch(term, 40, y) === '∴')
      return { ys, road }
    }
    const a = grains(2.4)
    const b = grains(2.6)
    expect(a.ys.length).toBeGreaterThan(0)
    expect(b.ys.length).toBeGreaterThan(0)
    expect(a.ys.length).toBeLessThan(a.road.length)
    expect(b.ys).not.toEqual(a.ys)
    expect(ch(born, 40, 20)).toBe('!')
    expect(ch(born, 47, 8)).toBe('g')
    expect(ch(born, 40, 8)).toBe('@')
    const fading = corridor()
    draw(fx, 3.3, false, fading)
    expect(ch(fading, 40, 9)).toBe('║')
    const sunk = corridor()
    draw(fx, 3.55, false, sunk)
    expect(ch(sunk, 40, 9)).toBe('.')
    const done = corridor()
    expect(draw(fx, 10, false, done)).toBe(false)
    expect(ch(done, 40, 9)).toBe('.')
  })

  it('in calm, the whole road lies still, with no footprints and no sand', () => {
    const fx = placeArrival(4, 40, 8)!
    const a = corridor()
    const b = corridor()
    expect(draw(fx, 0, true, a)).toBe(true)
    expect(draw(fx, 1, true, b)).toBe(true)
    for (let y = 9; y <= 19; y++) {
      expect(ch(a, 40, y)).toBe('║')
      expect(ch(a, 39, y)).toBe('#')
    }
    expect(ch(a, 40, 20)).toBe('!')
    const wall = (term: Term, x: number) => term.color[at(x, 10) * 3] - term.color[at(x, 10) * 3 + 2]
    expect(wall(a, 39)).toBeGreaterThan(0.05)
    expect(wall(a, 50)).toBeLessThan(0.02)
    for (let i = 0; i < a.glyph.length; i++) expect(a.glyph[i]).toBe(b.glyph[i])
  })

  it('a key ends the road at once, and an empty floor still runs its course', () => {
    const fx = placeArrival(4, 40, 8)!
    const live = corridor()
    draw(fx, ROAD.delay + 0.2, false, live)
    const before = [...live.glyph]
    fx.snap()
    expect(draw(fx, ROAD.delay + 0.2, false, live)).toBe(false)
    expect([...live.glyph]).toEqual(before)
    const empty = new Term()
    empty.clear()
    const none = placeArrival(4, 40, 8)!
    // Nothing seen yet: the road still runs out into the dark.
    expect(roadCells(empty, 40, 8)).toHaveLength(ROAD.max)
    expect(none.draw(empty, 0.2, false)).toBe(true)
    expect(none.draw(empty, 10, false)).toBe(false)
  })
})
