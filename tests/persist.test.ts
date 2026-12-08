import { describe, expect, it } from 'vitest'
import { Game } from '../src/game/game'
import { isSaveData } from '../src/game/persist'

const fresh = () => new Game({ deaths: 0, wins: 0, lastName: '' })

describe('save and load', () => {
  it('round-trips a run in progress through JSON', () => {
    const g = fresh()
    g.newGame('Saver')
    g.changeLevel(3, 'down')
    // A level-1 hero at 150 ft can die while waiting; keep the fixture alive and in play.
    g.p.mhp = g.p.hp = 9999
    for (let i = 0; i < 20; i++) g.key('.')
    expect(g.mode).toBe('play')
    g.p.gold = 777
    const json = JSON.stringify(g.serialize())
    const data = JSON.parse(json)
    expect(isSaveData(data)).toBe(true)
    expect(data.summary).toContain('Saver')
    expect(data.summary).toContain('150 ft')

    const h = fresh()
    h.restore(data)
    expect(h.mode).toBe('play')
    expect(h.depth).toBe(3)
    expect(h.p.name).toBe('Saver')
    expect(h.p.gold).toBe(777)
    expect(h.p.x).toBe(g.p.x)
    expect(h.p.y).toBe(g.p.y)
    expect(Array.from(h.lv.tiles)).toEqual(Array.from(g.lv.tiles))
    expect(Array.from(h.lv.room)).toEqual(Array.from(g.lv.room))
    expect(h.lv.monsters.length).toBe(g.lv.monsters.length)
    expect(h.lv.monsters.every(m => typeof m.def.name === 'string')).toBe(true)
    expect(h.flavors.potion.size).toBe(g.flavors.potion.size)
    // Same RNG state: the next random draw matches.
    expect(h.rng.next()).toBe(g.rng.next())
    // The restored game keeps playing.
    for (let i = 0; i < 30; i++) h.key('.')
    expect(h.p.turns).toBeGreaterThan(g.p.turns)
  })

  it('offers continue on the title screen when a save exists', () => {
    const g = fresh()
    g.savedSummary = 'Saver · level 1 Warrior · the town'
    g.key('x')
    expect(g.mode).toBe('title')
    g.key('c')
    expect(g.events.some(e => e.t === 'load')).toBe(true)
    g.key('n')
    // A new game would replace the saved hero: it asks, and Yes goes on to making a character.
    expect(g.mode).toBe('saves')
    g.key('y')
    expect(g.mode).toBe('name')
  })

  it('Ctrl+S asks the host to save and Ctrl+X saves and quits', () => {
    const g = fresh()
    g.newGame('Q')
    g.events.length = 0
    g.key('s', false, true)
    expect(g.events.some(e => e.t === 'save')).toBe(true)
    expect(g.mode).toBe('play')
    g.key('x', false, true)
    expect(g.events.filter(e => e.t === 'save').length).toBe(2)
    expect(g.mode).toBe('title')
  })

  it('rejects malformed saves', () => {
    expect(isSaveData(null)).toBe(false)
    expect(isSaveData({ v: 999 })).toBe(false)
  })

  it('keeps a hold through a save, and an older save without one still plays', () => {
    const g = fresh()
    g.newGame('Held')
    g.changeLevel(3, 'down')
    g.p.mhp = g.p.hp = 9999
    expect(g.lv.monsters.length).toBeGreaterThan(0)
    const held = g.lv.monsters[0]
    held.held = 4
    const data = JSON.parse(JSON.stringify(g.serialize()))
    const h = fresh()
    h.restore(data)
    expect(h.lv.monsters.find(m => m.uid === held.uid)?.held).toBe(4)
    for (const mon of data.lv.monsters) delete mon.held
    const old = fresh()
    old.restore(data)
    expect(old.lv.monsters.every(m => m.held === undefined)).toBe(true)
    old.p.mhp = old.p.hp = 9999
    old.key('.')
    expect(old.mode).toBe('play')
  })
})
