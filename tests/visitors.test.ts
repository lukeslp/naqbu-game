import { describe, expect, it } from 'vitest'
import { Term } from '../src/core/term'
import { shrineCost } from '../src/game/data/gods'
import { ITEM_BY_ID } from '../src/game/data/items'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { Game } from '../src/game/game'
import { emptyLevel, idx } from '../src/game/mapgen'
import { isSaveData } from '../src/game/persist'
import { buildingAt, buildingMenu, buyPrice } from '../src/game/town'
import { T, type Item, type Monster } from '../src/game/types'
import { drawGame } from '../src/game/view'
import { SPELLS } from '../src/game/data/classes'
import { ALCHEMIST_SERVICES, NANNI_LINES, VISITORS, VISITOR_CHANCE, forgeCost, fusedDef, reworkCost } from '../src/game/visitors'

const meta = (gods = false) => ({ deaths: 0, wins: 0, lastName: '', gods })

/** A lit room 28 by 10 at `depth`, the hero in it with gold to spend and nothing else about. */
function arena(depth = 4, gods = false, inherit = false): Game {
  const g = new Game(meta(gods))
  g.newGame('Visitor', 'visitors', { inherit })
  g.mode = 'play'
  g.lv = emptyLevel(depth, 30, 12)
  for (let y = 1; y < 11; y++) for (let x = 1; x < 29; x++) g.lv.tiles[idx(g.lv, x, y)] = T.FLOOR
  g.lv.lit.fill(1)
  g.p.x = 5
  g.p.y = 5
  g.p.gold = 5000
  g.p.light ??= g.makeItem('torch')
  g.updateFov()
  return g
}
/** A visitor beside you, and a step into it. */
function meet(g: Game, id: string): Monster {
  const m = g.spawn(MONSTER_BY_ID.get(id)!, g.p.x + 1, g.p.y, true)
  g.act(() => g.move(1, 0))
  return m
}
const give = (g: Game, id: string, qty = 1): Item => {
  const it = g.makeItem(id, qty)
  g.addToInv(it)
  return g.p.inv.find(x => x.id === id)!
}
const count = (g: Game, id: string) => g.p.inv.filter(i => i.id === id).reduce((n, i) => n + i.qty, 0)
const screen = (g: Game) => {
  const t = new Term()
  drawGame(t, g, 0)
  return Array.from({ length: 30 }, (_, y) => t.row(y)).join('\n')
}

describe('visitors in the dungeon', () => {
  it('are never placed by the usual dice, and turn up on about one level in six from 100 ft to 450 ft', () => {
    const g = new Game(meta())
    g.newGame('Counter', 'visitor-rate', { inherit: false })
    for (let i = 0; i < 2000; i++) expect(g.pickMonster(2 + (i % 8))?.flags?.includes('visitor')).toBeFalsy()
    let found = 0
    const levels = 280
    for (let i = 0; i < levels; i++) {
      g.changeLevel(2 + (i % 8), 'down')
      if (g.lv.monsters.some(m => m.def.visitor)) found++
    }
    expect(found / levels).toBeGreaterThan(VISITOR_CHANCE * 0.5)
    expect(found / levels).toBeLessThan(VISITOR_CHANCE * 1.7)
    for (const depth of [1, 10]) {
      for (let i = 0; i < 40; i++) {
        g.changeLevel(depth, 'down')
        expect(g.lv.monsters.some(m => m.def.visitor), `depth ${depth}`).toBe(false)
      }
    }
  })

  it('are never the nearest target, and the Net, the banishing and the Word of Ea pass them by', () => {
    const g = arena(4)
    const v = g.spawn(MONSTER_BY_ID.get('tamkaru')!, g.p.x + 2, g.p.y, true)
    expect(g.nearestTarget()).toBeUndefined()
    const jackal = g.spawn(MONSTER_BY_ID.get('jackal')!, g.p.x, g.p.y + 4, true)
    g.updateFov()
    expect(g.nearestTarget()).toBe(jackal)
    g.p.lvl = 25
    g.p.sp = 200
    for (const id of ['net', 'banish', 'wordofea']) g.incant(SPELLS.find(s => s.id === id)!, 0, 0)
    expect([v.x, v.y, v.hp, v.held ?? 0]).toEqual([g.p.x + 2, g.p.y, v.mhp, 0])
  })

  it('cannot be harmed, never walk up to you, and open their trade when you walk into them', () => {
    const g = arena()
    const far = g.spawn(MONSTER_BY_ID.get('smith')!, 12, 5, true)
    g.damageMonster(far, 500)
    expect(far.hp).toBe(far.mhp)
    for (let i = 0; i < 6; i++) g.act(() => true)
    expect([far.x, far.y, g.mode]).toEqual([12, 5, 'play'])
    const m = meet(g, 'tapputi')
    expect([g.mode, g.storeN, g.visitor]).toEqual(['store', VISITORS.alchemist.n, m])
    expect(screen(g)).toContain("Tappūtī's still")
  })
})

