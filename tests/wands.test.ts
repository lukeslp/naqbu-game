import { describe, expect, it } from 'vitest'
import { Game, type Meta } from '../src/game/game'

const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })
function start(): Game {
  const g = new Game(meta())
  g.key('Enter')
  for (const c of 'Tester') g.key(c)
  g.key('Enter')
  g.key('Tab') // skip the story -> Eridu
  g.lv.monsters.length = 0
  return g
}

describe('empty wands', () => {
  it('crumble on their last charge, and the best charged wand is readied in their place', () => {
    const g = start()
    const last = { ...g.makeItem('wmissile'), charges: 1 }
    const weak = { ...g.makeItem('wmissile'), charges: 3 }
    const strong = { ...g.makeItem('wfrost'), charges: 4 }
    g.p.ranged = last
    g.p.inv.push(weak, strong)
    g.zap(last, 1, 0)
    expect(g.p.ranged).toBe(strong)
    expect(g.p.inv).toContain(weak)
    expect(g.p.inv).not.toContain(strong)
    expect([...g.p.inv, g.p.ranged].some(i => i?.kind === 'wand' && i.charges <= 0)).toBe(false)
    expect(g.msgs.slice(-2).map(m => m.text).join(' ')).toMatch(/crumbles to dust.*You ready a Wand of Frost Bolts/)
  })

  it('leave a launcher with ammunition ready when no charged wand is left, and nothing when nothing can fire', () => {
    const g = start()
    const last = { ...g.makeItem('wmissile'), charges: 1 }
    g.p.ranged = last
    g.p.inv = g.p.inv.filter(i => i.kind !== 'wand' && i.kind !== 'launcher' && i.kind !== 'ammo')
    const sling = g.makeItem('sling')
    g.p.inv.push(sling)
    g.zap(last, 1, 0)
    expect(g.p.ranged).toBeNull()
    const again = { ...g.makeItem('wmissile'), charges: 1 }
    g.p.ranged = again
    g.p.inv.push(g.makeItem('ironshot', 10))
    g.zap(again, 1, 0)
    expect(g.p.ranged).toBe(sling)
  })

  it('crumble out of the pack too, and an old save loses its empty ones', () => {
    const g = start()
    const spare = { ...g.makeItem('wstink'), charges: 1 }
    g.p.inv.push(spare)
    g.zap(spare, 0, 1)
    expect(g.p.inv).not.toContain(spare)
    const save = JSON.parse(JSON.stringify(g.serialize()))
    save.p.inv.push({ ...g.makeItem('wfrost'), charges: 0 })
    save.p.ranged = { ...g.makeItem('wlightning'), charges: 0 }
    const h = new Game(meta())
    h.restore(save)
    expect([...h.p.inv, h.p.ranged].some(i => i?.kind === 'wand' && i.charges <= 0)).toBe(false)
  })

  it('spend no turn when one is used from the pack, as when it is fired', () => {
    const g = start()
    const dry = { ...g.makeItem('wmissile'), charges: 0 }
    g.p.inv.push(dry)
    const { turns, food } = g.p
    g.key('x')
    g.key(g.invLetter(dry))
    expect(g.msgs.at(-1)?.text).toMatch(/no charges/)
    expect([g.p.turns, g.p.food]).toEqual([turns, food])
    g.p.ranged = dry
    g.key('f')
    expect(g.msgs.at(-1)?.text).toMatch(/no charges/)
    expect([g.p.turns, g.p.food]).toEqual([turns, food])
  })
})
