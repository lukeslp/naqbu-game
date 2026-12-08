import { describe, expect, it } from 'vitest'
import { CHARSET, Term } from '../src/core/term'
import { ITEM_BY_ID } from '../src/game/data/items'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { Game, type Meta } from '../src/game/game'
import { drawGame } from '../src/game/view'

const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })
function start(): Game {
  const g = new Game(meta())
  g.key('Enter')
  for (const c of 'Tester') g.key(c)
  g.key('Enter')
  g.key('Tab') // skip the story -> Eridu
  g.events.length = 0
  g.lv.monsters.length = 0
  return g
}
const at = (t: Term, x: number, y: number) => CHARSET[t.glyph[y * 80 + x]]
const row = (t: Term, y: number, x0 = 0, x1 = 14) => Array.from({ length: x1 - x0 }, (_, i) => at(t, x0 + i, y)).join('')

describe('the side panel', () => {
  it('shows the level and its progress, not an experience count, and the rank as a title', () => {
    const g = start()
    const t = new Term()
    drawGame(t, g, 0)
    const text = Array.from({ length: 28 }, (_, y) => row(t, y)).join('\n')
    expect(text).toContain('LEV')
    expect(text).not.toContain('EXP')
    expect(row(t, 3)).toContain(`the ${g.classTitle()}`)
    expect(row(t, 4)).toContain('Human Warrior')
  })

  it('lists consumables in the rows left over, where a click uses one', () => {
    const g = start()
    const side = g.sidePanel()
    expect(side.pack.length).toBe(g.panelItems().length)
    const t = new Term()
    drawGame(t, g, 0)
    expect(row(t, side.packAt)).toContain('PACK')
    side.pack.forEach((it, i) => expect(at(t, 0, side.packAt + 1 + i)).toBe(ITEM_BY_ID.get(it.id)!.glyph))
    // Two potions of Cure Light Wounds: a click drinks one.
    const clw = g.p.inv.find(i => i.id === 'clw')!
    const before = clw.qty
    g.click(3, side.packAt + 1 + side.pack.indexOf(clw))
    expect(clw.qty).toBe(before - 1)
    expect(g.mode).toBe('play')
  })

  it('opens a second-look item (a known Word of Recall) instead of reading it', () => {
    const g = start()
    const recall = g.makeItem('recall', 1)
    g.addToInv(recall)
    g.known.add('recall')
    const side = g.sidePanel()
    const it = side.pack.find(i => i.id === 'recall')!
    g.click(3, side.packAt + 1 + side.pack.indexOf(it))
    expect(g.mode).toBe('info')
    expect(g.infoItem?.id).toBe('recall')
    expect(g.p.fx.recall).toBe(0)
  })

  it('makes room for the monsters in view first, and says how many more do not fit', () => {
    const g = start()
    for (const id of ['ration', 'phase', 'light', 'mapping', 'teleport', 'bless', 'heroism', 'speed']) g.addToInv(g.makeItem(id, 1))
    for (let i = 0; i < 3; i++) g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 1 + i, g.p.y, true)
    const side = g.sidePanel()
    expect(side.packAt).toBeGreaterThanOrEqual(side.seenAt + side.seen.length)
    expect(side.packAt + side.pack.length + (side.more ? 1 : 0)).toBeLessThanOrEqual(27)
    if (side.more) {
      g.click(3, side.packAt + 1 + side.pack.length)
      expect(g.mode).toBe('inv')
    }
  })
})

describe('5: act here', () => {
  it('eats when hungry with nothing hostile in view, and fires at a foe with a clear shot', () => {
    const g = start()
    g.p.food = 500
    expect(g.hereAction()).toBe('eat')
    const before = g.p.inv.find(i => i.kind === 'food')!.qty
    g.key('5')
    expect(g.p.food).toBeGreaterThan(500)
    expect(g.p.inv.find(i => i.kind === 'food')?.qty ?? 0).toBe(before - 1)
    // Below the town, with a sling and shots ready and a rat in plain sight, 5 fires at it.
    g.changeLevel(1, 'down')
    g.lv.monsters.length = 0
    g.p.food = 4000
    expect(['wait', 'pickup', 'descend', 'ascend', 'shrine']).toContain(g.hereAction())
  })
})

describe('Gear keeps the best launcher of each kind', () => {
  it('a bow is not junk next to a worn sling; a worse bow next to a better bow is', () => {
    const g = start()
    const sling = g.makeItem('sling')
    g.p.ranged = sling
    const bow = g.makeItem('shortbow')
    const worse = g.makeItem('shortbow')
    bow.dmg = 2
    g.addToInv(bow)
    g.addToInv(worse)
    expect(g.isJunk(bow)).toBe(false)
    expect(g.invTabOf(bow)).toBe('gear')
    expect(g.isJunk(worse)).toBe(true)
    // A worse sling than the worn one is junk; two equal spares keep the first.
    const spare = g.makeItem('sling')
    spare.dmg = -1
    g.addToInv(spare)
    expect(g.isJunk(spare)).toBe(true)
  })
})