describe('Tappūtī the Perfumer', () => {
  it('distils three lesser healing potions into one greater, for nothing and as often as you like', () => {
    const g = arena()
    g.p.inv = g.p.inv.filter(i => i.kind !== 'potion')
    give(g, 'clw', 7)
    const m = meet(g, 'tapputi')
    const gold = g.p.gold
    g.key('1')
    g.key('1')
    expect([count(g, 'clw'), count(g, 'csw')]).toEqual([1, 2])
    g.key('1')
    expect([count(g, 'clw'), count(g, 'csw')]).toEqual([1, 2])
    give(g, 'csw', 1)
    g.key('2')
    expect([count(g, 'csw'), count(g, 'ccw')]).toEqual([0, 1])
    expect([g.p.gold, m.served ?? 0]).toEqual([gold, 0])
    g.key('Escape')
    expect([g.mode, g.lv.monsters.includes(m)]).toEqual(['play', true])
  })

  it('reworks a dud, names a potion by its smell and binds two wands; after three she packs up', () => {
    const g = arena()
    give(g, 'psalt')
    give(g, 'speed')
    g.known.delete('speed')
    const missile = give(g, 'wmissile')
    const frost = give(g, 'wfrost')
    const charges = missile.charges + frost.charges
    const m = meet(g, 'tapputi')
    const gold = g.p.gold
    g.key('3')
    expect(count(g, 'psalt')).toBe(0)
    expect(g.p.gold).toBe(gold - reworkCost(4))
    expect(g.p.inv.some(i => i.kind === 'potion' && i.id !== 'psalt' && i.id !== 'speed' && g.known.has(i.id))).toBe(true)
    g.key('4')
    expect(g.known.has('speed')).toBe(true)
    g.key('5')
    g.key(g.invLetter(missile))
    g.key(g.invLetter(frost))
    const fused = g.p.inv.find(i => i.id === fusedDef('missile', 'frost'))!
    expect(fused.charges).toBe(Math.max(2, Math.floor(charges / 3)))
    expect(g.p.inv.some(i => i.id === 'wmissile' || i.id === 'wfrost')).toBe(false)
    expect(m.served).toBe(ALCHEMIST_SERVICES)
    g.key('3')
    g.key('Escape')
    expect(g.mode).toBe('play')
    expect(g.lv.monsters.includes(m)).toBe(false)
    expect(g.msgs.at(-1)!.text).toMatch(/Tappūtī corks her flasks/)
  })

  it('will not bind two wands of one kind', () => {
    const g = arena()
    const a = give(g, 'wmissile')
    const b = g.makeItem('wmissile')
    g.p.inv.push(b)
    meet(g, 'tapputi')
    g.key('5')
    g.key(g.invLetter(a))
    g.key(String.fromCharCode(97 + g.p.inv.indexOf(b)))
    expect(g.p.inv.filter(i => i.id === 'wmissile')).toHaveLength(2)
  })
})

describe('a fused wand', () => {
  it('fires both of its bolts and both of their looks, and one zap in eight bucks back at you', () => {
    const g = arena()
    const w = { ...g.makeItem('wfuse-lightning-frost'), charges: 5 }
    const foe = g.spawn(MONSTER_BY_ID.get('jelly')!, g.p.x + 3, g.p.y, true)
    foe.hp = foe.mhp = 999
    const rolled: string[] = []
    const real = g.rng.roll.bind(g.rng)
    g.rng.roll = (dice: string) => {
      rolled.push(dice)
      return dice === '4d8' ? 10 : dice === '6d8' ? 20 : real(dice)
    }
    g.rng.chance = () => false
    g.zap(w, 1, 0)
    expect(rolled).toEqual(expect.arrayContaining(['4d8', '6d8']))
    expect(999 - foe.hp).toBeGreaterThanOrEqual(25)
    const looks = g.events.filter(e => e.t === 'spell').map(e => (e as { spell: string }).spell)
    expect(looks).toEqual(expect.arrayContaining(['Lightning (Adad)', 'Frost']))
    const hp = foe.hp
    const mine = g.p.hp = g.p.mhp = 500
    g.rng.chance = () => true
    g.zap(w, 1, 0)
    expect(foe.hp).toBe(hp)
    expect(g.p.hp).toBeLessThan(mine)
    expect(w.charges).toBe(3)
  })

  it('does not outlive its maker: the family home keeps no fused wand for the heir', () => {
    const g = arena(4, false, true)
    g.town.home.push({ ...g.makeItem('wfuse-missile-stink'), charges: 4 }, g.makeItem('wlightning'))
    g.hurt(99999, 'a test')
    expect(g.mode).toBe('dead')
    const home = g.meta.estate!.house!.town.home.map(i => i.id)
    expect(home).toContain('wlightning')
    expect(home).not.toContain('wfuse-missile-stink')
  })
})

