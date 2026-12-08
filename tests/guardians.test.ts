import { describe, expect, it } from 'vitest'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { Game } from '../src/game/game'
import { emptyLevel } from '../src/game/mapgen'
import { isSaveData } from '../src/game/persist'
import { T } from '../src/game/types'

function room(): Game {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Guard', 'guardians', { inherit: false })
  g.lv = emptyLevel(2, 20, 20)
  g.lv.tiles.fill(T.FLOOR)
  g.lv.lit.fill(1)
  g.lv.seen.fill(1)
  g.lv.rooms = [{ x1: 1, y1: 1, x2: 18, y2: 18, lit: true }]
  g.lv.monsters.length = 0
  g.p.x = g.p.y = 5
  g.p.hp = g.p.mhp = 500
  g.updateFov()
  return g
}

const lion = (g: Game, x: number, y: number) => {
  const m = g.spawn(MONSTER_BY_ID.get('urmahlullu')!, x, y, true)
  m.energy = 0
  g.updateFov()
  return m
}

describe('the guardians of 100 ft spring', () => {
  it('never crouch and spring in one of your turns, stop a rest at the tell, and keep a sane target in saves', () => {
    const g = room()
    const m = lion(g, 9, 5)
    g.rng.chance = () => true
    g.auto = { kind: 'rest', dx: 0, dy: 0, tx: 0, ty: 0, steps: 0 }
    m.energy = 5
    g.key('.')
    expect(m.lunge).toEqual([5, 5])
    expect(m.x).toBe(9)
    expect(g.auto).toBeNull()
    const save = JSON.parse(JSON.stringify(g.serialize()))
    expect(isSaveData(save)).toBe(true)
    save.lv.monsters.find((x: { def: string }) => x.def === 'urmahlullu').lunge = [1e9, 5]
    expect(isSaveData(save)).toBe(false)
  })


  it('walk at your pace now, and tell the field guide about the spring', () => {
    for (const id of ['urmahlullu', 'kusarikku']) {
      const def = MONSTER_BY_ID.get(id)!
      expect(def.speed).toBe(1)
      expect(def.lunge?.tell).toBeTruthy()
      expect(def.traits).toMatch(/step out of it/)
    }
  })

  it('a spring you wait for lands twice as hard; one you step out of leaves him stumbling', () => {
    const g = room()
    const m = lion(g, 9, 5)
    m.lunge = [g.p.x, g.p.y]
    const hp = g.p.hp
    g.key('.')
    expect(m.lunge).toBeUndefined()
    expect(m.x).toBe(6)
    expect(g.msgs.some(x => x.text.includes('springs'))).toBe(true)
    expect(g.p.hp).toBeLessThanOrEqual(hp)

    const h = room()
    const n = lion(h, 9, 5)
    n.lunge = [h.p.x, h.p.y]
    const before = h.p.hp
    h.key('j')
    expect(n.x).toBe(5)
    expect(n.y).toBe(5)
    expect(n.held).toBe(1)
    expect(h.p.hp).toBe(before)
    expect(h.msgs.some(x => x.text.includes('stumbles'))).toBe(true)
  })

  it('gives the tell only down a clear line, and the crouch survives a save', () => {
    const g = room()
    const m = lion(g, 9, 5)
    g.rng.chance = () => true
    g.key('.')
    expect(m.lunge).toEqual([5, 5])
    expect(g.msgs.some(x => x.text.includes('crouches'))).toBe(true)
    expect(isSaveData(JSON.parse(JSON.stringify(g.serialize())))).toBe(true)

    const h = room()
    const n = lion(h, 9, 5)
    h.lv.tiles[5 * h.lv.w + 7] = T.WALL
    h.updateFov()
    h.rng.chance = () => true
    h.key('.')
    expect(n.lunge).toBeUndefined()
  })
})
