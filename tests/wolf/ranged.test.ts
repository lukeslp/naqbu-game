import '../../src/game/packs/apply'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type ClassId } from '../../src/game/data/classes'
import { MONSTER_BY_ID } from '../../src/game/data/monsters'
import { Game } from '../../src/game/game'
import { emptyLevel } from '../../src/game/mapgen'
import { T } from '../../src/game/types'

afterEach(() => vi.restoreAllMocks())

describe('Selfawarewolf ranged training stays unchanged', () => {
  it.each<ClassId>(['warrior', 'asipu'])('%s keeps the original wand and launcher damage', cls => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.classChoice = cls
    g.newGame('Tester', 'wolf-ranged', { inherit: false })
    g.lv = emptyLevel(1, 20, 20)
    g.lv.tiles.fill(T.FLOOR)
    g.p.x = g.p.y = 5
    const m = g.spawn(MONSTER_BY_ID.get('jelly')!, 7, 5, true)
    m.hp = m.mhp = 1000
    const wand = { ...g.makeItem('wmissile'), charges: 3 }
    g.p.inv.push(wand)
    vi.spyOn(g.rng, 'roll').mockReturnValueOnce(10).mockReturnValueOnce(4)
    vi.spyOn(g.rng, 'chance').mockReturnValue(true)
    g.zap(wand, 1, 0)
    expect(m.hp).toBe(990)
    expect(wand.charges).toBe(2)
    g.shoot(g.p.ranged!, 1, 0)
    expect(m.hp).toBe(982)
    expect(g.rangedPerk()).toBe('')
  })
})
