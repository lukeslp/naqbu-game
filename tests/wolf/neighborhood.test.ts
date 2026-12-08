import '../../src/game/packs/apply'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src/game/game'
import { T } from '../../src/game/types'
import { distanceMap, idx, tileAt } from '../../src/game/mapgen'
import { isSaveData } from '../../src/game/persist'
import { encounterDef } from '../../src/game/encounters'
import { WOLF_ENCOUNTERS, WOLF_HOME } from '../../src/game/packs/wolf/neighborhood'
import { screenReaderPage } from '../../src/screenReader'
import { quickName, drawGame } from '../../src/game/view'
import { Term, CHARSET } from '../../src/core/term'
import { describeItem, buildingMenu } from '../../src/game/town'
import { MONSTER_BY_ID } from '../../src/game/data/monsters'
import { itemShape } from '../../src/anim/item-shapes'
import { SHAPES, shapePoints } from '../../src/anim/shapes'
import { ITEMS } from '../../src/game/data/items'

const start = (seed = 'alder-review') => {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Alex', seed)
  g.key('Tab')
  return g
}
const approach = (g: Game, id: string) => {
  const spot = g.lv.interactions!.find(s => s.id === id)!
  g.p.x = spot.x + 1; g.p.y = spot.y
  g.mode = 'play'; g.updateFov()
  g.click(g.cellX(spot.x), g.cellY(spot.y))
}

