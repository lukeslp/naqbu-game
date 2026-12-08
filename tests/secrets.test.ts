import { describe, expect, it, vi } from 'vitest'
import { Rng } from '../src/core/rng'
import { Game } from '../src/game/game'
import { emptyLevel, idx } from '../src/game/mapgen'
import { noticeSecrets, SECRET_NOTICE_RADIUS, secretNoticeChance } from '../src/game/secrets'
import { T, type Level } from '../src/game/types'

function room(w = 13, h = 13): Level {
  const lv = emptyLevel(2, w, h)
  lv.tiles.fill(T.FLOOR)
  return lv
}

const observer = { x: 6, y: 6, lightRadius: SECRET_NOTICE_RADIUS }

describe('noticing secret doors', () => {
  it('does not carry a town wait into the next dungeon search', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.newGame('Searcher', 'town-search', { inherit: false })
    g.lv = room()
    g.lv.depth = 0
    g.p.x = g.p.y = 6
    g.updateFov()
    g.key('.')
    g.key('ArrowRight')
    expect(g.p.turns).toBe(2)

    g.changeLevel(1, 'down')
    g.lv = room()
    g.p.x = g.p.y = 6
    g.lv.lit.fill(1)
    const door = idx(g.lv, 8, 6)
    g.lv.tiles[door] = T.SECRET
    g.updateFov()
    // This roll fails ordinary adjacent discovery but succeeds when waiting carefully.
    vi.spyOn(g.rng, 'next').mockReturnValue(0.25)
    g.key('ArrowRight')
    expect(g.lv.tiles[door]).toBe(T.SECRET)
    g.key('.')
    expect(g.lv.tiles[door]).toBe(T.DOOR)
  })

  it('rapidly reduces the chance with each square of distance', () => {
    expect([1, 2, 3, 4].map(distance => secretNoticeChance(distance))).toEqual([0.16, 0.04, 0.01, 0.0025])
    for (const distance of [-1, 0, 5, NaN, Infinity]) expect(secretNoticeChance(distance)).toBe(0)
  })

  it('rewards careful searching and doubles the chance for Šamaš at every distance', () => {
    for (let distance = 1; distance <= SECRET_NOTICE_RADIUS; distance++) {
      const ordinary = secretNoticeChance(distance)
      expect(secretNoticeChance(distance, true)).toBeGreaterThan(ordinary)
      expect(secretNoticeChance(distance, false, 'samas')).toBe(ordinary * 2)
      expect(secretNoticeChance(distance, false, 'suen')).toBe(ordinary)
      expect(secretNoticeChance(distance, true, 'samas')).toBe(secretNoticeChance(distance, true) * 2)
    }
    expect(secretNoticeChance(1, true)).toBe(0.4)
    expect(secretNoticeChance(1, true, 'samas')).toBe(0.8)
  })

  it('can notice a door several squares away without touching or changing it', () => {
    const lv = room()
    lv.tiles[idx(lv, 9, 6)] = T.SECRET
    const chance = vi.fn(() => true)
    expect(noticeSecrets(lv, observer, { chance })).toEqual([[9, 6]])
    expect(chance).toHaveBeenCalledExactlyOnceWith(0.01)
    expect(lv.tiles[idx(lv, 9, 6)]).toBe(T.SECRET)
    expect(lv.seen.every(value => value === 0)).toBe(true)
  })

  it.each([T.WALL, T.PERM, T.DOOR, T.SECRET])('does not notice a door through opaque tile %i', barrier => {
    const lv = room()
    lv.tiles[idx(lv, 8, 6)] = barrier
    lv.tiles[idx(lv, 9, 6)] = T.SECRET
    const found = noticeSecrets(lv, observer, { chance: () => true })
    expect(found).not.toContainEqual([9, 6])
    expect(found).toEqual(barrier === T.SECRET ? [[8, 6]] : [])
  })

  it('does not use map memory to reveal an unlit door outside the light', () => {
    const lv = room()
    const door = idx(lv, 9, 6)
    lv.tiles[door] = T.SECRET
    lv.seen[door] = 1
    const chance = vi.fn(() => true)
    expect(noticeSecrets(lv, { ...observer, lightRadius: 1 }, { chance })).toEqual([])
    expect(chance).not.toHaveBeenCalled()
    lv.lit[door] = 1
    expect(noticeSecrets(lv, { ...observer, lightRadius: 1 }, { chance })).toEqual([[9, 6]])
  })

  it('counts diagonal squares like movement and stops at four squares even in bright rooms', () => {
    const lv = room()
    lv.tiles[idx(lv, 10, 10)] = T.SECRET
    lv.tiles[idx(lv, 11, 6)] = T.SECRET
    lv.lit.fill(1)
    const chance = vi.fn(() => true)
    expect(noticeSecrets(lv, { ...observer, lightRadius: 30 }, { chance })).toEqual([[10, 10]])
    expect(chance).toHaveBeenCalledExactlyOnceWith(0.0025)
  })

  it('keeps searches at the map edge in bounds and rejects an invalid origin', () => {
    const lv = room(3, 3)
    lv.tiles[idx(lv, 2, 0)] = T.SECRET
    const chance = vi.fn(() => true)
    expect(noticeSecrets(lv, { x: 0, y: 0, lightRadius: 4 }, { chance })).toEqual([[2, 0]])
    chance.mockClear()
    for (const [x, y] of [[-1, 0], [3, 0], [0, 3], [0, -1], [0.5, 0], [NaN, 0]]) {
      expect(noticeSecrets(lv, { x, y, lightRadius: 4 }, { chance })).toEqual([])
    }
    expect(chance).not.toHaveBeenCalled()
  })

  it('passes the careful, god-enhanced chance to the run RNG and respects a failed roll', () => {
    const lv = room()
    lv.tiles[idx(lv, 7, 6)] = T.SECRET
    const chance = vi.fn(() => false)
    expect(noticeSecrets(lv, { ...observer, searching: true, god: 'samas' }, { chance })).toEqual([])
    expect(chance).toHaveBeenCalledExactlyOnceWith(0.8)
  })

  it('replays discoveries from the same seed and never discovers an already revealed door again', () => {
    const replay = () => {
      const lv = room()
      for (const [x, y] of [[7, 6], [6, 8], [3, 6], [6, 2]]) lv.tiles[idx(lv, x, y)] = T.SECRET
      const rng = new Rng(47)
      const discoveries: { turn: number; doors: [number, number][] }[] = []
      for (let turn = 0; turn < 200; turn++) {
        const doors = noticeSecrets(lv, { ...observer, searching: true, god: 'samas' }, rng)
        for (const [x, y] of doors) lv.tiles[idx(lv, x, y)] = T.DOOR
        if (doors.length) discoveries.push({ turn, doors })
      }
      const state = rng.state
      expect(noticeSecrets(lv, observer, rng)).toEqual([])
      expect(rng.state).toBe(state)
      return discoveries
    }
    const first = replay()
    expect(first).toEqual(replay())
    const doors = first.flatMap(discovery => discovery.doors.map(door => door.join(',')))
    expect(doors).toHaveLength(4)
    expect(new Set(doors).size).toBe(4)
  })
})