describe('Ili-iddinam the smith', () => {
  it('gives what you wield the better bonuses of itself and a pack piece, once, and then goes', () => {
    const g = arena()
    g.p.weapon = { ...g.makeItem('shortsword'), hit: 1, dmg: 5 }
    const spare = { ...g.makeItem('dagger'), hit: 4, dmg: 1 }
    g.p.inv.push(spare)
    const m = meet(g, 'smith')
    g.rng.chance = () => false
    const gold = g.p.gold
    g.key('1')
    g.key(g.invLetter(spare))
    expect([g.p.weapon.hit, g.p.weapon.dmg, g.p.weapon.id]).toEqual([4, 5, 'shortsword'])
    expect(g.p.inv.includes(spare)).toBe(false)
    expect(g.p.gold).toBe(gold - forgeCost(4))
    g.key('Escape')
    expect(g.lv.monsters.includes(m)).toBe(false)
  })

  it('one time in eight cracks the metal: the pack piece is lost and nothing changes', () => {
    const g = arena()
    g.p.armor = { ...g.makeItem('softleather'), ac: 1 }
    const spare = { ...g.makeItem('hardleather'), ac: 6 }
    g.p.inv.push(spare)
    meet(g, 'smith')
    g.rng.chance = () => true
    g.key('2')
    g.key(g.invLetter(spare))
    expect(g.p.armor.ac).toBe(1)
    expect(g.p.inv.includes(spare)).toBe(false)
  })
})

describe('the caravan', () => {
  it("comes when you read a Merchant's Letter, trades at caravan prices, and keeps through a save", () => {
    const g = arena()
    const letter = give(g, 'letter')
    g.known.add('letter')
    g.useItem(letter)
    const m = g.lv.monsters.find(x => x.def.visitor === 'caravan')!
    expect(m).toBeTruthy()
    expect(g.events.some(e => e.t === 'spell' && (e as { spell: string }).spell === 'Summoning portal')).toBe(true)
    const stock = g.town.stock[VISITORS.caravan.n]
    expect(stock.some(i => i.id === 'clw')).toBe(true)
    g.thank(m)
    expect(g.storeN).toBe(VISITORS.caravan.n)
    const b = buildingAt(g.town, VISITORS.caravan.n)
    const first = stock[0]
    const d = ITEM_BY_ID.get(first.id)!
    expect(buyPrice(g, first, b)).toBe(Math.ceil(d.value * 1.3))
    const gold = g.p.gold
    g.key('1')
    expect(g.p.gold).toBe(gold - Math.ceil(d.value * 1.3))
    g.key('Escape')
    expect(g.lv.monsters.includes(m)).toBe(true)
    const again = give(g, 'letter')
    g.useItem(again)
    expect(g.lv.monsters.filter(x => x.def.visitor === 'caravan')).toHaveLength(1)
    const save = g.serialize()
    expect(isSaveData(JSON.parse(JSON.stringify(save)))).toBe(true)
    const back = new Game(meta())
    back.restore(JSON.parse(JSON.stringify(save)))
    expect(back.lv.monsters.some(x => x.def.visitor === 'caravan')).toBe(true)
    expect(back.town.stock[VISITORS.caravan.n].length).toBe(stock.length)
  })
})

