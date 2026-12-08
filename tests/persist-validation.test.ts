import { describe, expect, it } from 'vitest'
import { Game } from '../src/game/game'
import { isSaveData, type SaveData } from '../src/game/persist'
import { makeSaveFile, readSaveFile } from '../src/core/savefile'
import { Term } from '../src/core/term'
import { drawGame } from '../src/game/view'
import oldSave from './fixtures/save-e1c9ab6.json'

const meta = () => ({ deaths: 0, wins: 0, lastName: '' })
const fresh = (): SaveData => {
  const save: unknown = structuredClone(oldSave)
  if (!isSaveData(save)) throw new Error('The archived save should remain valid.')
  return save
}

describe('saved run validation', () => {
  it('restores a real e1c9ab6 level-20 run, keeping its purse, vault and belongings through fifty turns', () => {
    const save = fresh()
    expect(isSaveData(save)).toBe(true)
    const game = new Game(meta())
    const inventory = structuredClone(save.p.inv)
    game.restore(save)
    expect(game.p.gold).toBe(oldSave.p.gold)
    expect(game.town.bank).toBe(oldSave.town.bank)
    expect(game.p.inv).toEqual(inventory)
    expect(game.p.cls).toBe('asipu')
    expect(game.p.lvl).toBe(20)
    const term = new Term()
    for (let i = 0; i < 50; i++) {
      game.key('.')
      drawGame(term, game, i)
    }
    expect(game.mode).toBe('play')
    expect(game.p.turns).toBe(oldSave.p.turns + 50)
    expect(game.p.gold).toBe(oldSave.p.gold)
    expect(game.town.bank).toBe(oldSave.town.bank)
    expect(isSaveData(game.serialize())).toBe(true)
  })

  it('accepts the earlier v3 defaults and refills missing town state', () => {
    const save = fresh()
    for (const key of ['seed', 'town', 'legacy', 'inherited', 'runId', 'seeded'] as const) delete save[key]
    delete (save.p as Partial<typeof save.p>).ranged
    delete save.p.cls
    delete save.p.sp
    delete save.p.msp
    expect(isSaveData(save)).toBe(true)
    const game = new Game(meta())
    game.restore(save)
    expect(game.p.cls).toBe('warrior')
    expect(game.p.ranged).toBeNull()
    expect(game.p.sp).toBe(0)
    expect(game.town.home).toEqual([])
    expect(() => drawGame(new Term(), game, 0)).not.toThrow()
  })

  it('accepts current maps at every depth, signed counters, negative food and old empty wands', () => {
    const game = new Game({ ...meta(), gods: true })
    game.newGame('Validator', 'save-validation')
    for (let depth = 0; depth <= 10; depth++) {
      game.changeLevel(depth, 'down')
      expect(isSaveData(JSON.parse(JSON.stringify(game.serialize()))), `depth ${depth}`).toBe(true)
    }
    game.p.food = -10
    game.p.weapon!.hit = -2
    const wand = game.makeItem('wmissile')
    wand.charges = 0
    game.p.inv.push(wand)
    expect(isSaveData(game.serialize())).toBe(true)
  })

  it('continues dropping obsolete monsters without rejecting the rest of a sound run', () => {
    const save = fresh()
    save.lv.monsters[0].def = 'a-removed-monster'
    expect(isSaveData(save)).toBe(true)
    const game = new Game(meta())
    game.restore(save)
    expect(game.lv.monsters).toHaveLength(save.lv.monsters.length - 1)
  })

  it('keeps a health blessing tied to the health it was given upon', () => {
    const save = fresh()
    Reflect.set(save.p, 'baseMhp', save.p.mhp)
    expect(isSaveData(save)).toBe(true)
    Reflect.set(save.p, 'boons', { health: 0.2, light: 0.25, damage: 0.1 })
    save.p.mhp = Math.ceil(save.p.mhp * 1.2 - 1e-9)
    expect(isSaveData(save)).toBe(true)
  })

  const damage: [string, (save: SaveData) => void][] = [
    ['invalid base64', d => { d.lv.tiles = '!'.repeat(d.lv.tiles.length) }],
    ['short tiles', d => { d.lv.tiles = btoa('a') }],
    ['short sight memory', d => { d.lv.seen = btoa('a') }],
    ['short light map', d => { d.lv.lit = btoa('a') }],
    ['odd-sized room map', d => { d.lv.room = btoa('a') }],
    ['negative width', d => { d.lv.w = -1 }],
    ['fractional height', d => { d.lv.h = 3.5 }],
    ['unsafe map size', d => { d.lv.w = Number.MAX_SAFE_INTEGER }],
    ['outside player', d => { d.p.x = d.lv.w }],
    ['missing effects', d => { Reflect.deleteProperty(d.p, 'fx') }],
    ['missing counter', d => { Reflect.deleteProperty(d.counters, 'regen') }],
    ['nonfinite food', d => { d.p.food = Infinity }],
    ['unknown class', d => { Reflect.set(d.p, 'cls', 'mage') }],
    ['unknown equipped item', d => { d.p.light!.id = 'missing-light' }],
    ['wrong equipped kind', d => { d.p.weapon = d.p.inv[0] }],
    ['missing item quantity', d => { Reflect.deleteProperty(d.p.inv[0], 'qty') }],
    ['inventory is text', d => { Reflect.set(d.p, 'inv', 'bag') }],
    ['monster outside map', d => { d.lv.monsters[0].y = d.lv.h }],
    ['bad stairs', d => { d.lv.down[0] = [-1, 0] }],
    ['bad rooms', d => { d.lv.rooms[0].x2 = d.lv.w }],
    ['bad room reference', d => {
      const room = new Int16Array(d.lv.w * d.lv.h).fill(30000)
      d.lv.room = btoa(String.fromCharCode(...new Uint8Array(room.buffer)))
    }],
    ['bad flavor tuple', d => { Reflect.set(d.flavors.potion, 0, ['clw']) }],
    ['bad scroll appearance', d => { Reflect.set(d.flavors.scroll, 0, ['phase', {}]) }],
    ['bad message', d => { Reflect.set(d.msgs[0], 'text', {}) }],
    ['bad town tier', d => { d.town!.bankTier = 10 }],
    ['bad shop item', d => { d.town!.stock[1][0].id = 'missing' }],
    ['bad shop spending', d => { d.town!.spent[1] = NaN }],
    ['bad mood', d => { d.p.mood = { mood: 3, phase: 0, period: 0, drive: 0 } }],
    ['bad divine gift', d => { Reflect.set(d.p, 'boons', { damage: 'powerful' }) }],
    ['negative divine gift', d => { Reflect.set(d.p, 'boons', { health: -0.2 }) }],
    ['bad unblessed health', d => { Reflect.set(d.p, 'baseMhp', 0) }],
    ['health gift without its base', d => { Reflect.set(d.p, 'boons', { health: 0.2 }) }],
    ['health gift with inconsistent health', d => {
      Reflect.set(d.p, 'baseMhp', d.p.mhp)
      Reflect.set(d.p, 'boons', { health: 0.2 })
    }],
  ]
  it('gives a potion or scroll added since the save a look of its own, the same on every load', () => {
    const save = fresh()
    save.flavors.potion = save.flavors.potion.filter(([id]) => id !== 'speed')
    save.flavors.scroll = save.flavors.scroll.filter(([id]) => id !== 'letter' && id !== 'nanni')
    expect(isSaveData(save)).toBe(true)
    const looks = () => {
      const game = new Game(meta())
      game.restore(structuredClone(save))
      return [game.flavors.potion.get('speed'), game.flavors.scroll.get('letter'), game.flavors.scroll.get('nanni')]
    }
    const first = looks()
    expect(first.every(Boolean)).toBe(true)
    expect(looks()).toEqual(first)
  })

  it.each(damage)('refuses %s before import or restore', (_label, mutate) => {
    const save = fresh()
    mutate(save)
    expect(isSaveData(save)).toBe(false)
    const file = { ...makeSaveFile(null, meta(), new Date()), run: save }
    expect(readSaveFile(JSON.stringify(file)).ok).toBe(false)
  })
})
