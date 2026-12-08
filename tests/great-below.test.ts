import { describe, expect, it } from 'vitest'
import { Game, stairsPrompt } from '../src/game/game'
import { MAX_DEPTH } from '../src/game/data/levels'
import { isSaveData } from '../src/game/persist'
import { BELOW, BRUTAL, GANZIR, belowPlace, buildingMenu } from '../src/game/town'
import { T } from '../src/game/types'

const meta = () => ({ deaths: 0, wins: 0, lastName: '' })

/** A hero who has just slain Enki, on the victory screen. */
function victor(): Game {
  const g = new Game(meta())
  g.tutorialOwner = true
  g.newGame('Gilgamesh')
  g.changeLevel(10, 'down')
  g.p.lvl = 24
  ;(g as unknown as { win(): void }).win()
  g.deathAt = 0
  return g
}

/**
 * Stands the hero on a staircase of an emptied level. Beside an awake enemy the stairs cost the
 * round, and this victor still has a beginner's 24 hit points: one blow from the deep ends them.
 */
function onStairs(g: Game, dir: 'down' | 'up'): void {
  g.lv.monsters.length = 0
  ;[g.p.x, g.p.y] = dir === 'down' ? g.lv.down[0] : g.lv.up!
}

describe('the Ganzir and the Kigal', () => {
  it('a victor goes on: home to Eridu, the run kept, the Ganzir open in the plaza', () => {
    const g = victor()
    expect(g.mode).toBe('won')
    g.key('G')
    expect([g.mode, g.depth, g.p.victor]).toEqual(['play', 0, true])
    expect(g.meta.estate).toBeNull()
    expect(g.lv.tiles.includes(T.SHOP + GANZIR.n)).toBe(true)
    expect(g.events.some(e => e.t === 'continue')).toBe(true)
    // The tip points the Ganzir out; once someone of the house has gone through, it is not offered again.
    expect(g.canTeach).toBe(true)
    expect(g.pendingTip).toBe('ganzir')
    g.goBelow(1)
    g.changeLevel(0, 'recall')
    expect(g.pendingTip).not.toBe('ganzir')
  })

  it('opens onto level 1, goes deeper and back up, and remembers each fifth level for the house', () => {
    const g = victor()
    g.key('G')
    g.storeN = GANZIR.n
    g.mode = 'store'
    expect(buildingMenu(g).lines.map(l => l.text).join(' ')).toContain('Go down into the Kigal, level 1')
    g.key('1')
    expect([g.mode, g.p.below, g.depth, g.placeLabel()]).toEqual(['play', 1, belowPlace(1), 'Kigal 1 · 550 ft'])
    // It eases in: level 1 draws its monsters as 300 ft does, every second level one place deeper.
    expect(g.monsterDepth(g.depth)).toBe(BELOW.start)
    expect(g.lv.monsters.filter(m => !m.def.visitor).every(m => m.def.depth >= BELOW.start - 3)).toBe(true)
    for (let n = 2; n <= 6; n++) {
      onStairs(g, 'down')
      g.descend()
      expect([g.p.below, g.depth]).toEqual([n, belowPlace(n)])
      expect(g.monsterDepth(g.depth)).toBe(Math.min(9, BELOW.start - 1 + Math.ceil(n / 2)))
    }
    expect(g.town.deepestBelow).toBe(6)
    onStairs(g, 'up')
    g.ascend()
    expect(g.p.below).toBe(5)
    // From level 1, the stairs up lead out through the Ganzir.
    g.goBelow(1)
    onStairs(g, 'up')
    g.ascend()
    expect([g.depth, g.p.below]).toEqual([0, undefined])
    g.storeN = GANZIR.n
    g.mode = 'store'
    expect(buildingMenu(g).lines.map(l => l.text).join(' ')).toContain('level 5, the deepest gate passed')
    g.key('2')
    expect(g.p.below).toBe(5)
  })

  it('scales the deep, rewards it, and survives a save', () => {
    const g = victor()
    g.key('G')
    g.goBelow(8)
    g.rng.roll = () => 100
    const m = g.spawn(g.lv.monsters[0]?.def ?? [...g.lv.monsters][0].def, 1, 1, false)
    expect(m.mhp).toBe(Math.round(100 * (1 + BELOW.hp * 8) * (1 + 0.15 * g.telling)))
    const gear = Array.from({ length: 60 }, () => g.pickItem(10)).find(it => it.kind === 'weapon')
    if (gear) expect(gear.dmg).toBeGreaterThanOrEqual(4)
    const save = JSON.parse(JSON.stringify(g.serialize()))
    expect(isSaveData(save)).toBe(true)
    const h = new Game(meta())
    h.restore(save)
    expect([h.p.below, h.p.victor, h.town.deepestBelow]).toEqual([8, true, 8])
  })

  it('the stairs question names the Kigal, even where its look comes round to 50 ft', () => {
    const g = victor()
    g.key('G')
    g.goBelow(10)
    expect([g.depth, g.p.below]).toEqual([belowPlace(10), 10])
    g.stairsDir = 'up'
    expect(stairsPrompt(g).text).toContain('Stairs up to Kigal 9, 950 ft.')
    g.stairsDir = 'down'
    expect(stairsPrompt(g).text).toContain('Stairs down to Kigal 11, 1050 ft.')
    g.goBelow(1)
    g.stairsDir = 'up'
    expect(stairsPrompt(g).text).toContain(`Stairs up to ${g.townName()}.`)
  })

  it('gold, offerings, thefts and missiles count every level below as the deepest', () => {
    const g = victor()
    g.key('G')
    g.goBelow(10)
    expect(g.depth).toBe(1)
    expect(g.scaleDepth).toBe(MAX_DEPTH)
    g.changeLevel(3, 'down')
    expect(g.scaleDepth).toBe(3)
  })

  it('the brutal way: its worst from the first level, twice as steep, its own record and gates', () => {
    const g = victor()
    g.key('G')
    g.storeN = GANZIR.n
    g.mode = 'store'
    expect(buildingMenu(g).lines.map(l => l.text).join(' ')).toContain('Go down the brutal way, level 1')
    g.key('3')
    expect([g.mode, g.p.below, g.p.brutal, g.placeLabel()]).toEqual(['play', 1, true, 'Brutal 1 · 550 ft'])
    expect(g.monsterDepth(g.depth)).toBe(9)
    g.rng.roll = () => 100
    const def = g.lv.monsters.find(m => !m.def.visitor)!.def
    expect(g.spawn(def, 1, 1, false).mhp).toBe(Math.round(100 * (1 + BELOW.hp * BRUTAL.climb) * (1 + 0.15 * g.telling)))
    // Deeper on the same road, then home: the road ends in town, and the house keeps both records.
    g.goBelow(6)
    expect([g.p.brutal, g.town.deepestBrutal, g.town.deepestBelow]).toEqual([true, 6, 6])
    const save = JSON.parse(JSON.stringify(g.serialize()))
    expect(isSaveData(save)).toBe(true)
    const h = new Game(meta())
    h.restore(save)
    expect([h.p.brutal, h.town.deepestBrutal, h.placeLabel()]).toEqual([true, 6, 'Brutal 6 · 800 ft'])
    g.changeLevel(0, 'recall')
    expect(g.p.brutal).toBeUndefined()
    g.storeN = GANZIR.n
    g.mode = 'store'
    const menu = buildingMenu(g).lines.map(l => l.text).join(' ')
    expect(menu).toContain('Go down the brutal way, level 5')
    expect(menu).toContain('The brutal way: 6 levels.')
    // The ordinary way down is not brutal, even after the road.
    g.key('2')
    expect([g.p.below, g.p.brutal, g.monsterDepth(g.depth)]).toEqual([5, undefined, 8])
  })
})
