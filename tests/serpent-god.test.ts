import { describe, expect, it } from 'vitest'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { Game, type Meta } from '../src/game/game'

const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })

function start(): Game {
  const g = new Game(meta())
  g.key('Enter')
  for (const c of 'Tester') g.key(c)
  g.key('Enter')
  g.key('Tab') // skip the story -> Eridu
  g.events.length = 0
  return g
}

describe('god mode (concealed setting)', () => {
  it('blows land but never kill, and the run is marked so it is never posted', () => {
    const g = start()
    g.prefs.god = true
    g.hurt(9999, 'a test')
    expect(g.p.hp).toBe(1)
    expect(g.mode).not.toBe('dead')
    expect(g.p.godMode).toBe(true)
  })

  it('G on Settings, or five quick taps on its title, flips it; it is never listed', () => {
    const g = start()
    g.mode = 'settings'
    expect(g.settingsLines().some(l => /god mode/i.test(l.label))).toBe(false)
    g.key('G')
    expect(g.prefs.god).toBe(true)
    for (let i = 0; i < 4; i++) g.click(40, 2)
    expect(g.prefs.god).toBe(true)
    g.click(40, 2)
    expect(g.prefs.god).toBe(false)
    expect(g.mode).toBe('settings')
  })
})

describe('the Serpent', () => {
  it('is a late unique that sheds its skin once and is whole again', () => {
    const def = MONSTER_BY_ID.get('serpent')!
    expect(def.depth).toBeGreaterThanOrEqual(8)
    expect(def.flags).toContain('unique')
    const g = start()
    g.lv.monsters.length = 0
    const s = g.spawn(def, g.p.x + 3, g.p.y, true)
    g.damageMonster(s, s.mhp - 5)
    expect(s.hp).toBe(s.mhp)
    expect(s.shed).toBe(true)
    g.damageMonster(s, s.mhp - 5)
    expect(s.hp).toBe(5)
    expect(g.monName(s, true)).toBe('The Serpent')
    expect(g.monName(s)).toBe('the Serpent')
  })
})
