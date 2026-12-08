import { describe, expect, it } from 'vitest'
import { Game } from '../src/game/game'
import { MONSTER_BY_ID } from '../src/game/data/monsters'

const meta = () => ({ deaths: 0, wins: 0, lastName: '' })

describe('faults the bow-warrior playthroughs found', () => {
  it('Enki never shares a square with another monster in the Abzu', () => {
    for (let i = 0; i < 300; i++) {
      const g = new Game(meta())
      g.newGame('Hero', `enki-${i}`, { inherit: false })
      g.changeLevel(10, 'down')
      const enki = g.lv.monsters.find(m => m.def.id === 'enki')
      expect(enki, `seed enki-${i}`).toBeDefined()
      const sharing = g.lv.monsters.filter(m => m !== enki && m.hp > 0 && m.x === enki!.x && m.y === enki!.y)
      expect(sharing.length, `seed enki-${i}`).toBe(0)
      expect(g.monsterAt(enki!.x, enki!.y)).toBe(enki)
    }
  })

  it('a breath that kills burns nothing after the hero dies', () => {
    for (let i = 0; i < 200; i++) {
      const g = new Game(meta())
      g.newGame('Hero', `breath-${i}`, { inherit: false })
      g.changeLevel(9, 'down')
      g.p.inv.push({ id: 'phase', kind: 'scroll', qty: 6, hit: 0, dmg: 0, ac: 0, charges: 0 } as never)
      const before = g.p.inv.filter(it => it.kind === 'scroll').reduce((n, it) => n + it.qty, 0)
      g.p.hp = 1
      g.p.ward = false
      const m = g.spawn([...MONSTER_BY_ID.values()].find(d => d.spells?.list.includes('breathFire'))!, g.p.x + 2, g.p.y, true)
      ;(g as unknown as { cast(m: unknown, s: string): void }).cast(m, 'breathFire')
      expect(g.mode).toBe('dead')
      const after = g.p.inv.filter(it => it.kind === 'scroll').reduce((n, it) => n + it.qty, 0)
      expect(after, `seed breath-${i}`).toBe(before)
      const texts = g.msgs.map(m => m.text)
      expect(texts.slice(texts.lastIndexOf('You die.') + 1).some(t => /burns up/.test(t))).toBe(false)
    }
  })

  it("Ereškigal's ward leaves a poisoned hero standing through the turn", () => {
    const g = new Game(meta())
    g.newGame('Hero', 'ward-poison', { inherit: false })
    g.changeLevel(3, 'down')
    g.p.ward = true
    g.p.fx.poison = 5
    g.p.hp = 2
    g.hurt(10, 'a test')
    expect([g.mode, g.p.hp, g.p.fx.poison]).toEqual(['play', 1, 0])
    g.act(() => true)
    expect(g.mode).toBe('play')
    expect(g.p.hp).toBeGreaterThanOrEqual(1)
  })
})