describe("Nanni's tablet", () => {
  it('is read but never used up, and Ea-nasir takes it for a tenth off at the Magic Shop, for the whole family', () => {
    const g = arena(4, false, true)
    const tablet = give(g, 'nanni')
    g.useItem(tablet)
    expect(g.p.inv.includes(tablet)).toBe(true)
    expect(g.msgs.some(m => m.text === NANNI_LINES[3])).toBe(true)
    g.storeN = 6
    g.storeSell = false
    g.mode = 'store'
    g.town.stock[6] = [g.makeItem('wlightning')]
    const b = buildingAt(g.town, 6)
    expect(buildingMenu(g).lines.some(l => l.key === 'P')).toBe(true)
    const before = buyPrice(g, g.town.stock[6][0], b)
    g.key('P')
    expect(g.town.nanni).toBe(true)
    expect(g.p.inv.includes(tablet)).toBe(false)
    expect(buyPrice(g, g.town.stock[6][0], b)).toBeLessThan(before)
    expect(buildingMenu(g).sub).toContain('will not discuss copper')
    g.key('Escape')
    g.hurt(99999, 'a test')
    expect(g.meta.estate!.house!.town.nanni).toBe(true)
  })
})

describe('shrine omens (Gods and shrines)', () => {
  const shrineAt = (g: Game, god: string, omen: NonNullable<NonNullable<Game['lv']['shrines']>[number]['omen']>) => {
    g.lv.tiles[idx(g.lv, 10, 5)] = T.SHRINE
    g.lv.shrines = [{ x: 10, y: 5, god, used: false, omen }]
    return g.lv.shrines[0]
  }

  it("grant the god's boon without an offering when the named creature falls", () => {
    const g = arena(4, true)
    const shrine = shrineAt(g, 'ninazu', { kind: 'one', def: 'jackal', need: 1, got: 0 })
    expect(g.omenText(shrine)).toBe('Omen: if the jackal of this level falls by your hand, Ninazu will make you whole.')
    g.p.hp = 1
    g.killMonster(g.spawn(MONSTER_BY_ID.get('rat')!, 12, 5, true))
    expect([shrine.used, g.p.hp]).toEqual([false, 1])
    g.killMonster(g.spawn(MONSTER_BY_ID.get('jackal')!, 12, 5, true))
    expect([shrine.used, g.p.hp]).toEqual([true, g.p.mhp])
    expect(g.omenText(shrine)).toBeNull()
  })

  it('count any kills for a many-omen, and a god with nothing to give fills the bowl with gold', () => {
    const g = arena(4, true)
    const shrine = shrineAt(g, 'iskur', { kind: 'many', need: 2, got: 0 })
    g.p.inv = g.p.inv.filter(i => i.kind !== 'wand')
    g.p.ranged = null
    const gold = g.p.gold
    g.killMonster(g.spawn(MONSTER_BY_ID.get('rat')!, 12, 5, true))
    expect(g.omenText(shrine)).toContain('(1 so far)')
    g.killMonster(g.spawn(MONSTER_BY_ID.get('rat')!, 12, 5, true))
    expect(shrine.used).toBe(true)
    expect(g.p.gold).toBe(gold + shrineCost(4))
  })

  it('close once the offering is made, and keep through a save', () => {
    const g = arena(4, true)
    const shrine = shrineAt(g, 'ninazu', { kind: 'many', need: 1, got: 0 })
    shrine.used = true
    g.p.hp = 1
    g.killMonster(g.spawn(MONSTER_BY_ID.get('rat')!, 12, 5, true))
    expect(g.p.hp).toBe(1)
    const open = arena(4, true)
    shrineAt(open, 'an', { kind: 'one', def: 'jackal', need: 1, got: 0 })
    const save = JSON.parse(JSON.stringify(open.serialize()))
    expect(isSaveData(save)).toBe(true)
    const back = new Game(meta(true))
    back.restore(save)
    expect(back.lv.shrines![0].omen).toEqual({ kind: 'one', def: 'jackal', need: 1, got: 0 })
  })

  it('are cast on every shrine the dungeon places', () => {
    const g = new Game(meta(true))
    g.newGame('Seer', 'omens', { inherit: false })
    let shrines = 0
    for (let i = 0; i < 60 && shrines < 8; i++) {
      g.changeLevel(2 + (i % 7), 'down')
      const s = g.lv.shrines?.[0]
      if (!s) continue
      shrines++
      expect(s.omen, `level ${i}`).toBeTruthy()
      if (s.omen!.kind === 'one') expect(g.lv.monsters.some(m => m.def.id === s.omen!.def)).toBe(true)
      else expect(s.omen!.need).toBeGreaterThanOrEqual(3)
    }
    expect(shrines).toBeGreaterThan(0)
  })
})
