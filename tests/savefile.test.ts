import { describe, expect, it } from 'vitest'
import { makeSaveFile, readSaveFile, saveFileName } from '../src/core/savefile'
import { Game, type Meta } from '../src/game/game'

const meta = (): Meta => ({ deaths: 2, wins: 1, lastName: 'Ash', inherit: { gold: true, share: 0.1 }, estate: { name: 'Bel', gold: 300, xp: 900, lvl: 7 } })

function run(): unknown {
  // No last name to prefill the name screen, so the hero is just "Ash".
  const g = new Game({ ...meta(), lastName: '' })
  g.key('Enter')
  for (const c of 'Ash') g.key(c)
  g.key('Enter')
  g.key('Tab') // skip the story -> Eridu
  return JSON.parse(JSON.stringify(g.serialize()))
}

describe('save files', () => {
  it('carries the game and the character out and back', () => {
    const r = run()
    const file = makeSaveFile(r, meta(), new Date('2026-10-04T01:00:00Z'))
    expect(saveFileName(file)).toBe('naqbu-ash-town-2026-10-04T01-00-00-000Z.json')
    const back = readSaveFile(JSON.stringify(file))
    expect(back.ok).toBe(true)
    if (!back.ok) return
    expect(back.meta).toEqual(meta())
    expect(back.run).toEqual(r)
    expect(back.summary).toContain('Ash')
  })

  it('carries the family home with the estate, and refuses a damaged one', () => {
    const m: Meta = { deaths: 0, wins: 0, lastName: '' }
    const g = new Game(m)
    g.newGame('Ea')
    g.town.home.push(g.makeItem('ration'))
    g.town.bank = 500
    g.town.seed = 2 ** 30 // the largest a town is laid out from
    g.hurt(1e9, 'a test')
    const record = JSON.parse(JSON.stringify(m))
    const file = makeSaveFile(null, record, new Date())
    const back = readSaveFile(JSON.stringify(file))
    expect(back.ok && back.meta.estate?.house).toEqual(record.estate.house)
    const broken = JSON.parse(JSON.stringify(file))
    broken.meta.estate.house.town.home = 'everything'
    expect(readSaveFile(JSON.stringify(broken)).ok).toBe(false)
  })

  it('carries the character alone when no run is under way', () => {
    const file = makeSaveFile(null, meta(), new Date('2026-10-04T01:00:00Z'))
    const back = readSaveFile(JSON.stringify(file))
    expect(back.ok && back.run).toBe(null)
    expect(back.ok && back.meta.estate?.name).toBe('Bel')
    expect(saveFileName(file)).toContain('-family-2026-10-04T01-00-00-000Z.json')
  })

  it('names the current floor rather than the deepest one, and distinguishes repeat exports', () => {
    const g = new Game(meta())
    g.newGame('Šamaš', 'backup-name')
    g.changeLevel(5, 'down')
    g.changeLevel(4, 'up')
    const a = makeSaveFile(g.serialize(), meta(), new Date('2026-10-04T22:15:01.123Z'))
    const b = makeSaveFile(g.serialize(), meta(), new Date('2026-10-04T22:15:01.456Z'))
    expect(saveFileName(a)).toBe('naqbu-samas-200ft-2026-10-04T22-15-01-123Z.json')
    expect(saveFileName(a)).not.toBe(saveFileName(b))
    expect(readSaveFile(JSON.stringify(a)).ok).toBe(true)
  })

  it('keeps Selfawarewolf\'s journal across export and import, and refuses damaged entries', () => {
    const m = { ...meta(), journal: ['The station was empty.', 'She looked back.'] }
    const file = makeSaveFile(null, m, new Date())
    const back = readSaveFile(JSON.stringify(file))
    expect(back.ok && back.meta.journal).toEqual(m.journal)
    const broken = { ...file, meta: { ...m, journal: ['A line', { text: 'not a line' }] } }
    expect(readSaveFile(JSON.stringify(broken)).ok).toBe(false)
  })

  it('checks inherited shelves and flavor values, while allowing a partial family flavor record', () => {
    const g = new Game(meta())
    g.newGame('Ea')
    g.town.home.push(g.makeItem('ration'))
    const file = makeSaveFile(null, {
      ...meta(), estate: { name: 'Ea', lvl: 1, gold: 0, xp: 0, house: {
        town: g.town, known: ['clw'], flavors: { potion: [['clw', { name: 'Blue', color: 0x3366ff }]], scroll: [] },
      } },
    }, new Date())
    expect(readSaveFile(JSON.stringify(file)).ok).toBe(true)
    const broken = JSON.parse(JSON.stringify(file))
    broken.meta.estate.house.town.home[0] = { id: 'ration' }
    expect(readSaveFile(JSON.stringify(broken)).ok).toBe(false)
    broken.meta.estate.house.town.home = []
    broken.meta.estate.house.flavors.potion[0][1] = 'blue'
    expect(readSaveFile(JSON.stringify(broken)).ok).toBe(false)
  })

  it("refuses what isn't a save, or is damaged, with a reason, and keeps only known fields", () => {
    expect(readSaveFile('not json').ok).toBe(false)
    expect(readSaveFile('{"format":"something-else"}').ok).toBe(false)
    const good = makeSaveFile(null, meta(), new Date())
    expect(readSaveFile(JSON.stringify({ ...good, version: 99 })).ok).toBe(false)
    expect(readSaveFile(JSON.stringify({ ...good, meta: { ...good.meta, deaths: -1 } })).ok).toBe(false)
    expect(readSaveFile(JSON.stringify({ ...good, meta: { ...good.meta, estate: { name: 'x', gold: 'lots' } } })).ok).toBe(false)
    expect(readSaveFile(JSON.stringify({ ...good, run: { v: 1 } })).ok).toBe(false)
    const extra = readSaveFile(JSON.stringify({ ...good, meta: { ...good.meta, sneaky: '<script>' } }))
    expect(extra.ok && 'sneaky' in extra.meta).toBe(false)
  })

  it('Settings offers export and load as 7 and 8, which ask the host', () => {
    const g = new Game(meta())
    g.mode = 'settings'
    const lines = g.settingsLines()
    expect(lines.filter(l => l.action).map(l => l.key)).toEqual(['7', '8', 'R', 'P'])
    g.key('7')
    expect(g.events.some(e => e.t === 'saves' && e.op === 'export')).toBe(true)
    g.events.length = 0
    g.key('8')
    expect(g.events.some(e => e.t === 'saves' && e.op === 'load')).toBe(true)
  })

  it('a family record that has finished every lesson loads back', () => {
    const record = { deaths: 2, wins: 1, lastName: 'Ea', lessons: ['backup', 'home', 'obelisk', 'recall', 'spells', 'god', 'ganzir'] } as Meta
    const back = readSaveFile(JSON.stringify(makeSaveFile(null, record, new Date('2026-10-06T23:00:00Z'))))
    expect(back.ok).toBe(true)
  })
})
