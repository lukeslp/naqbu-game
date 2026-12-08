import { describe, expect, it } from 'vitest'
import { Game } from '../src/game/game'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { describeSpot, lookTargets } from '../src/game/look'
import { emptyLevel, idx } from '../src/game/mapgen'
import { T } from '../src/game/types'

function room(): Game {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Looking', 'look-tests', { inherit: false })
  g.lv = emptyLevel(1, 12, 12)
  g.lv.tiles.fill(T.FLOOR)
  g.visible = new Uint8Array(g.lv.w * g.lv.h)
  g.p.x = 5
  g.p.y = 5
  return g
}

function reveal(g: Game, x: number, y: number, tile = T.FLOOR): void {
  const i = idx(g.lv, x, y)
  g.lv.tiles[i] = tile
  g.lv.seen[i] = 1
  g.visible[i] = 1
}

describe('looking without acting', () => {
  it('preserves the run, events, messages, turns and RNG while inspecting and finding targets', () => {
    const g = room()
    reveal(g, 6, 5)
    g.lv.items.push({ ...g.makeItem('ration'), x: 6, y: 5 })
    g.spawn(MONSTER_BY_ID.get('rat')!, 6, 5, true)
    const before = JSON.stringify({ p: g.p, lv: g.lv, rng: g.rng.state, msgs: g.msgs, events: g.events, known: [...g.known] })
    for (let i = 0; i < 5; i++) {
      describeSpot(g, 6, 5)
      describeSpot(g, g.p.x, g.p.y)
      lookTargets(g)
    }
    expect(JSON.stringify({ p: g.p, lv: g.lv, rng: g.rng.state, msgs: g.msgs, events: g.events, known: [...g.known] })).toBe(before)
  })

  it('describes secrets as ordinary walls and never names unexplored terrain or contents', () => {
    const g = room()
    reveal(g, 6, 5, T.SECRET)
    reveal(g, 7, 5, T.WALL)
    expect(describeSpot(g, 6, 5)).toEqual(describeSpot(g, 7, 5))
    g.lv.items.push({ ...g.makeItem('recall'), x: 8, y: 5 })
    g.lv.tiles[idx(g.lv, 8, 5)] = T.SHRINE
    expect(describeSpot(g, 8, 5).title).toBe('Unexplored')
    expect(lookTargets(g)).toEqual([])
  })

  it('remembers terrain without revealing current items, monsters or shrine state in darkness', () => {
    const g = room()
    reveal(g, 7, 5, T.SHRINE)
    g.visible[idx(g.lv, 7, 5)] = 0
    g.lv.shrines = [{ x: 7, y: 5, god: 'an', used: true }]
    g.lv.items.push({ ...g.makeItem('ration'), x: 7, y: 5 })
    g.spawn(MONSTER_BY_ID.get('rat')!, 7, 5, true)
    expect(describeSpot(g, 7, 5)).toEqual({ title: 'Shrine', paragraphs: ['Remembered terrain. You cannot see what is here now.'] })
    expect(lookTargets(g)).toEqual([])
  })

  it.each(['clw', 'recall'])('keeps unknown %s names and prices private until identified', id => {
    const g = room()
    reveal(g, 6, 5)
    const item = { ...g.makeItem(id), x: 6, y: 5 }
    g.known.delete(id)
    g.lv.items.push(item)
    const unknown = describeSpot(g, 6, 5)
    expect(unknown.title).toBe(g.itemName(item))
    expect(unknown.paragraphs).toEqual([`You do not know what this ${item.kind} does yet.`])
    g.known.add(id)
    const known = describeSpot(g, 6, 5)
    expect(known.title).toBe(g.itemName(item))
    expect(known.title).not.toBe(unknown.title)
    expect(known.paragraphs.length).toBeGreaterThan(1)
  })

  it('names sensed monsters without revealing the terrain or items around them', () => {
    const g = room()
    g.p.god = 'suen'
    g.spawn(MONSTER_BY_ID.get('rat')!, 7, 5, true)
    g.lv.items.push({ ...g.makeItem('recall'), x: 7, y: 5 })
    g.lv.tiles[idx(g.lv, 7, 5)] = T.SECRET
    const seen = describeSpot(g, 7, 5)
    expect(seen.title).toContain('rat')
    expect(seen.paragraphs).toContain('Sensed beyond your light.')
    expect(JSON.stringify(seen)).not.toMatch(/Wall|Scroll|Recall|secret/)
    expect(lookTargets(g)).toEqual([{ x: 7, y: 5 }])
    g.p.god = undefined
    g.detectUntil = g.p.turns + 2
    expect(describeSpot(g, 7, 5)).toEqual(seen)
  })

  it('does not tell Enki apart from his images or reveal combat statistics', () => {
    const g = room()
    reveal(g, 6, 5)
    reveal(g, 7, 5)
    g.spawn(MONSTER_BY_ID.get('enki')!, 6, 5, true)
    g.spawn(MONSTER_BY_ID.get('enki-image')!, 7, 5, true)
    const real = describeSpot(g, 6, 5)
    expect(describeSpot(g, 7, 5)).toEqual(real)
    expect(JSON.stringify(real)).not.toMatch(/30d10|3000|armor class|hit points|image of/)
  })

  it('names friendly people, visible shrines, shops, stairs and piles of gold', () => {
    const g = room()
    reveal(g, 6, 5)
    g.spawn(MONSTER_BY_ID.get('grateful')!, 6, 5, true)
    expect(describeSpot(g, 6, 5).paragraphs[0]).toMatch(/^Friendly/)
    reveal(g, 7, 5, T.SHRINE)
    g.lv.shrines = [{ x: 7, y: 5, god: 'an', used: false }]
    expect(describeSpot(g, 7, 5).title).toBe('Shrine of An')
    reveal(g, 8, 5, T.SHOP + 7)
    expect(describeSpot(g, 8, 5).title).toBe('Your Home')
    reveal(g, 9, 5, T.DOWN)
    expect(describeSpot(g, 9, 5).title).toBe('Stairs down')
    reveal(g, 10, 5)
    g.lv.items.push({ id: 'gold', kind: 'gold', qty: 45, hit: 0, dmg: 0, ac: 0, charges: 0, x: 10, y: 5 })
    expect(describeSpot(g, 10, 5).title).toBe('45 gold pieces')
  })

  it('deduplicates targets, sorts by distance then position, and excludes hidden/dead/self squares', () => {
    const g = room()
    for (const [x, y] of [[4, 4], [6, 4], [5, 7], [5, 5]]) reveal(g, x, y, T.DOWN)
    g.lv.items.push({ ...g.makeItem('ration'), x: 4, y: 4 })
    g.spawn(MONSTER_BY_ID.get('rat')!, 4, 4, true)
    g.spawn(MONSTER_BY_ID.get('rat')!, 7, 7, true).hp = 0
    g.lv.items.push({ ...g.makeItem('ration'), x: 8, y: 8 })
    expect(lookTargets(g)).toEqual([{ x: 4, y: 4 }, { x: 6, y: 4 }, { x: 5, y: 7 }])
    g.lv.items.reverse()
    g.lv.monsters.reverse()
    expect(lookTargets(g)).toEqual([{ x: 4, y: 4 }, { x: 6, y: 4 }, { x: 5, y: 7 }])
  })

  it.each([[-1, 0], [12, 5], [5, 12], [1.5, 5], [NaN, 5], [Infinity, 0]])('rejects coordinates %s,%s outside valid cells', (x, y) => {
    expect(describeSpot(room(), x, y).title).toBe('Beyond the map')
  })
})
