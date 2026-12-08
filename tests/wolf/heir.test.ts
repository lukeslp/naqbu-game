import '../../src/game/packs/apply'
import { describe, expect, it } from 'vitest'
import { Game, type Meta } from '../../src/game/game'

describe('Selfawarewolf', () => {
  it('has no heirs: a death leaves no house, and the stone goes to the title', () => {
    const m: Meta = { deaths: 0, wins: 0, lastName: '' }
    const g = new Game(m)
    g.newGame('You')
    g.hurt(1e9, 'a test')
    expect(g.mode).toBe('dead')
    expect(m.estate?.house).toBeUndefined()
    expect(g.heirWaiting).toBe(false)
    g.deathAt = 0
    g.key('x')
    expect(g.mode).toBe('title')
  })
})
