import { describe, expect, it } from 'vitest'
import { Rng } from '../src/core/rng'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { Game } from '../src/game/game'
import { MAP_H, TOWN_PAIRS, generateTown, idx } from '../src/game/mapgen'
import { STELE, TELLING, buildingMenu } from '../src/game/town'
import { isSaveData } from '../src/game/persist'
import { T } from '../src/game/types'

const meta = () => ({ deaths: 0, wins: 0, lastName: '' })
const doorOf = (lv: ReturnType<typeof generateTown>, n: number) => {
  const i = lv.tiles.indexOf(T.SHOP + n)
  return i < 0 ? null : [i % lv.w, Math.floor(i / lv.w)] as const
}

describe('Eridu laid out to be used', () => {
  it('faces every door on the plaza, keeps each pair side by side, and puts the way down between', () => {
    const buildings = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({ n, sign: 'SIGN' }))
    const layouts = new Set<string>()
    for (let seed = 1; seed <= 40; seed++) {
      const lv = generateTown(new Rng(seed), [...buildings, ...(seed % 2 ? [{ n: 9, sign: 'BLACK MKT' }] : [])])
      const [sx, sy] = lv.down[0]
      layouts.add(`${sx},${sy},${doorOf(lv, 7)}`)
      for (const [a, b] of TOWN_PAIRS) {
        const [ax, ay] = doorOf(lv, a)!
        const [bx, by] = doorOf(lv, b)!
        // A pair shares a row (the same side of the plaza) and stands close together.
        expect(Math.abs(ay - by), `seed ${seed} pair ${a}-${b}`).toBeLessThanOrEqual(1)
        expect(Math.abs(ax - bx)).toBeLessThan(20)
      }
      for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const [, y] = doorOf(lv, n)!
        // Doors open onto the plaza: the square on the stairs' side of each door is open ground.
        const toward = y < sy ? 1 : -1
        expect(lv.tiles[idx(lv, doorOf(lv, n)![0], y + toward)], `seed ${seed} door ${n}`).toBe(T.FLOOR)
      }
      expect(sy).toBeGreaterThan(5)
      expect(sy).toBeLessThan(MAP_H - 6)
    }
    // Laid out afresh from each seed.
    expect(layouts.size).toBeGreaterThan(30)
  })

  it('turns the plaza lot over when the town restocks, and never moves the rest of the town for it', () => {
    const g = new Game(meta())
    g.newGame('Lot', 'lot', { inherit: false })
    const doors = () => [1, 2, 3, 4, 5, 6, 7, 8].map(n => g.lv.tiles.indexOf(T.SHOP + n))
    const before = doors()
    const seen = new Set<string | null>()
    for (let d = 1; d <= 10; d++) {
      g.changeLevel(d, 'down')
      g.changeLevel(0, 'up')
      seen.add(g.town.special)
      expect(doors()).toEqual(before)
    }
    expect(seen.size).toBeGreaterThan(1)
  })
})

describe('a victory raises the stele and tells the story again, harder', () => {
  it('cuts the victor into the stele, and the heir meets stronger monsters in a harder telling', () => {
    const m = meta()
    const g = new Game(m)
    g.classChoice = 'asipu'
    g.newGame('Ea')
    expect(g.telling).toBe(0)
    const plain = g.spawn(MONSTER_BY_ID.get('jackal')!, 1, 1, false)
    g.changeLevel(10, 'down')
    g.p.lvl = 23
    ;(g as unknown as { win(): void }).win()
    expect(g.town.victors?.map(v => [v.name, v.telling])).toEqual([['Ea', 1]])
    g.newGame('Ea II')
    expect(g.telling).toBe(1)
    expect(g.town.victors).toHaveLength(1)
    // The stele stands in the plaza, and reads the house's victors and this telling.
    const at = g.lv.tiles.indexOf(T.SHOP + STELE.n)
    expect(at).toBeGreaterThan(-1)
    g.storeN = STELE.n
    g.mode = 'store'
    const text = buildingMenu(g).lines.map(l => l.text).join(' ')
    expect(text).toContain('Ea, āšipu, level 23')
    expect(text).toContain('Tablet II')
    expect(g.msgs.some(x => x.text.includes('told again'))).toBe(true)
    // Monsters below have more hit points in this telling.
    g.changeLevel(1, 'down')
    const rolls: number[] = []
    g.rng.roll = () => 20
    const strong = g.spawn(MONSTER_BY_ID.get('jackal')!, 1, 1, false)
    rolls.push(strong.mhp)
    expect(strong.mhp).toBe(Math.round(20 * (1 + TELLING.hp)))
    expect(plain.mhp).toBeGreaterThan(0)
  })

  it('saves a town with its stele, scales only the dungeon, keeps Enki\'s images frail, and fits a long stele', () => {
    const m = meta()
    const g = new Game(m)
    g.newGame('Ea')
    g.changeLevel(10, 'down')
    ;(g as unknown as { win(): void }).win()
    g.newGame('Ea II')
    for (let i = 0; i < 4; i++) g.town.victors!.push({ name: `V${i}`, cls: 'warrior', lvl: 20, turns: 9000, telling: i + 2 })
    expect(g.telling).toBe(5)
    expect(g.lv.tiles.includes(T.SHOP + STELE.n)).toBe(true)
    expect(isSaveData(JSON.parse(JSON.stringify(g.serialize())))).toBe(true)
    // Town folk are unchanged; below, an image of Enki keeps its one hit point.
    const idiot = g.spawn(MONSTER_BY_ID.get('idiot')!, 1, 1, false)
    expect(idiot.mhp).toBeLessThanOrEqual(4)
    g.changeLevel(10, 'down')
    const image = MONSTER_BY_ID.get('enkiimage') ?? [...MONSTER_BY_ID.values()].find(d => d.flags?.includes('illusion'))
    if (image) expect(g.spawn(image, 1, 1, false).mhp).toBe(1)
    // A long stele names the latest twelve and counts the rest.
    g.changeLevel(0, 'up')
    for (let i = 0; i < 20; i++) g.town.victors!.push({ name: `Late${i}`, cls: 'asipu', lvl: 21, turns: 8000, telling: 6 })
    g.storeN = STELE.n
    g.mode = 'store'
    const lines = buildingMenu(g).lines
    expect(lines.length).toBeLessThanOrEqual(16)
    expect(lines.map(l => l.text).join(' ')).toContain('Late19')
    expect(lines[0].text).toMatch(/earlier/)
  })
})