describe('Alder Street and its conversations', () => {
  it('starts at the apartment; every door and encounter is reachable without entering another shop', () => {
    for (const seed of ['first', 'second', 'third', 'fourth', 'fifth']) {
      const g = start(seed)
      expect([g.p.x, g.p.y]).toEqual(WOLF_HOME)
      expect(g.lv.monsters).toHaveLength(0)
      expect(g.lv.layout).toBe('alder-1')
      const targets = [...g.lv.interactions!, ...g.lv.down.map(([x, y]) => ({ x, y }))]
      for (let y = 0; y < g.lv.h; y++) for (let x = 0; x < g.lv.w; x++) if (tileAt(g.lv, x, y) >= T.SHOP) targets.push({ x, y })
      for (const target of targets) {
        const distances = distanceMap(g.lv, target.x, target.y, (x, y) => x === target.x && y === target.y || tileAt(g.lv, x, y) < T.SHOP && !g.encounterAt(x, y))
        expect(distances[idx(g.lv, g.p.x, g.p.y)], `${seed}: ${target.x},${target.y}`).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it('travel passes residents unless they are its destination; a deliberate approach opens choices', () => {
    const g = start()
    g.click(g.cellX(6), g.cellY(8))
    for (let i = 0; i < 40 && g.auto; i++) g.autoStep()
    expect(g.mode).toBe('play')
    expect([g.p.x, g.p.y]).toEqual([6, 8])
    g.click(g.cellX(7), g.cellY(8))
    expect(g.mode).toBe('encounter')
    expect(screenReaderPage(g, true)?.actions.map(a => a.label)).toContain('Ask about Nora')
    const before = { turns: g.p.turns, cash: g.p.gold, xp: g.p.xp, kills: g.p.kills }
    g.events = []
    g.key('1')
    expect(g.encounterPage().paragraphs.join(' ')).toContain('asked someone to help')
    expect(g.encounterPage().status).toBe('Added to journal.')
    expect(g.events).toContainEqual({ t: 'meta' })
    const count = g.meta.journal!.length
    g.key('Backspace'); g.key('1')
    expect(g.meta.journal).toHaveLength(count)
    expect(g.encounterPage().status).toBe('Already in your journal.')
    g.key('Escape')
    expect(g.mode).toBe('play')
    expect(g.encounterAt(7, 8)?.id).toBe('okafor')
    expect({ turns: g.p.turns, cash: g.p.gold, xp: g.p.xp, kills: g.p.kills }).toEqual(before)
    expect(g.nearestTarget()).toBeUndefined()
  })

  it('keeps direct quotations and facts stable at all five moods', () => {
    const g = start()
    for (const mood of [1, 2, 3, 4, 5]) {
      g.p.mood!.mood = mood
      approach(g, 'okafor'); g.key('1')
      expect(g.encounterPage().paragraphs).toEqual(WOLF_ENCOUNTERS.okafor.choices[0].reply)
      expect(g.encounterPage().title).toBe('Mrs. Okafor')
    }
    expect(g.meta.journal!.filter(s => s === WOLF_ENCOUNTERS.okafor.choices[0].fact)).toHaveLength(1)
  })

  it('keeps a saved street and migrates an old town without losing belongings or progress', () => {
    const g = start()
    approach(g, 'okafor'); g.key('1'); g.key('Escape')
    const save = structuredClone(g.serialize())
    expect(isSaveData(save)).toBe(true)
    const restored = start('other')
    restored.restore(save)
    expect(restored.lv.interactions).toEqual(g.lv.interactions)
    const old = structuredClone(save)
    delete old.lv.layout; delete old.lv.interactions
    old.lv.items.push({ ...g.makeItem('dagger'), x: 3, y: 3 })
    expect(isSaveData(old)).toBe(true)
    restored.restore(old)
    expect(restored.p.inv).toEqual(old.p.inv)
    expect(restored.p.gold).toBe(old.p.gold)
    expect(restored.p.turns).toBe(old.p.turns)
    expect(restored.town).toEqual(old.town)
    expect(restored.lv.items).toHaveLength(old.lv.items.length)
    expect(restored.lv.items.every(it => tileAt(restored.lv, it.x, it.y) === T.FLOOR)).toBe(true)
    expect(restored.lv.monsters).toHaveLength(0)
    const broken = structuredClone(save)
    broken.lv.interactions![0].x = -1
    expect(isSaveData(broken)).toBe(false)
  })

  it('places an accessible story encounter at each route stop and peaceful residents on return', () => {
    const g = start()
    for (let depth = 1; depth <= 9; depth++) {
      g.changeLevel(depth, 'down')
      const spots = g.lv.interactions!
      expect(spots, String(depth)).toHaveLength(1)
      const spot = spots[0]
      expect(encounterDef(spot.id)).toBeDefined()
      expect(tileAt(g.lv, spot.x, spot.y)).toBe(T.FLOOR)
      expect(g.lv.monsters.some(m => m.x === spot.x && m.y === spot.y)).toBe(false)
      expect(distanceMap(g.lv, g.p.x, g.p.y)[idx(g.lv, spot.x, spot.y)]).toBeGreaterThan(0)
    }
    g.changeLevel(0, 'up')
    expect(g.lv.monsters).toHaveLength(0)
    expect(g.lv.interactions).toHaveLength(8)
  })

  it('keeps the journal open for scrolling and records an observation first missed while Racing', () => {
    const g = start()
    g.p.mood!.mood = 5
    g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 1, g.p.y, false)
    g.updateFov()
    const sightings = g as unknown as { checkSightings(): void }
    sightings.checkSightings()
    expect(g.meta.journal?.some(s => s.startsWith('rat:'))).not.toBe(true)
    g.p.mood!.mood = 3
    sightings.checkSightings()
    expect(g.meta.journal?.some(s => s.startsWith('rat:'))).toBe(true)
    const turns = g.p.turns
    g.key('J')
    expect(g.mode).toBe('journal')
    expect(g.auto).toBeNull()
    expect(g.p.turns).toBe(turns)
    for (const key of ['ArrowDown', 'PageDown', ' ', 'End']) { g.key(key); expect(g.mode).toBe('journal') }
    expect(screenReaderPage(g, true)?.status).toMatch(/entries?$/)
    expect(screenReaderPage(g, true)?.list).toEqual(g.meta.journal)
    g.key('Escape'); expect(g.mode).toBe('play')
  })

  it('resolves mood text before compacting names and uses modern money, supplies and objects', () => {
    const g = start()
    for (const mood of [1, 2, 3, 4, 5]) {
      g.p.mood!.mood = mood
      for (const it of [...g.p.inv, g.p.weapon!, g.p.armor!, g.p.light!]) {
        expect(quickName(g, it)).not.toMatch(/[{}]/)
        expect(describeItem(g, it).join(' ')).not.toMatch(/gold|Food:|a Sage|iron shots/)
      }
      const term = new Term(); drawGame(term, g, 0)
      const text = [...term.glyph].map(i => CHARSET[i]).join('')
      expect(text).not.toMatch(/\{mood|BLADE\}/)
      expect(text).toContain('CASH')
    }
    g.storeN = 8
    expect(buildingMenu(g).lines.map(l => l.text).join(' ')).not.toMatch(/gold|Gold|vault/)
    for (const def of ITEMS.filter(d => ['weapon', 'armor', 'light', 'launcher', 'wand'].includes(d.kind))) {
      const shape = itemShape(def)!
      expect(shape).toMatch(/^city-/)
      expect(SHAPES[shape]).toBeDefined()
      expect(shapePoints(shape).length).toBeGreaterThan(0)
    }
  })
})
