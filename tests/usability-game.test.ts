import { afterEach, describe, expect, it, vi } from 'vitest'
import { Term } from '../src/core/term'
import { Game } from '../src/game/game'
import { describeSpot, lookTargets } from '../src/game/look'
import { emptyLevel, idx, MAP_H, MAP_W, MAP_X, MAP_Y } from '../src/game/mapgen'
import { isSaveData } from '../src/game/persist'
import { T } from '../src/game/types'
import { drawGame } from '../src/game/view'

function room(depth = 1, wide = false): Game {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Tester', 'usability-game-tests', { inherit: false })
  g.lv = emptyLevel(depth, wide ? 88 : 20, wide ? 34 : 20)
  g.lv.tiles.fill(T.FLOOR)
  g.lv.lit.fill(1)
  g.lv.seen.fill(1)
  g.lv.room.fill(0)
  g.lv.rooms = [{ x1: 0, y1: 0, x2: g.lv.w - 1, y2: g.lv.h - 1, lit: true }]
  g.p.x = wide ? 40 : 5
  g.p.y = wide ? 15 : 5
  g.updateFov()
  g.events.length = 0
  return g
}

const state = (g: Game) => JSON.stringify({ p: g.p, lv: g.lv, rng: g.rng.state, runId: g.runId })

afterEach(() => vi.restoreAllMocks())

describe('Look in the live game', () => {
  it('moves the inspection cursor, stops travel, and restores the original view without changing the run', () => {
    const g = room(1, true)
    g.viewX = 6
    g.viewY = 3
    g.auto = { kind: 'run', dx: 1, dy: 0, tx: 0, ty: 0, steps: 0 }
    const before = state(g)
    g.key(';')
    expect(g.mode).toBe('look')
    expect(g.auto).toBeNull()
    expect([g.lookX, g.lookY]).toEqual([40, 15])
    g.key('ArrowRight')
    g.key('j')
    expect([g.lookX, g.lookY]).toEqual([41, 16])
    for (let i = 0; i < 40; i++) g.key('l')
    expect(g.viewX).toBeGreaterThan(6)
    g.autoStep()
    g.key('Escape')
    expect(g.mode).toBe('play')
    expect([g.viewX, g.viewY]).toEqual([6, 3])
    expect(state(g)).toBe(before)
  })

  it('keeps the cursor within the level even when it is smaller than the screen', () => {
    const g = room()
    g.openLook()
    for (let i = 0; i < 30; i++) { g.key('h'); g.key('k') }
    expect([g.lookX, g.lookY, g.viewX, g.viewY]).toEqual([0, 0, 0, 0])
    for (let i = 0; i < 30; i++) { g.key('l'); g.key('j') }
    expect([g.lookX, g.lookY, g.viewX, g.viewY]).toEqual([19, 19, 0, 0])
  })

  it('cycles visible targets in both directions, including backwards from the initial cursor', () => {
    const g = room()
    g.lv.tiles[idx(g.lv, 4, 4)] = T.DOWN
    g.lv.tiles[idx(g.lv, 6, 4)] = T.UP
    g.updateFov()
    const targets = lookTargets(g)
    expect(targets).toHaveLength(2)
    g.openLook()
    g.key('look:previous')
    expect({ x: g.lookX, y: g.lookY }).toEqual(targets.at(-1))
    g.key('Tab')
    expect({ x: g.lookX, y: g.lookY }).toEqual(targets[0])
    g.key('Tab')
    expect({ x: g.lookX, y: g.lookY }).toEqual(targets[1])
    g.key('Tab')
    expect({ x: g.lookX, y: g.lookY }).toEqual(targets[0])
  })

  it('handles one target or none without treating navigation as a game action', () => {
    const g = room()
    const before = state(g)
    g.openLook()
    g.key('Tab')
    g.key('look:previous')
    expect([g.lookX, g.lookY]).toEqual([5, 5])
    expect(state(g)).toBe(before)
    g.lv.tiles[idx(g.lv, 6, 5)] = T.DOWN
    g.key('look:previous')
    expect([g.lookX, g.lookY]).toEqual([6, 5])
  })

  it('map taps inspect rather than walk, and taps on the surrounding UI do nothing', () => {
    const g = room()
    const before = state(g)
    g.openLook()
    g.click(MAP_X + 7, MAP_Y + 6)
    expect([g.lookX, g.lookY]).toEqual([7, 6])
    for (const [col, row] of [[MAP_X - 1, MAP_Y], [MAP_X, MAP_Y - 1], [MAP_X + MAP_W, MAP_Y], [MAP_X, MAP_Y + MAP_H]]) g.click(col, row)
    expect([g.lookX, g.lookY]).toEqual([7, 6])
    expect(g.auto).toBeNull()
    expect(state(g)).toBe(before)
  })

  it('opens and closes the full description while leaving the hero on the same square', () => {
    const g = room()
    const before = state(g)
    g.key(';')
    g.key('ArrowRight')
    g.key('Enter')
    expect(g.mode).toBe('lookinfo')
    g.key('Escape')
    expect(g.mode).toBe('look')
    expect([g.lookX, g.lookY]).toEqual([6, 5])
    g.key('Escape')
    expect(g.mode).toBe('play')
    expect(state(g)).toBe(before)
  })
})

