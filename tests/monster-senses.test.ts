import { describe, expect, it } from 'vitest'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { Game, HEARING } from '../src/game/game'
import { emptyLevel, idx } from '../src/game/mapgen'
import { T } from '../src/game/types'

/** A hero at the west end of a long, dark corridor, with nothing else on the level. */
function corridor(): Game {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Listener', 'monster-senses', { inherit: false })
  g.mode = 'play'
  g.lv = emptyLevel(1, 80, 9)
  for (let x = 1; x < 79; x++) g.lv.tiles[idx(g.lv, x, 4)] = T.FLOOR
  g.p.x = 2
  g.p.y = 4
  g.updateFov()
  return g
}
const turns = (g: Game, n: number) => {
  for (let i = 0; i < n; i++) (g as unknown as { passTurn(): void }).passTurn()
}

describe('what an awake monster can sense', () => {
  it('waits out of sight and out of hearing, and comes once it can hear you', () => {
    const g = corridor()
    const far = g.spawn(MONSTER_BY_ID.get('jackal')!, 2 + HEARING + 15, 4, true)
    const near = g.spawn(MONSTER_BY_ID.get('jackal')!, 2 + HEARING - 5, 4, true)
    expect(g.canSee(far.x, far.y) || g.canSee(near.x, near.y)).toBe(false)
    turns(g, 6)
    expect(far.x).toBe(2 + HEARING + 15)
    expect(near.x).toBeLessThan(2 + HEARING - 5)
  })

  it('keeps coming from afar once hurt, and a friend with a gift always comes', () => {
    const g = corridor()
    const hurt = g.spawn(MONSTER_BY_ID.get('jackal')!, 2 + HEARING + 15, 4, true)
    hurt.hp = hurt.mhp - 1
    turns(g, 6)
    expect(hurt.x).toBeLessThan(2 + HEARING + 15)
    const h = corridor()
    const friend = h.spawn(MONSTER_BY_ID.get('grateful')!, 2 + HEARING + 15, 4, true)
    turns(h, 6)
    expect(friend.x).toBeLessThan(2 + HEARING + 15)
  })
})

describe("looking past the map window's edge", () => {
  it('moves the window only as far as needed, within the level, and back to the hero on a step', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.newGame('Looker', 'show-around', { inherit: false })
    g.mode = 'play'
    g.lv = emptyLevel(1, 88, 34)
    g.lv.tiles.fill(T.FLOOR)
    g.p.x = 10
    g.p.y = 10
    g.scrollView(true)
    expect([g.viewX, g.viewY]).toEqual([0, 0])
    // Already in the window: nothing moves.
    g.showAround(30, 12, 10, 4)
    expect([g.viewX, g.viewY]).toEqual([0, 0])
    // Past the right edge: just far enough to hold ten columns beyond the spot.
    g.showAround(70, 25, 10, 4)
    expect(g.viewX).toBe(70 + 10 - 66 + 1)
    expect(g.viewY).toBe(25 + 4 - 26 + 1)
    // Never past the level.
    g.showAround(87, 33, 10, 4)
    expect([g.viewX, g.viewY]).toEqual([88 - 66, 34 - 26])
    // Stepping brings the window back around the hero.
    g.scrollView()
    expect(g.cellX(g.p.x)).toBeGreaterThanOrEqual(14)
    expect(g.viewX).toBe(0)
  })
})
