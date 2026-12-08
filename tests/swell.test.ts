import { describe, expect, it } from 'vitest'
import { SWELL, leanStep, swellAt, swellPeaks, waterAt } from '../src/render/swell'
import { Game, type Meta } from '../src/game/game'
import { T } from '../src/game/types'
import { idx } from '../src/game/mapgen'

describe("the water's sway", () => {
  it('leans every way, sideways as much as up and down, in no pattern, and never settles', () => {
    const quarters = new Set<string>()
    let sx = 0
    let sy = 0
    let n = 0
    for (let t = 0; t < 600; t += 0.1, n++) {
      const [x, y] = waterAt(t)
      expect(Math.abs(x)).toBeLessThanOrEqual(1)
      expect(Math.abs(y)).toBeLessThanOrEqual(1)
      if (Math.hypot(x, y) > 0.3) quarters.add(`${Math.sign(x)},${Math.sign(y)}`)
      sx += x
      sy += y
    }
    expect(quarters.size).toBe(4)
    // As far one way as the other, over time.
    expect(Math.abs(sx / n)).toBeLessThan(0.05)
    expect(Math.abs(sy / n)).toBeLessThan(0.05)
    // A minute on, it is somewhere else than it was: the sway does not repeat on a short beat.
    const apart = [0, 7, 19, 33].map(t => Math.hypot(waterAt(t)[0] - waterAt(t + 60)[0], waterAt(t)[1] - waterAt(t + 60)[1]))
    expect(Math.max(...apart)).toBeGreaterThan(0.2)
  })
})

describe('a swell', () => {
  it('rocks evenly: as far one way as the other, flat at the start and the end', () => {
    expect(swellAt(0)).toEqual({ e: 0, p: 0 })
    expect(swellAt(1)).toEqual({ e: 0, p: 0 })
    let lo = 0
    let hi = 0
    for (let f = 0; f <= 1; f += 0.001) {
      const { e, p } = swellAt(f)
      lo = Math.min(lo, e * p)
      hi = Math.max(hi, e * p)
    }
    expect(hi).toBeGreaterThan(0.5)
    expect(Math.abs(hi + lo)).toBeLessThan(0.02)
  })

  it('tips the map at its two strong far points, one each way', () => {
    const peaks = swellPeaks()
    expect(peaks).toHaveLength(SWELL.rocks * 2)
    // Even the gentlest swell the game starts (0.45) leans far enough at its two strong far points.
    const strong = peaks.filter(pk => swellAt(pk.f).e * 0.45 >= SWELL.tip)
    expect(strong.map(pk => pk.side).sort()).toEqual([-1, 1])
  })

  it('turns a lean into a step on the map, diagonal when it leans that way', () => {
    expect(leanStep(1, 0)).toEqual([1, 0])
    expect(leanStep(0, 1)).toEqual([0, -1])
    expect(leanStep(0.7, -0.7)).toEqual([1, 1])
    expect(leanStep(0, 0)).toEqual([0, 0])
  })
})

describe('what a swell slides', () => {
  const start = () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' } as Meta)
    g.key('Enter')
    for (const c of 'Swell') g.key(c)
    g.key('Enter')
    g.key('Tab') // skip the story -> Eridu
    g.changeLevel(8, 'down')
    g.mode = 'play'
    g.p.x = 40
    g.p.y = 20
    return g
  }

  it('slides items and gold along to the walls, a square a step, stopped by walls, doors and each other', () => {
    const g = start()
    const lv = g.lv
    for (let x = 9; x <= 17; x++) lv.tiles[idx(lv, x, 5)] = x === 9 || x === 17 ? T.WALL : T.FLOOR
    lv.items.length = 0
    const a = { ...g.makeItem('ration'), x: 12, y: 5 }
    const gold = { id: 'gold', kind: 'gold' as const, qty: 30, hit: 0, dmg: 0, ac: 0, charges: 0, x: 14, y: 5 }
    lv.items.push(a, gold)
    let steps = 0
    while (g.slideItems(1, 0) && steps < 20) steps++
    expect([a.x, gold.x]).toEqual([15, 16])
    while (g.slideItems(-1, 0) && steps < 40) steps++
    expect([gold.x, a.x]).toEqual([11, 10])
  })

  it('slides on a diagonal too, never onto a door or the hero', () => {
    const g = start()
    const lv = g.lv
    for (let k = 0; k < 6; k++) {
      lv.tiles[idx(lv, 20 + k, 8 + k)] = T.FLOOR
      lv.tiles[idx(lv, 21 + k, 8 + k)] = T.WALL
      lv.tiles[idx(lv, 20 + k, 9 + k)] = T.WALL
    }
    lv.tiles[idx(lv, 24, 12)] = T.DOOR
    lv.items.length = 0
    const it = { ...g.makeItem('ration'), x: 20, y: 8 }
    lv.items.push(it)
    while (g.slideItems(1, 1)) {}
    expect([it.x, it.y]).toEqual([23, 11])
  })

  it('blocked on a diagonal, slides along the wall into the corner', () => {
    const g = start()
    const lv = g.lv
    for (let y = 5; y <= 12; y++) for (let x = 20; x <= 28; x++) lv.tiles[idx(lv, x, y)] = x === 20 || x === 28 || y === 5 || y === 12 ? T.WALL : T.FLOOR
    lv.items.length = 0
    const it = { ...g.makeItem('ration'), x: 22, y: 7 }
    lv.items.push(it)
    let steps = 0
    while (g.slideItems(1, 1) && steps < 20) steps++
    expect([it.x, it.y]).toEqual([27, 11])
  })
})