describe('reopening a shop from its doorway', () => {
  it.each(['.', 's', '5', 'Clear'])('%s returns to the shop without spending time or moving', key => {
    const g = room(0)
    g.lv.tiles[idx(g.lv, g.p.x, g.p.y)] = T.SHOP + 1
    const before = state(g)
    expect(g.hereAction()).toBe('shop')
    g.key(key)
    expect(g.mode).toBe('store')
    expect(g.storeN).toBe(1)
    expect(state(g)).toBe(before)
    g.key('Escape')
    g.key(key)
    expect(g.mode).toBe('store')
    expect(state(g)).toBe(before)
  })

  it('tapping the hero on a shop door reopens it; ordinary waiting still takes a turn', () => {
    const g = room(0)
    g.lv.tiles[idx(g.lv, g.p.x, g.p.y)] = T.SHOP + 7
    const before = state(g)
    g.click(g.cellX(g.p.x), g.cellY(g.p.y))
    expect(g.mode).toBe('store')
    expect(g.storeN).toBe(7)
    expect(state(g)).toBe(before)
    g.key('Escape')
    g.lv.tiles[idx(g.lv, g.p.x, g.p.y)] = T.FLOOR
    const turns = g.p.turns
    g.key('.')
    expect(g.mode).toBe('play')
    expect(g.p.turns).toBe(turns + 1)
  })
})

describe('noticing secret doors during play', () => {
  it('can notice a nearby door while moving, with a sharply lower chance two squares away', () => {
    const g = room()
    g.lv.tiles[idx(g.lv, 6, 6)] = T.SECRET
    g.lv.tiles[idx(g.lv, 8, 3)] = T.SECRET
    vi.spyOn(g.rng, 'next').mockReturnValue(0.05)
    const turns = g.p.turns
    g.key('ArrowRight')
    expect([g.p.x, g.p.y]).toEqual([6, 5])
    expect(g.p.turns).toBe(turns + 1)
    expect(g.lv.tiles[idx(g.lv, 6, 6)]).toBe(T.DOOR)
    expect(g.lv.tiles[idx(g.lv, 8, 3)]).toBe(T.SECRET)
    expect(g.msgs.some(m => m.text === 'You notice a secret door.')).toBe(true)
  })

  it('can notice at four squares, never at five even with a favorable roll', () => {
    const g = room()
    g.lv.tiles[idx(g.lv, 10, 5)] = T.SECRET
    g.lv.tiles[idx(g.lv, 11, 1)] = T.SECRET
    vi.spyOn(g.rng, 'next').mockReturnValue(0.001)
    g.key('ArrowRight')
    expect(g.lv.tiles[idx(g.lv, 10, 5)]).toBe(T.DOOR)
    expect(g.lv.tiles[idx(g.lv, 11, 1)]).toBe(T.SECRET)
  })

  it('Šamaš improves passive discovery without requiring a prayer', () => {
    const ordinary = room()
    const blessed = room()
    blessed.p.god = 'samas'
    for (const g of [ordinary, blessed]) {
      g.lv.tiles[idx(g.lv, 6, 6)] = T.SECRET
      vi.spyOn(g.rng, 'next').mockReturnValue(0.25)
      g.key('ArrowRight')
    }
    expect(ordinary.lv.tiles[idx(ordinary.lv, 6, 6)]).toBe(T.SECRET)
    expect(blessed.lv.tiles[idx(blessed.lv, 6, 6)]).toBe(T.DOOR)
  })

  it('finding a door interrupts automatic running after the discovery step', () => {
    const g = room()
    g.lv.tiles[idx(g.lv, 6, 6)] = T.SECRET
    vi.spyOn(g.rng, 'next').mockReturnValue(0.05)
    g.key('L')
    expect(g.auto).not.toBeNull()
    g.autoStep()
    expect([g.p.x, g.p.y]).toEqual([6, 5])
    expect(g.lv.tiles[idx(g.lv, 6, 6)]).toBe(T.DOOR)
    expect(g.auto).toBeNull()
    const turns = g.p.turns
    g.autoStep()
    expect(g.p.turns).toBe(turns)
  })

  it('menus, Look, descriptions and repeated drawing never perform passive search or consume RNG', () => {
    const g = room()
    g.lv.tiles[idx(g.lv, 6, 5)] = T.SECRET
    const before = state(g)
    const next = vi.spyOn(g.rng, 'next')
    const term = new Term()
    g.key('i')
    for (let i = 0; i < 10; i++) drawGame(term, g, i * 16, true)
    g.key('Escape')
    g.key(';')
    g.key('ArrowRight')
    for (let i = 0; i < 10; i++) {
      drawGame(term, g, i * 16, true)
      describeSpot(g, g.lookX, g.lookY)
      lookTargets(g)
    }
    g.key('Escape')
    g.openLesson('backup', true)
    g.key('ArrowRight')
    g.key('Escape')
    g.key('Escape')
    expect(next).not.toHaveBeenCalled()
    expect(state(g)).toBe(before)
    expect(g.lv.tiles[idx(g.lv, 6, 5)]).toBe(T.SECRET)
  })

  it('continues the same seeded discoveries after saving, regardless of display preferences', () => {
    const original = room()
    for (const [x, y] of [[6, 6], [8, 3], [7, 8], [3, 5]]) original.lv.tiles[idx(original.lv, x, y)] = T.SECRET
    original.updateFov()
    for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']) original.key(key)
    const saved = structuredClone(original.serialize())
    expect(isSaveData(saved)).toBe(true)
    const resumed = new Game(structuredClone(original.meta))
    resumed.prefs.calm = true
    resumed.prefs.cleanDisplay = true
    resumed.reducedMotion = true
    resumed.restore(saved)
    for (let i = 0; i < 20; i++) {
      const key = ['ArrowRight', 'ArrowLeft', '.'][i % 3]
      original.key(key)
      resumed.key(key)
      expect(resumed.rng.state).toBe(original.rng.state)
      expect(resumed.lv.tiles).toEqual(original.lv.tiles)
      expect(resumed.p).toEqual(original.p)
    }
  })
})
