import { describe, expect, it } from 'vitest'
import { Game, NOISE, WANDER } from '../src/game/game'
import { MONSTER_BY_ID, MONSTERS } from '../src/game/data/monsters'
import { T } from '../src/game/types'

const meta = () => ({ deaths: 0, wins: 0, lastName: '' })
function at(depth: number, seed: string): Game {
  const g = new Game(meta())
  g.newGame('Hero', seed, { inherit: false })
  g.changeLevel(depth, 'down')
  return g
}
const brute = () => MONSTERS.find(m => !m.flags?.includes('unique') && !m.flags?.includes('boss') && !m.visitor && m.blows.length && m.depth >= 2)!

describe('pressure for players who know the game', () => {
  it('A: the stairs cost the round with an awake enemy beside you, and are free without one', () => {
    const g = at(3, 'stairs-a')
    const [sx, sy] = g.lv.down[0]
    g.p.x = sx; g.p.y = sy
    g.lv.monsters.length = 0
    let turns = g.p.turns
    g.descend()
    expect([g.depth, g.p.turns]).toEqual([4, turns])
    const h = at(3, 'stairs-b')
    const [dx, dy] = h.lv.down[0]
    h.p.x = dx; h.p.y = dy
    h.lv.monsters.length = 0
    const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([ox, oy]) => [dx + ox, dy + oy]).find(([x, y]) => h.lv.tiles[y * h.lv.w + x] === T.FLOOR)!
    const m = h.spawn(brute(), side[0], side[1], true)
    m.hp = m.mhp = 999
    turns = h.p.turns
    h.descend()
    expect(h.p.turns).toBe(turns + 1)
    expect(h.msgs.some(x => /enemy at your back/.test(x.text))).toBe(true)
  })

  it('B: monsters wander in from 150 ft, out of sight, and never at 50 or 100 ft', () => {
    for (const depth of [1, 2]) {
      const g = at(depth, `calm-${depth}`)
      const n = g.lv.monsters.length
      for (let i = 0; i < 1500 && g.mode === 'play'; i++) { g.p.hp = g.p.mhp = 1e6; g.act(() => true) }
      expect(g.lv.monsters.length, `depth ${depth}`).toBeLessThanOrEqual(n)
    }
    const g = at(5, 'wander-5')
    const start = new Set(g.lv.monsters.map(m => m.uid))
    let arrived = 0, seen = 0
    for (let i = 0; i < 3000 && g.mode === 'play'; i++) {
      const before = new Set(g.lv.monsters.map(m => m.uid))
      g.p.hp = g.p.mhp = 1e6
      g.act(() => true)
      for (const m of g.lv.monsters) if (!before.has(m.uid) && !start.has(m.uid) && !m.def.visitor) {
        arrived++
        if (g.visible[m.y * g.lv.w + m.x]) seen++
      }
    }
    expect(arrived).toBeGreaterThan(2)
    expect(seen).toBe(0)
    expect(WANDER.from).toBe(3)
  })

  it('C: a hit can wake sleepers near the one struck, more often deeper down', () => {
    const wakes = (depth: number) => {
      const g = at(depth, `noise-${depth}`)
      g.lv.monsters.length = 0
      const def = brute()
      const target = g.spawn(def, g.p.x + 3, g.p.y, false)
      target.hp = target.mhp = 9999
      let woke = 0, tries = 0
      for (let i = 0; i < 40; i++) {
        const s = g.spawn(def, target.x, target.y, false)
        s.x = target.x + (i % 5) - 2; s.y = target.y + 1
        tries++
        g.damageMonster(target, 1)
        if (s.awake) woke++
        g.lv.monsters.splice(g.lv.monsters.indexOf(s), 1)
      }
      return woke / tries
    }
    const shallow = wakes(1), deep = wakes(9)
    expect(deep).toBeGreaterThan(shallow)
    expect(Math.min(NOISE.max, NOISE.base + NOISE.perDepth * 9)).toBeCloseTo(0.32)
    // Only the fight's neighbours hear it: three squares.
    expect(NOISE.radius).toBe(3)
  })

  it('D: the edimmu and the etemmu can hurt you from a distance', () => {
    expect(MONSTER_BY_ID.get('edimmu')!.spells?.list).toContain('missile')
    expect(MONSTER_BY_ID.get('etemmu')!.spells?.list).toContain('missile')
  })
})
