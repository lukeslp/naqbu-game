import { describe, expect, it } from 'vitest'
import { Game, LOOT, type Meta } from '../src/game/game'

/**
 * A simulated descent (fixed seeds): a fresh warrior goes down two levels at each depth, puts on
 * every weapon or armor found that beats what is worn, and we count those upgrades and the named
 * (legendary) pieces lying about. Before the loot curve (2026-10-04) it was 0.59 upgrades and 0.16
 * named finds a level; LOOT in game.ts is tuned for about twice both.
 */
function descend(runs: number) {
  const byDepth = new Map<number, { up: number; levels: number; named: number }>()
  for (let r = 0; r < runs; r++) {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' } as Meta)
    g.nextSeed = `curve-${r}`
    g.key('Enter')
    for (const c of 'Curve') g.key(c)
    g.key('Enter')
    g.key('Tab') // skip the story -> Eridu
    for (let d = 1; d <= 10; d++) {
      for (let k = 0; k < 2; k++) {
        g.changeLevel(d, 'down')
        const row = byDepth.get(d) ?? { up: 0, levels: 0, named: 0 }
        row.levels++
        for (const it of g.lv.items) {
          if (it.kind !== 'weapon' && it.kind !== 'armor') continue
          if (g.rarity(it) >= 4) row.named++
          const slot = it.kind
          const worn = g.p[slot]
          if (!worn || g.gearScore(it) > g.gearScore(worn)) {
            row.up++
            g.p[slot] = it
          }
        }
        byDepth.set(d, row)
      }
    }
  }
  const sum = [...byDepth.values()].reduce((a, r) => ({ up: a.up + r.up, levels: a.levels + r.levels, named: a.named + r.named }), { up: 0, levels: 0, named: 0 })
  const deep = [9, 10].map(d => byDepth.get(d)!).reduce((a, r) => ({ up: a.up + r.up, levels: a.levels + r.levels }), { up: 0, levels: 0 })
  return { up: sum.up / sum.levels, named: sum.named / sum.levels, deepUp: deep.up / deep.levels }
}

describe('the loot curve', () => {
  it('gives weapon or armor upgrades about twice as often as before, deep down too, and named pieces about twice as often', () => {
    const r = descend(60)
    expect(r.up).toBeGreaterThan(0.9)
    expect(r.deepUp).toBeGreaterThan(0.4)
    expect(r.named).toBeGreaterThan(0.2)
    expect(r.named).toBeLessThan(0.5)
    expect(LOOT.namedMin).toBe(8)
  })
})
