import '../../src/game/packs/apply'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src/game/game'
import { MEDS_TEXT } from '../../src/game/packs/wolf/rules'

function quiet(): Game {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.classChoice = 'asipu'
  g.newGame('You', 'wolf-rest', { inherit: false })
  g.lv.monsters.length = 0
  g.p.mood = { mood: 3, phase: 0, period: 100000, drive: 0 }
  return g
}

describe('Selfawarewolf recovery', () => {
  it('can rest and heal without medication, without starvation or healing costs', () => {
    const g = quiet()
    g.p.food = 0
    g.p.hp--
    g.key('R')
    expect(g.auto?.kind).toBe('rest')
    for (let i = 0; i < 100 && g.auto; i++) g.autoStep()
    expect(g.auto).toBeNull()
    expect(g.mode).toBe('play')
    expect(g.p.hp).toBe(g.p.mhp)
    expect(g.p.food).toBe(0)
    expect(g.msgs.some(m => /hungry|starving/i.test(m.text))).toBe(false)
  })

  it('still warns when medication crosses its due threshold', () => {
    const g = quiet()
    g.p.food = 1001
    g.p.fx.haste = 2
    g.key('.')
    expect(g.p.food).toBe(999)
    expect(g.msgs.some(m => m.text === MEDS_TEXT.due)).toBe(true)
  })

  it('continues the spell recovery clock without charging food for it', () => {
    const g = quiet()
    g.p.sp = 0
    for (let i = 0; i < 8; i++) g.key('.')
    const saved = JSON.parse(JSON.stringify(g.serialize()))
    const resumed = new Game({ deaths: 0, wins: 0, lastName: '' })
    resumed.restore(saved)
    g.key('.')
    resumed.key('.')
    expect([g.p.sp, g.p.food, g.p.turns]).toEqual([1, 2591, 9])
    expect(resumed.p).toEqual(g.p)
  })
})
