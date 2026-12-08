import { afterEach, describe, expect, it, vi } from 'vitest'
import { Term } from '../src/core/term'
import { type ClassId, SPELLS } from '../src/game/data/classes'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { Game } from '../src/game/game'
import { emptyLevel } from '../src/game/mapgen'
import { isSaveData } from '../src/game/persist'
import { T } from '../src/game/types'
import { drawGame } from '../src/game/view'

function room(cls: ClassId = 'warrior'): Game {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.classChoice = cls
  g.newGame('Archer', 'ready-ranged', { inherit: false })
  g.lv = emptyLevel(1, 20, 20)
  g.lv.tiles.fill(T.FLOOR)
  g.lv.lit.fill(1)
  g.lv.seen.fill(1)
  g.lv.rooms = [{ x1: 1, y1: 1, x2: 18, y2: 18, lit: true }]
  g.p.x = g.p.y = 5
  g.updateFov()
  g.events.length = 0
  return g
}

function target(g: Game) {
  const m = g.spawn(MONSTER_BY_ID.get('jelly')!, 7, 5, true)
  m.hp = m.mhp = 1000
  m.energy = -999
  g.updateFov()
  return m
}

const state = (g: Game) => {
  const { p, lv, rng, town, runId } = g.serialize()
  return JSON.stringify({ p, lv, rng, town, runId })
}
const charges = (g: Game) => [...g.p.inv, ...(g.p.ranged ? [g.p.ranged] : [])]
  .filter(it => it.kind === 'wand').map(it => it.charges).sort((a, b) => a - b)

afterEach(() => vi.restoreAllMocks())

describe('choosing the ranged slot', () => {
  it('offers launchers and charged wands, and selecting the current item spends nothing', () => {
    const g = room()
    const bow = g.makeItem('shortbow')
    const wand = { ...g.makeItem('wmissile'), charges: 7 }
    const empty = { ...g.makeItem('wfrost'), charges: 0 }
    g.p.inv.push(bow, wand, empty)
    const before = state(g)
    g.key('W')
    expect([g.mode, g.invPurpose]).toEqual(['inv', 'ready'])
    expect(g.invFiltered('ready')).toEqual([bow, wand])
    expect(g.invLayout().actions.some(action => action.key === '0')).toBe(true)
    g.key('0')
    expect(g.mode).toBe('play')
    expect(state(g)).toBe(before)
    g.key('W')
    g.key('Escape')
    expect(state(g)).toBe(before)
  })

  it.each(['sling', 'wmissile'])('swaps a full pack with %s ready without losing an item or a charge', id => {
    const g = room()
    const old = g.makeItem(id)
    if (old.kind === 'wand') old.charges = 9
    g.p.ranged = old
    const chosen = { ...g.makeItem('wmissile'), charges: 7 }
    const spare = { ...g.makeItem('wmissile'), charges: 3 }
    g.p.inv = [chosen, spare, ...Array.from({ length: g.packSize() - 2 }, () => g.makeItem('dagger'))]
    const owned = new Set([...g.p.inv, old])
    const beforeCharges = charges(g)
    const turn = g.p.turns
    g.key('W')
    g.key(g.invLetter(chosen))
    expect(g.p.ranged).toBe(chosen)
    expect(g.p.inv).toContain(old)
    expect(g.p.inv).toContain(spare)
    expect(g.p.inv).not.toContain(chosen)
    expect(g.p.inv).toHaveLength(g.packSize())
    expect(new Set([...g.p.inv, g.p.ranged!])).toEqual(owned)
    expect(charges(g)).toEqual(beforeCharges)
    expect(g.p.turns).toBe(turn + 1)
  })

  it('does not equip the current item again or remove inventory for an item it does not own', () => {
    const g = room()
    const other = g.makeItem('wfrost')
    const before = state(g)
    expect(g.equip(g.p.ranged!)).toBe(false)
    expect(g.equip(other)).toBe(false)
    expect(state(g)).toBe(before)
  })

  it('can ready a launcher before finding ammunition, with a clear no-ammo status', () => {
    const g = room()
    g.p.inv = g.p.inv.filter(i => i.kind !== 'ammo')
    const bow = g.makeItem('shortbow')
    g.p.inv.push(bow)
    g.key('W')
    g.key(g.invLetter(bow))
    expect(g.p.ranged).toBe(bow)
    expect(g.rangedStatus()).toContain('0 arrows')
    expect(g.readyToFire()).toBe(false)
    const before = state(g)
    g.key('f')
    expect(g.mode).toBe('play')
    expect(state(g)).toBe(before)
  })

  it('opens the ranged picker from the loadout and gives phone rows their charges and class training', () => {
    const g = room('asipu')
    const wand = { ...g.makeItem('wfrost'), charges: 7 }
    g.p.inv.push(wand)
    const before = state(g)
    g.click(2, g.sidePanel().gearAt + 3)
    expect([g.mode, g.invPurpose]).toEqual(['inv', 'ready'])
    drawGame(new Term(), g, 0, true)
    const words = g.menuSay.map(line => line.text).join(' ')
    expect(words).toContain('7 charges')
    expect(words).toContain('Wand damage +20%')
    const choice = g.menuTaps!.find(row => row.key === g.invLetter(wand))!
    expect(choice).toBeDefined()
    g.key('Escape')
    expect(state(g)).toBe(before)
  })

  it('fires the readied wand with spare wands present; cancelling aim preserves every charge and turn', () => {
    const g = room()
    const wand = { ...g.makeItem('wmissile'), charges: 7 }
    const spare = { ...g.makeItem('wfrost'), charges: 4 }
    g.p.inv.push(wand, spare)
    g.key('W')
    g.key(g.invLetter(wand))
    target(g)
    const before = state(g)
    g.key('f')
    expect([g.mode, g.pendingWand]).toEqual(['dir', wand])
    g.key('Escape')
    expect(state(g)).toBe(before)
    const turn = g.p.turns
    g.key('f')
    g.key('f')
    expect(wand.charges).toBe(6)
    expect(spare.charges).toBe(4)
    expect(g.p.turns).toBe(turn + 1)
  })

  it('keeps the selected item, its charges and duplicate wand identities through a save', () => {
    const g = room('asipu')
    g.p.ranged = g.makeItem('sling')
    const chosen = { ...g.makeItem('wmissile'), charges: 7 }
    g.p.inv.push(chosen, { ...g.makeItem('wmissile'), charges: 3 })
    g.key('W')
    g.key(g.invLetter(chosen))
    const save = JSON.parse(JSON.stringify(g.serialize()))
    expect(isSaveData(save)).toBe(true)
    const restored = room()
    restored.restore(save)
    expect(restored.p.ranged).toEqual(save.p.ranged)
    expect(restored.p.ranged?.charges).toBe(7)
    expect(charges(restored)).toEqual([3, 7])
    expect(restored.p.inv).not.toContain(restored.p.ranged)
    expect(restored.p.cls).toBe('asipu')
  })
})