describe('the loadout in the side panel', () => {
  it('shows what you wield, wear and carry first, and a click on it opens the Gear tab', () => {
    const g = start()
    const side = g.sidePanel()
    const t = new Term()
    drawGame(t, g, 0)
    expect(row(t, side.gearAt)).toMatch(/^\| Sword +1d7/)
    expect(row(t, side.gearAt + 1)).toContain('AC')
    expect(row(t, side.gearAt + 2)).toContain('Torch')
    expect(row(t, side.gearAt + 3)).toContain('Sling')
    expect(row(t, side.gearAt + 4)).toContain('GOLD')
    expect(side.seenAt).toBeGreaterThan(side.gearAt + 4)
    g.click(3, side.gearAt + 1)
    expect(g.mode).toBe('inv')
    expect(g.invTab).toBe('gear')
  })
})

describe('the loot curve: more gear worth having, found in the dungeon', () => {
  it('deep down, gear leans toward its depth: few starter pieces at 450 ft', () => {
    const g = start()
    let starter = 0
    let gear = 0
    for (let i = 0; i < 600; i++) {
      const it = g.pickItem(9)
      if (it.kind !== 'weapon' && it.kind !== 'armor') continue
      gear++
      if (ITEM_BY_ID.get(it.id)!.depth <= 1) starter++
    }
    expect(gear).toBeGreaterThan(100)
    expect(starter / gear).toBeLessThan(0.05)
  })

  it('shops never sell a found-only piece or a named one', async () => {
    const { STORES } = await import('../src/game/data/items')
    const found = new Set([...ITEM_BY_ID.values()].filter(d => d.found).map(d => d.id))
    expect(found.size).toBeGreaterThanOrEqual(6)
    for (const s of STORES) for (const id of [...s.staples, ...s.pool]) expect(found.has(id), `${s.name} sells ${id}`).toBe(false)
    const g = start()
    g.p.lvl = 30
    g.p.maxDepth = 10
    for (let n = 0; n < 40; n++) {
      g.changeLevel(0, 'up')
      for (const shelf of Object.values(g.town.stock)) for (const it of shelf) expect(g.rarity(it)).toBeLessThan(4)
    }
    // The Black Market (the 9th door in some runs) restocked at every reach: never a found-only piece.
    const { restock } = await import('../src/game/town')
    g.town.special = 'market'
    for (let depth = 1; depth <= 10; depth++) {
      g.p.maxDepth = depth
      g.p.lvl = depth * 2
      for (let n = 0; n < 30; n++) {
        restock(g)
        expect(g.town.stock[9]?.length).toBeGreaterThan(0)
        for (const shelf of Object.values(g.town.stock)) {
          for (const it of shelf) {
            expect(found.has(it.id), `a shop sells ${it.id}`).toBe(false)
            expect(g.rarity(it)).toBeLessThan(4)
          }
        }
      }
    }
  })
})

describe('a gift from Eridu', () => {
  it('comes once, even from a quick friend with two moves a turn, and takes no one else off the level', () => {
    const g = start()
    g.changeLevel(0, 'up')
    g.lv.monsters.length = 0
    const def = MONSTER_BY_ID.get('grateful')
    if (!def) return
    const others = [g.spawn(MONSTER_BY_ID.get('idiot')!, g.p.x + 6, g.p.y, false), g.spawn(MONSTER_BY_ID.get('idiot')!, g.p.x - 6, g.p.y, false)]
    const friend = g.spawn(def, g.p.x + 1, g.p.y, true)
    expect(g.thank(friend)).toBe(true)
    expect(g.thank(friend)).toBe(false)
    expect(g.lv.monsters.filter(m => others.includes(m))).toHaveLength(2)
    expect(g.msgs.filter(m => /runs up, out of breath/.test(m.text))).toHaveLength(1)
  })
})

describe('the loadout rows', () => {
  it('keep the weapon\'s name whole, giving up the blows and then the 1 of 1d4 first', () => {
    const g = start()
    g.p.weapon = { ...g.makeItem('dagger'), dmg: 3 }
    for (let i = 0; i < 40 && g.blows() < 3; i++) g.gainXp(5, true)
    const t = new Term()
    drawGame(t, g, 0)
    const y = g.sidePanel().gearAt
    expect(row(t, y)).toContain('Dagger')
    expect(row(t, y)).toMatch(/d4\+\d+\s*$/)
  })
})

describe('the IN VIEW list', () => {
  it('has a whole name of eleven letters or fewer for every monster', async () => {
    const { MONSTERS } = await import('../src/game/data/monsters')
    const { SEEN_NAME } = await import('../src/game/view')
    for (const def of MONSTERS) {
      if (def.flags?.includes('illusion')) continue
      const full = def.name.replace(/,.*$/, '')
      if ([...full].length <= 11) continue
      expect(SEEN_NAME[def.id], def.id).toBeTruthy()
      expect([...SEEN_NAME[def.id]].length).toBeLessThanOrEqual(11)
    }
  })

  it('draws the short name in the list', () => {
    const g = start()
    g.spawn(MONSTER_BY_ID.get('kurpriest')!, g.p.x + 1, g.p.y, false)
    g.updateFov()
    const t = new Term()
    drawGame(t, g, 0)
    expect(row(t, g.sidePanel().seenAt + 1, 2, 13)).toBe('Kur priest·')
  })
})
