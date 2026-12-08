import '../../src/game/packs/apply'
import { expect, it } from 'vitest'
import { MONSTER_BY_ID } from '../../src/game/data/monsters'
import { Game } from '../../src/game/game'

it('keeps Selfawarewolf’s town dog encounter unchanged', () => {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Neighbor', 'wolf-dog')
  const dog = g.spawn(MONSTER_BY_ID.get('dog')!, g.p.x + 1, g.p.y, true)
  g.damageMonster(dog, 9999)
  expect(dog.tamed).toBeUndefined()
  expect(g.lv.monsters).not.toContain(dog)
  expect(g.p.kills).toBe(1)
})