describe('one launcher of each kind', () => {
  const kit = (g: Game, ready: string, readyAmmo: number, spare: string, spareAmmo: string, qty: number) => {
    g.p.inv = g.p.inv.filter(i => i.kind !== 'ammo' && i.kind !== 'launcher')
    g.p.ranged = g.makeItem(ready)
    const ammo = g.itemDef(g.p.ranged).ammo === 'arrow' ? 'arrow' : g.itemDef(g.p.ranged).ammo === 'shot' ? 'ironshot' : 'bolt'
    if (readyAmmo) g.addToInv(g.makeItem(ammo, readyAmmo))
    const other = g.makeItem(spare)
    g.addToInv(other)
    if (qty) g.addToInv(g.makeItem(spareAmmo, qty))
    return other
  }

  it('f with a dry bow readies the sling the pack has shot for, and aims it', () => {
    const g = room()
    const sling = kit(g, 'shortbow', 0, 'sling', 'ironshot', 9)
    expect(g.readyToFire()).toBe(true)
    g.key('f')
    expect(g.p.ranged).toBe(sling)
    expect(g.mode).toBe('dir')
    expect(g.p.inv.some(i => i.id === 'shortbow')).toBe(true)
  })

  it('the last arrow brings the sling to hand, and a dry launcher with no spare stays put', () => {
    const g = room()
    const sling = kit(g, 'shortbow', 1, 'sling', 'ironshot', 5)
    target(g)
    g.key('f')
    g.key('l')
    expect(g.p.ranged).toBe(sling)
    const h = room()
    kit(h, 'shortbow', 1, 'sling', 'ironshot', 0)
    target(h)
    h.key('f')
    h.key('l')
    expect(h.p.ranged!.id).toBe('shortbow')
    expect(h.readyToFire()).toBe(false)
  })

  it('picks up ammunition for a carried launcher, and switches to it when the one in hand is dry', () => {
    const g = room()
    const sling = kit(g, 'shortbow', 0, 'sling', 'ironshot', 0)
    const shots = g.makeItem('ironshot', 7)
    shots.x = g.p.x + 1
    shots.y = g.p.y
    g.lv.items.push(shots)
    g.key('l')
    expect(g.p.inv.find(i => i.id === 'ironshot')?.qty).toBe(7)
    expect(g.p.ranged).toBe(sling)
  })

  it('a better bow found while the sling is ready replaces only your bow', () => {
    const g = room()
    kit(g, 'sling', 12, 'shortbow', 'arrow', 4)
    const sling = g.p.ranged
    const long = g.makeItem('longbow')
    long.x = g.p.x + 1
    long.y = g.p.y
    g.lv.items.push(long)
    g.key('l')
    expect(g.p.inv.includes(long)).toBe(true)
    expect(g.p.ranged).toBe(sling)
    expect(g.isJunk(g.p.inv.find(i => i.id === 'shortbow')!)).toBe(true)
  })
})

