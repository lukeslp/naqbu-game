import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMobStyles } from '../src/anim/mobstyles'
import { SPELLBOOK } from '../src/anim/spells-book'
import { COLS, F, Term, glyphIndex } from '../src/core/term'
import { SPELLS } from '../src/game/data/classes'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { Game } from '../src/game/game'
import { describeSpot } from '../src/game/look'
import { emptyLevel, idx } from '../src/game/mapgen'
import { isSaveData } from '../src/game/persist'
import { T } from '../src/game/types'

function town(depth = 0) {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Dog friend', 'town-dogs')
  g.lv = emptyLevel(depth, 14, 12)
  g.lv.tiles.fill(T.FLOOR)
  g.lv.seen.fill(1)
  g.p.x = 5
  g.p.y = 5
  g.p.maxDepth = depth
  g.visible = new Uint8Array(g.lv.tiles.length)
  // Whatever the starting town showed is gone with it (a restored game would announce it afresh).
  g.seenTypes.clear()
  const dog = g.spawn(MONSTER_BY_ID.get('dog')!, 6, 5, true)
  g.updateFov()
  g.events.length = 0
  g.msgs.length = 0
  return { g, dog }
}

afterEach(() => vi.restoreAllMocks())

describe('befriending town dogs', () => {
  it('a bump tames the dog without a weapon hit, death, reward or player injury', () => {
    const { g, dog } = town()
    const hp = g.p.hp
    const turn = g.p.turns
    g.key('ArrowRight')
    expect(dog.tamed).toBe(true)
    expect(dog.hp).toBe(dog.mhp)
    expect(g.lv.monsters).toContain(dog)
    expect(g.p.hp).toBe(hp)
    expect(g.p.turns).toBe(turn + 1)
    expect([g.p.x, g.p.y, dog.x, dog.y]).toEqual([5, 5, 6, 5])
    expect([g.p.kills, g.p.xp]).toEqual([0, 0])
    expect(g.events.some(e => e.t === 'hit' || e.t === 'kill')).toBe(false)
    expect(g.events.some(e => e.t === 'sound' && ['hit', 'kill'].includes(e.id))).toBe(false)
    expect(g.msgs.some(m => /friend|wags/.test(m.text))).toBe(true)
  })

  it.each([[1, 0], [1, 1], [-1, -1]])('nudges a tame dog ahead in direction %s,%s and lets it stay there for the turn', (dx, dy) => {
    const { g, dog } = town()
    dog.x = g.p.x + dx
    dog.y = g.p.y + dy
    g.damageMonster(dog, 100)
    const key = dx === -1 ? '7' : dy === 1 ? '3' : 'ArrowRight'
    g.key(key)
    expect([g.p.x, g.p.y, dog.x, dog.y]).toEqual([5 + dx, 5 + dy, 5 + dx * 2, 5 + dy * 2])
    expect(g.lv.monsters).toContain(dog)
    expect(g.p.kills).toBe(0)
  })

  it.each([T.WALL, T.DOWN, T.UP, T.SHOP, T.SHRINE])('swaps only when the square ahead is blocked or reserved (%s)', tile => {
    const { g, dog } = town()
    g.damageMonster(dog, 100)
    g.lv.tiles[idx(g.lv, 7, 5)] = tile
    expect(g.move(1, 0)).toBe(true)
    expect([g.p.x, g.p.y, dog.x, dog.y]).toEqual([6, 5, 5, 5])
  })

  it('does not nudge one dog into another or swap it onto stairs', () => {
    const { g, dog } = town()
    const second = g.spawn(MONSTER_BY_ID.get('dog')!, 7, 5, true)
    g.damageMonster(dog, 100)
    g.lv.tiles[idx(g.lv, 5, 5)] = T.DOWN
    expect(g.move(1, 0)).toBe(true)
    expect([g.p.x, g.p.y]).toEqual([6, 5])
    expect([second.x, second.y]).toEqual([7, 5])
    expect([dog.x, dog.y]).not.toEqual([5, 5])
    expect(g.lv.tiles[idx(g.lv, dog.x, dog.y)]).toBe(T.FLOOR)
    expect(new Set([dog, second, g.p].map(p => `${p.x},${p.y}`)).size).toBe(3)
  })

  it('keeps the hero and dog in place when there is no safe square to yield into', () => {
    const { g, dog } = town()
    g.damageMonster(dog, 100)
    g.lv.tiles.fill(T.WALL)
    g.lv.tiles[idx(g.lv, dog.x, dog.y)] = T.FLOOR
    g.lv.tiles[idx(g.lv, g.p.x, g.p.y)] = T.DOWN
    expect(g.move(1, 0)).toBe(false)
    expect([g.p.x, g.p.y, dog.x, dog.y]).toEqual([5, 5, 6, 5])
  })

  it('uses D for an untamed dog and d for a friend, without changing other dogs', () => {
    const { g, dog } = town()
    const second = g.spawn(dog.def, 7, 5, true)
    expect(g.monsterGlyph(dog)).toBe('D')
    g.damageMonster(dog, 100)
    expect(g.monsterGlyph(dog)).toBe('d')
    expect(g.monsterGlyph(second)).toBe('D')
    expect(dog.def.glyph).toBe('D')
    expect(g.presentation().movers.find(m => m.x === g.cellX(dog.x) && m.y === g.cellY(dog.y))?.glyph).toBe('d')
  })

  it('celebrates becoming friends once, without spending gameplay randomness', () => {
    const { g, dog } = town()
    const rng = g.rng.state
    g.damageMonster(dog, 100)
    g.damageMonster(dog, 100)
    g.killMonster(dog)
    expect(g.events.filter(e => e.t === 'spell' && e.spell === 'New friend')).toEqual([
      { t: 'spell', spell: 'New friend', x: 6, y: 5 },
    ])
    expect(g.rng.state).toBe(rng)
  })

  it('damage and even a direct kill request leave a living friend without death events or loot', () => {
    const { g, dog } = town()
    const rng = g.rng.state
    g.damageMonster(dog, 9999)
    g.killMonster(dog)
    g.killMonster(dog, true)
    expect(dog.tamed).toBe(true)
    expect(dog.hp).toBeGreaterThan(0)
    expect(g.lv.monsters).toEqual([dog])
    expect(g.lv.items).toEqual([])
    expect([g.p.kills, g.p.xp]).toEqual([0, 0])
    expect(g.events.some(e => e.t === 'kill' || e.t === 'sound' && e.id === 'kill')).toBe(false)
    expect(g.msgs.some(m => /slain|yelps|dies/.test(m.text))).toBe(false)
    expect(g.rng.state).toBe(rng)
  })

  it.each(['launcher', 'wand', 'spell'] as const)('%s damage befriends a dog instead of killing it', attack => {
    const { g, dog } = town()
    dog.hp = 1
    if (attack === 'launcher') {
      vi.spyOn(g.rng, 'chance').mockReturnValue(true)
      const ammo = g.ammoFor(g.p.ranged!)!
      const qty = ammo.qty
      g.shoot(g.p.ranged!, 1, 0)
      expect(ammo.qty).toBe(qty - 1)
    } else if (attack === 'wand') {
      const wand = g.makeItem('wmissile')
      g.p.inv.push(wand)
      const charges = wand.charges
      g.zap(wand, 1, 0)
      expect(wand.charges).toBe(charges - 1)
    } else {
      g.p.sp = g.p.msp = 20
      const spell = SPELLS.find(s => s.id === 'fire')!
      g.incant(spell, 1, 0)
      expect(g.p.sp).toBe(20 - spell.cost)
    }
    expect(dog.tamed).toBe(true)
    expect(dog.hp).toBeGreaterThan(0)
    expect(g.lv.monsters).toContain(dog)
    expect([g.p.kills, g.p.xp]).toEqual([0, 0])
    expect(g.events.some(e => e.t === 'hit' || e.t === 'kill')).toBe(false)
  })

  it.each(['marduk', 'maqlu', 'banish', 'udug'])('%s also befriends every dog it catches', id => {
    const { g, dog } = town()
    const second = g.spawn(MONSTER_BY_ID.get('dog')!, 7, 6, true)
    g.p.sp = g.p.msp = 100
    g.updateFov()
    g.incant(SPELLS.find(s => s.id === id)!, 1, 0)
    expect(dog.tamed).toBe(true)
    if (id !== 'marduk') expect(second.tamed).toBe(true)
    expect(g.lv.monsters).toEqual([dog, second])
    expect([g.p.kills, g.p.xp]).toEqual([0, 0])
    expect(g.events.some(e => e.t === 'hit' || e.t === 'kill')).toBe(false)
  })

  it('ignores a tame dog for nearest targeting and rest interruptions', () => {
    const { g, dog } = town()
    g.damageMonster(dog, 100)
    const rat = g.spawn(MONSTER_BY_ID.get('rat')!, 5, 7, true)
    g.updateFov()
    expect(g.nearestTarget()).toBe(rat)
    g.lv.monsters = [dog]
    expect(g.nearestTarget()).toBeUndefined()
    dog.confused = 20
    g.visibleMons.clear()
    g.p.hp = 1
    const hp = g.p.hp
    g.key('R')
    const turn = g.p.turns
    g.autoStep()
    expect(g.p.turns).toBe(turn + 8)
    expect(g.p.hp).toBeGreaterThanOrEqual(hp)
    expect(g.auto?.kind).toBe('rest')
  })

  it('travels through a tame dog in a one-square corridor', () => {
    const { g, dog } = town()
    g.lv.tiles.fill(T.WALL)
    for (let x = 4; x <= 9; x++) g.lv.tiles[idx(g.lv, x, 5)] = T.FLOOR
    g.damageMonster(dog, 100)
    dog.held = 50
    g.updateFov()
    g.visibleMons.clear()
    g.auto = { kind: 'travel', dx: 0, dy: 0, tx: 8, ty: 5, steps: 0 }
    for (let i = 0; i < 5 && g.auto; i++) g.autoStep()
    expect([g.p.x, g.p.y]).toEqual([8, 5])
    expect(g.p.kills).toBe(0)
  })

  it('shows a friendly description and preserves taming through old-compatible town saves', () => {
    const { g, dog } = town()
    g.damageMonster(dog, 100)
    expect(describeSpot(g, dog.x, dog.y).paragraphs.join(' ')).toMatch(/Friendly.*Follows.*nudge/)
    const save = JSON.parse(JSON.stringify(g.serialize()))
    expect(isSaveData(save)).toBe(true)
    const restored = new Game({ deaths: 0, wins: 0, lastName: '' })
    restored.restore(save)
    expect(restored.lv.monsters[0].tamed).toBe(true)
    expect(restored.isTameDog(restored.lv.monsters[0])).toBe(true)
    expect(restored.monsterGlyph(restored.lv.monsters[0])).toBe('d')
    delete save.lv.monsters[0].tamed
    expect(isSaveData(save)).toBe(true)
    restored.restore(save)
    expect(restored.lv.monsters[0].tamed).toBeUndefined()
    for (const invalid of ['yes', 1, null, {}]) {
      save.lv.monsters[0].tamed = invalid
      expect(isSaveData(save)).toBe(false)
    }
  })

  it('leaves a befriended dog in town when the hero goes downstairs', () => {
    const { g, dog } = town()
    g.damageMonster(dog, 100)
    g.changeLevel(1, 'down')
    expect(g.lv.monsters).not.toContain(dog)
    expect(g.lv.monsters.some(m => m.tamed || m.def.id === 'dog')).toBe(false)
  })

  it('follows around a wall with pauses and varying distance, without entering reserved squares', () => {
    const { g, dog } = town()
    g.p.x = 11
    for (let y = 0; y <= 8; y++) g.lv.tiles[idx(g.lv, 8, y)] = T.WALL
    for (const [x, y, tile] of [[9, 9, T.SHOP], [10, 9, T.DOWN], [12, 6, T.SHRINE]]) g.lv.tiles[idx(g.lv, x, y)] = tile
    g.damageMonster(dog, 100)
    const positions: string[] = []
    const distances: number[] = []
    for (let turn = 0; turn < 50; turn++) {
      g.key('.')
      positions.push(`${dog.x},${dog.y}`)
      distances.push(Math.max(Math.abs(dog.x - g.p.x), Math.abs(dog.y - g.p.y)))
      expect(g.lv.tiles[idx(g.lv, dog.x, dog.y)]).toBe(T.FLOOR)
      expect([dog.x, dog.y]).not.toEqual([g.p.x, g.p.y])
    }
    expect(dog.x).toBeGreaterThan(8)
    expect(distances.at(-1)).toBeLessThanOrEqual(5)
    expect(new Set(positions).size).toBeGreaterThan(5)
    expect(new Set(distances.slice(25)).size).toBeGreaterThan(1)
    expect(positions.some((position, i) => i > 0 && position === positions[i - 1])).toBe(true)
  })

  it('resumes the same seeded following after a town save is restored', () => {
    const { g, dog } = town()
    g.damageMonster(dog, 100)
    g.p.x = 11
    const restored = new Game({ deaths: 0, wins: 0, lastName: '' })
    restored.restore(JSON.parse(JSON.stringify(g.serialize())))
    for (let turn = 0; turn < 20; turn++) {
      g.key('.')
      restored.key('.')
      const friend = restored.lv.monsters[0]
      expect([friend.x, friend.y, friend.energy]).toEqual([dog.x, dog.y, dog.energy])
      expect(restored.rng.state).toBe(g.rng.state)
    }
  })

  it('does not turn dungeon jackals or an out-of-town dog into tame animals', () => {
    const { g, dog } = town(1)
    g.damageMonster(dog, 9999)
    expect(dog.tamed).toBeUndefined()
    expect(g.lv.monsters).not.toContain(dog)
    const jackal = g.spawn(MONSTER_BY_ID.get('jackal')!, 7, 5, true)
    g.damageMonster(jackal, 9999)
    expect(jackal.tamed).toBeUndefined()
    expect(g.p.kills).toBe(2)
  })
})

