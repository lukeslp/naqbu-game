import { describe, expect, it } from 'vitest'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { Game } from '../src/game/game'
import { emptyLevel } from '../src/game/mapgen'
import { T } from '../src/game/types'

function room(depth = 1): Game {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Walker', 'pickup-walk', { inherit: false })
  g.lv = emptyLevel(depth, 30, 20)
  g.lv.tiles.fill(T.FLOOR)
  g.lv.lit.fill(1)
  g.lv.seen.fill(1)
  g.lv.rooms = [{ x1: 1, y1: 1, x2: 28, y2: 18, lit: true }]
  g.lv.monsters.length = 0
  g.p.x = g.p.y = 5
  g.updateFov()
  return g
}

const drop = (g: Game, id: string, dx = 1) => {
  const it = g.makeItem(id)
  it.x = g.p.x + dx
  it.y = g.p.y
  g.lv.items.push(it)
  return it
}

describe('walking over potions, scrolls and wands picks them up', () => {
  it('takes an unknown potion and a charged wand, and leaves a potion known to be bad', () => {
    const g = room()
    g.p.inv = []
    const potion = drop(g, 'speed')
    g.key('l')
    expect(g.p.inv).toContain(potion)
    const wand = drop(g, 'wfrost')
    g.key('l')
    expect(g.p.inv).toContain(wand)
    g.known.add('psalt')
    const salt = drop(g, 'psalt')
    g.key('l')
    expect(g.p.inv).not.toContain(salt)
    expect(g.lv.items).toContain(salt)
  })
})

describe('a walk across town', () => {
  it('goes on past townsfolk coming into view, where a dungeon walk stops', () => {
    for (const [depth, stops] of [[0, false], [1, true]] as const) {
      const g = room(depth)
      g.auto = { kind: 'travel', dx: 0, dy: 0, tx: 25, ty: 5, steps: 0 }
      g.autoStep()
      const m = g.spawn(MONSTER_BY_ID.get(depth ? 'jackal' : 'idiot')!, 20, 12, true)
      m.energy = -999
      g.autoStep()
      expect(g.auto === null, `depth ${depth}`).toBe(stops)
    }
  })
})