describe('Quaff also eats', () => {
  it('lists potions, then food, and eats from the same list', () => {
    const g = room()
    g.p.inv = []
    const clw = g.makeItem('clw')
    const food = g.makeItem('ration', 2)
    g.addToInv(food)
    g.addToInv(clw)
    expect(g.invFiltered('quaff')).toEqual([clw, food])
    const before = g.p.food
    g.key('q')
    g.key(g.invLetter(food))
    expect(food.qty).toBe(1)
    expect(g.p.food).toBeGreaterThan(before)
  })
})

describe('class training with ranged weapons', () => {
  it.each([
    ['warrior', 'wmissile', 10, 9], ['asipu', 'wmissile', 10, 12],
    ['warrior', 'wstink', 12, 11], ['asipu', 'wstink', 12, 14],
  ] as const)('%s deals the adjusted damage with %s while spending one charge', (cls, id, rolled, damage) => {
    const g = room(cls)
    const m = target(g)
    const wand = { ...g.makeItem(id), charges: 3 }
    g.p.inv.push(wand)
    const roll = vi.spyOn(g.rng, 'roll').mockReturnValue(rolled)
    const rng = g.rng.state
    g.zap(wand, 1, 0)
    expect(m.hp).toBe(1000 - damage)
    expect(wand.charges).toBe(2)
    expect(roll).toHaveBeenCalledTimes(1)
    expect(g.rng.state).toBe(rng)
  })

  it.each([['warrior', 22], ['asipu', 20]] as const)('%s adjusts a launcher after its ammunition and enchantments', (cls, damage) => {
    const g = room(cls)
    const m = target(g)
    const launcher = g.p.ranged = g.makeItem('sling')
    launcher.dmg = 4
    g.p.inv = [g.makeItem('ironshot', 10)]
    g.p.inv[0].dmg = 2
    vi.spyOn(g.rng, 'roll').mockReturnValue(4)
    vi.spyOn(g.rng, 'chance').mockReturnValue(true)
    g.shoot(launcher, 1, 0)
    expect(m.hp).toBe(1000 - damage)
    expect(g.p.inv[0].qty).toBe(9)
    expect(g.lv.items.filter(it => it.id === 'ironshot')).toHaveLength(1)
  })

  it('does not apply the wand bonus to incantations', () => {
    const g = room('asipu')
    const m = target(g)
    vi.spyOn(g.rng, 'roll').mockReturnValue(10)
    g.incant(SPELLS[0], 1, 0)
    expect(m.hp).toBe(990)
  })

  it('spends one charge on a missed bolt and preserves the next wand when the last charge crumbles', () => {
    const g = room()
    const last = { ...g.makeItem('wmissile'), charges: 1 }
    const next = { ...g.makeItem('wfrost'), charges: 4 }
    g.p.ranged = last
    g.p.inv.push(next)
    g.zap(last, 1, 0)
    expect(last.charges).toBe(0)
    expect(g.p.ranged).toBe(next)
    expect(next.charges).toBe(4)
    expect(g.p.inv).not.toContain(next)
    expect(g.p.inv).not.toContain(last)
  })
})