describe('a dog’s friendship effects', () => {
  it('keeps pawprints when the dog changes to its friendly lowercase letter', () => {
    const { g, dog } = town()
    g.damageMonster(dog, 100)
    const fx = createMobStyles(g, { particle: () => {} })
    const frame = () => {
      const term = new Term()
      term.clear()
      for (let y = 0; y < g.lv.h; y++) for (let x = 0; x < g.lv.w; x++) term.put(g.cellX(x), g.cellY(y), '.', 0x404040, 0, F.MAP)
      term.put(g.cellX(dog.x), g.cellY(dog.y), g.monsterGlyph(dog), dog.def.color, 2.5, F.MAP)
      return term
    }
    fx.draw(frame(), 0, false)
    dog.x++
    const term = frame()
    const plain = frame()
    fx.draw(term, 1, false)
    const print = g.cellY(dog.y) * COLS + g.cellX(dog.x - 1)
    expect(term.glyph[print]).toBe(glyphIndex('.'))
    expect(term.color.slice(print * 3, print * 3 + 3)).not.toEqual(plain.color.slice(print * 3, print * 3 + 3))
    expect(term.glyph[g.cellY(dog.y) * COLS + g.cellX(dog.x)]).toBe(glyphIndex('d'))
  })

  it('finishes the small friendship bloom in a second and honors snap', () => {
    const friend = SPELLBOOK.find(s => s.label === 'New friend')!
    const term = new Term()
    term.fill(0, 0, 20, 20, '.', 0x404040, F.MAP)
    const fx = friend.make({ cx: 10, cy: 10 })
    expect(fx.draw(term, 0.4, false)).toBe(true)
    expect(fx.draw(term, 1, false)).toBe(false)
    const skip = friend.make({ cx: 10, cy: 10 })
    skip.snap()
    expect(skip.draw(term, 0.1, false)).toBe(false)
  })
})
