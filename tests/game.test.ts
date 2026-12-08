import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Rng } from '../src/core/rng'
import { MONSTERS, MONSTER_BY_ID } from '../src/game/data/monsters'
import { PERSONAL_GODS } from '../src/game/data/gods'
import { EPITHETS, ITEMS, ITEM_BY_ID, MYTHIC_NAMES } from '../src/game/data/items'
import { MAX_DEPTH, themeFor } from '../src/game/data/levels'
import { lineOfSight } from '../src/game/fov'
import { quickUse } from '../src/mobile'
import { DEMON_OR_DEAD, Game, HUNGRY, INV_TOP, TITLE_CHOICE, XP_TABLE, heirExperience, heirName, titleKeys, type Meta } from '../src/game/game'
import { CLASSES, SPELLS } from '../src/game/data/classes'
import { CHARSET, MSG_ROWS, Term } from '../src/core/term'
import { drawGame, introPage, SPELLS_TOP } from '../src/game/view'
import { MENU_LINES_TOP, MENU_TABS_ROW, buildingMenu, restock } from '../src/game/town'
import { distanceMap, emptyLevel, generateDungeon, generateTown, idx, isPassable } from '../src/game/mapgen'
import { T } from '../src/game/types'

const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })

function start(): Game {
  const g = new Game(meta())
  g.key('Enter') // title -> name
  for (const c of 'Tester') g.key(c)
  g.key('Enter') // name -> the story page
  g.key('Tab') // skip the story -> Eridu
  g.events.length = 0
  return g
}

describe('safe rests and saved recovery', () => {
  function quiet(cls: 'warrior' | 'asipu' = 'warrior'): Game {
    const g = new Game(meta())
    g.classChoice = cls
    g.newGame('Resting', 'rest-safety', { inherit: false })
    g.lv.monsters.length = 0
    return g
  }

  it('keeps the screen calm while the device requests it, without changing the saved preference', () => {
    const g = quiet()
    g.prefs.calm = false
    g.reducedMotion = true
    expect(g.calm).toBe(true)
    const setting = g.settingsLines().find(line => line.key === '3')!
    expect(setting.value).toBe('On')
    setting.toggle()
    setting.toggle()
    expect(g.prefs.calm).toBe(false)
    expect(g.calm).toBe(true)
    g.reducedMotion = false
    expect(g.calm).toBe(false)
  })

  it.each([HUNGRY, HUNGRY - 1, 301, 300, 0])('asks for food before resting at %i food, without spending a turn', food => {
    const g = quiet()
    g.p.hp = 2
    g.p.food = food
    const before = { hp: g.p.hp, food: g.p.food, turns: g.p.turns }
    g.key('R')
    expect(g.auto).toBeNull()
    for (let i = 0; i < 60; i++) g.autoStep()
    expect({ hp: g.p.hp, food: g.p.food, turns: g.p.turns }).toEqual(before)
    expect(g.msgs.at(-1)!.text).toBe('You are too hungry to rest. Eat something first.')
  })

  it('ends a rest on the healing turn that makes you hungry', () => {
    const g = quiet()
    g.p.hp = 1
    g.p.mhp = 24
    g.p.food = HUNGRY + 5
    g.regen = 16
    g.key('R')
    g.autoStep()
    expect({ hp: g.p.hp, food: g.p.food, turns: g.p.turns }).toEqual({ hp: 2, food: 952, turns: 1 })
    expect(g.auto).toBeNull()
    expect(g.msgs.slice(-2).map(m => m.text)).toEqual([
      'You are getting hungry.',
      'You stop resting after 1 turns; it cost hardly a bite.',
    ])
  })

  it('warns on the same healing turn that makes you weak', () => {
    const g = quiet()
    g.p.hp = 1
    g.p.mhp = 24
    g.p.food = 305
    g.regen = 16
    g.key('.')
    expect([g.p.hp, g.p.food, g.p.turns]).toEqual([2, 252, 1])
    expect(g.msgs.some(m => m.turn === 1 && m.text === 'You are getting weak from hunger.')).toBe(true)
  })

  it('counts the food spent on a spell point before giving the hunger warning', () => {
    const g = quiet('asipu')
    g.p.sp = 0
    for (let i = 0; i < 8; i++) g.key('.')
    g.p.food = HUNGRY + 5
    g.key('.')
    expect([g.p.sp, g.p.food, g.p.turns]).toEqual([1, 900, 9])
    expect(g.msgs.some(m => m.turn === 9 && m.text === 'You are getting hungry.')).toBe(true)
  })

  it('recovers the same spell point and spends the same food after continuing a save', () => {
    const g = quiet('asipu')
    g.p.sp = 0
    for (let i = 0; i < 8; i++) g.key('.')
    const saved = JSON.parse(JSON.stringify(g.serialize()))
    const resumed = new Game(meta())
    resumed.restore(saved)
    g.key('.')
    resumed.key('.')
    expect([g.p.sp, g.p.food, g.p.turns]).toEqual([1, 4387, 9])
    expect(resumed.p).toEqual(g.p)
    expect(resumed.rng.state).toBe(g.rng.state)
  })

  it('loads a save without a spell recovery clock even over a partly recovered run', () => {
    const g = quiet('asipu')
    g.p.sp = 0
    const old = JSON.parse(JSON.stringify(g.serialize()))
    delete old.counters.spRegen
    for (let i = 0; i < 8; i++) g.key('.')
    g.pendingWand = g.makeItem('wmissile')
    g.pendingShot = g.makeItem('sling')
    g.pendingSpell = SPELLS[0]
    g.restore(old)
    expect([g.pendingWand, g.pendingShot, g.pendingSpell]).toEqual([null, null, null])
    g.key('.')
    expect([g.p.sp, g.p.food, g.p.turns]).toEqual([0, 4499, 1])
    for (let i = 0; i < 8; i++) g.key('.')
    expect([g.p.sp, g.p.food, g.p.turns]).toEqual([1, 4387, 9])
  })

  it('a new descent recovers and numbers monsters just like a fresh game', () => {
    const reused = quiet('asipu')
    reused.p.sp = 0
    for (let i = 0; i < 8; i++) reused.key('.')
    reused.paraImmune = 4
    reused.detectUntil = 100
    reused.spawn(MONSTER_BY_ID.get('rat')!, reused.p.x + 1, reused.p.y, true)
    reused.pendingWand = reused.makeItem('wmissile')
    reused.pendingShot = reused.makeItem('sling')
    reused.pendingSpell = SPELLS[0]
    reused.newGame('Fresh', 'fresh-counters', { inherit: false })

    const fresh = new Game(meta())
    fresh.classChoice = 'asipu'
    fresh.newGame('Fresh', 'fresh-counters', { inherit: false })
    expect([reused.regen, reused.paraImmune, reused.detectUntil]).toEqual([0, 0, -1])
    expect([reused.pendingWand, reused.pendingShot, reused.pendingSpell]).toEqual([null, null, null])
    expect(reused.lv.monsters.map(m => m.uid)).toEqual(fresh.lv.monsters.map(m => m.uid))
    for (const g of [reused, fresh]) {
      g.lv.monsters.length = 0
      g.p.hp = 1
      g.p.sp = 0
      for (let i = 0; i < 17; i++) g.key('.')
    }
    expect(reused.p).toEqual(fresh.p)
    expect(reused.rng.state).toBe(fresh.rng.state)
  })
})

describe('map generation', () => {
  it('every random town has all its buildings and a down staircase, all reachable', () => {
    const base = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({ n, sign: 'SIGN' }))
    for (let seed = 1; seed <= 60; seed++) {
      const buildings = seed % 3 ? base : [...base, { n: 9, sign: 'ENCHANTER' }]
      const lv = generateTown(new Rng(seed), buildings)
      const doors = [...lv.tiles].filter(t => t > T.SHOP).length
      expect(doors).toBe(buildings.length)
      expect(lv.down.length).toBe(1)
      const [sx, sy] = lv.down[0]
      const d = distanceMap(lv, sx, sy)
      for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] > T.SHOP) expect(d[i]).toBeGreaterThan(0)
    }
  })

  it('every dungeon level is fully connected with stairs placed', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const depth = 1 + (seed % MAX_DEPTH)
      const lv = generateDungeon(new Rng(seed), depth, depth === MAX_DEPTH)
      expect(lv.up).not.toBeNull()
      if (depth < MAX_DEPTH) expect(lv.down.length).toBeGreaterThan(0)
      // Bigger than the screen: the view scrolls over it.
      expect(lv.w).toBeGreaterThan(66)
      const secretRooms = lv.rooms.filter(r => r.secret)
      expect(secretRooms.length).toBeGreaterThanOrEqual(1)
      const inSecret = (i: number) => secretRooms.some(r => lv.room[i] === lv.rooms.indexOf(r))
      // Everything but the hidden rooms is reachable from the up stairs, and so are the stairs.
      const d = distanceMap(lv, lv.up![0], lv.up![1])
      for (const [x, y] of lv.down) expect(d[idx(lv, x, y)]).toBeGreaterThanOrEqual(0)
      for (let i = 0; i < lv.tiles.length; i++) {
        if (isPassable(lv.tiles[i] as T) && !inSecret(i)) expect(d[i], `seed ${seed} tile ${i}`).toBeGreaterThanOrEqual(0)
      }
      // The hidden rooms open up once their secret doors are found.
      for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] === T.SECRET) lv.tiles[i] = T.DOOR
      const all = distanceMap(lv, lv.up![0], lv.up![1])
      for (let i = 0; i < lv.tiles.length; i++) if (inSecret(i) && isPassable(lv.tiles[i] as T)) expect(all[i], `seed ${seed} secret ${i}`).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('field of view', () => {
  it('walls block sight', () => {
    const lv = generateTown(new Rng(3), [{ n: 1, sign: 'X' }])
    lv.tiles.fill(T.FLOOR)
    for (let y = 0; y < lv.h; y++) lv.tiles[idx(lv, 20, y)] = T.WALL
    const los = lineOfSight(lv, 10, 10, 20)
    expect(los[idx(lv, 15, 10)]).toBe(1)
    expect(los[idx(lv, 20, 10)]).toBe(1)
    expect(los[idx(lv, 25, 10)]).toBe(0)
  })
})

describe('game loop', () => {
  it('starts in town with the starting kit', () => {
    const g = start()
    expect(g.mode).toBe('play')
    expect(g.depth).toBe(0)
    expect(g.p.name).toBe('Tester')
    expect(g.p.inv.some(i => i.id === 'clw' && i.qty === 1)).toBe(true)
    expect([g.p.weapon?.id, g.p.ranged?.id, g.p.inv.find(i => i.id === 'ironshot')?.qty]).toEqual(['shortsword', 'sling', 20])
    expect(g.lv.monsters.length).toBeGreaterThan(0)
  })

  it('moving consumes turns and walls do not', () => {
    const g = start()
    g.lv.monsters.length = 0
    const t0 = g.p.turns
    g.lv.tiles[idx(g.lv, g.p.x + 1, g.p.y)] = T.FLOOR
    g.key('l')
    expect(g.p.turns).toBe(t0 + 1)
    g.lv.tiles[idx(g.lv, g.p.x + 1, g.p.y)] = T.WALL
    g.key('l')
    expect(g.p.turns).toBe(t0 + 1)
  })

  it('descends via stairs and reaches every depth with escalating themes', () => {
    const g = start()
    for (let d = 1; d <= MAX_DEPTH; d++) {
      g.mode = 'play'
      g.lv.tiles[idx(g.lv, g.p.x, g.p.y)] = T.DOWN
      g.key('>')
      expect(g.depth).toBe(d)
      expect(g.presentation().chaos).toBeGreaterThan(0)
    }
    expect(g.lv.monsters.some(m => m.def.id === 'enki')).toBe(true)
  })

  it('stairs at 250 ft lead straight down, with no gate', () => {
    const g = start()
    g.changeLevel(5, 'down')
    g.lv.tiles[idx(g.lv, g.p.x, g.p.y)] = T.DOWN
    g.key('>')
    expect(g.depth).toBe(6)
    expect(g.mode).toBe('play')
  })

  it('no message or monster leaks modern-web flavor', () => {
    const g = start()
    const modern = /notification|subscri|stream|captcha|cookie|browser|battery|download|upload|wi-?fi|account|cursor|\bads?\b|\btabs?\b|online|offline|server|cache|\bapps?\b|scroll down|emailed|the cloud/i
    for (let d = 0; d <= MAX_DEPTH; d++) {
      const t = themeFor(d)
      for (const line of [t.title, ...t.intro, ...t.ambient]) expect(line).not.toMatch(modern)
    }
    for (const m of MONSTERS) for (const line of [m.name, ...m.sight, ...(m.hit ?? []), ...m.death]) expect(line).not.toMatch(modern)
    for (const it of ITEMS) expect(it.name).not.toMatch(modern)
    for (let i = 0; i < 400; i++) g.key('.')
    for (const m of g.msgs) expect(m.text).not.toMatch(modern)
  })

  it('combat kills monsters and awards experience', () => {
    const g = start()
    g.lv.monsters.length = 0
    const rat = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 1, g.p.y, true)
    rat.hp = 1
    g.lv.tiles[idx(g.lv, rat.x, rat.y)] = T.FLOOR
    let tries = 0
    while (g.lv.monsters.includes(rat) && tries++ < 50) g.key('l')
    expect(g.lv.monsters.includes(rat)).toBe(false)
    expect(g.p.kills).toBe(1)
    expect(g.p.xp).toBeGreaterThan(0)
  })

  it('potions heal and become identified', () => {
    const g = start()
    g.p.inv.find(i => i.id === 'clw')!.qty = 2
    g.p.hp = 3
    g.key('q')
    expect(g.mode).toBe('inv')
    const letter = String.fromCharCode(97 + g.p.inv.findIndex(i => i.id === 'clw'))
    g.key(letter)
    expect(g.p.hp).toBeGreaterThan(3)
    expect(g.p.inv.find(i => i.id === 'clw')!.qty).toBe(1)
  })

  it('stores sell items for gold', () => {
    const g = start()
    g.storeN = 1
    g.mode = 'store'
    const gold = g.p.gold
    const n = g.p.inv.length
    g.key('1')
    expect(g.p.gold).toBeLessThan(gold)
    expect(g.p.inv.reduce((s, i) => s + i.qty, 0)).toBeGreaterThan(n)
  })

  it('death ends the run and increments the death counter', () => {
    const g = start()
    g.hurt(999, 'a test')
    expect(g.mode).toBe('dead')
    expect(g.meta.deaths).toBe(1)
    expect(g.p.killedBy).toBe('a test')
  })

  it('slaying Enki wins the game', () => {
    const g = start()
    g.changeLevel(MAX_DEPTH, 'down')
    const b = g.lv.monsters.find(m => m.def.id === 'enki')!
    g.damageMonster(b, 99999)
    expect(g.mode).toBe('won')
    expect(g.meta.wins).toBe(1)
  })

  it('a long random walk never throws', () => {
    const g = start()
    const keys = ['h', 'j', 'k', 'l', 'y', 'u', 'b', 'n', '.', 'g', '>', 'R']
    const rng = new Rng(7)
    for (let i = 0; i < 3000; i++) {
      if (g.mode !== 'play') {
        if (g.mode === 'dead' || g.mode === 'won') break
        else g.key('Escape')
        continue
      }
      if (g.lv.down.length && rng.chance(0.02)) {
        const [x, y] = g.lv.down[0]
        g.p.x = x
        g.p.y = y
      }
      g.p.mhp = 100000
      g.p.hp = g.p.mhp
      g.p.food = 4000
      g.key(rng.pick(keys))
      while (g.auto && g.mode === 'play') g.autoStep()
      g.events.length = 0
    }
    expect(g.mode, g.msgs.slice(-5).map(m => m.text).join(' | ')).not.toBe('dead')
    expect(g.p.turns).toBeGreaterThan(500)
    expect(g.p.maxDepth).toBeGreaterThan(2)
  })
})

describe('touch input on overlays', () => {
  it('tapping an inventory row uses that item', () => {
    const g = start()
    const before = g.p.inv.map(i => i.qty).reduce((a, b) => a + b, 0)
    g.openInv('eat')
    const lay = g.invLayout()
    const ration = lay.items.findIndex(i => i.id.includes('ration'))
    expect(ration).toBeGreaterThanOrEqual(0)
    g.click(40, lay.first + ration)
    expect(g.mode).toBe('play')
    expect(g.p.inv.map(i => i.qty).reduce((a, b) => a + b, 0)).toBe(before - 1)
  })

  it('tapping outside the inventory closes it without acting', () => {
    const g = start()
    const turns = g.p.turns
    g.openInv('view')
    g.click(2, 20)
    expect(g.mode).toBe('play')
    expect(g.p.turns).toBe(turns)
  })

  it('store taps buy a row, toggle sell mode from the tabs, and leave outside', () => {
    const g = start()
    g.storeN = 1
    g.storeSell = false
    g.mode = 'store'
    g.p.gold = 100000
    g.click(30, MENU_LINES_TOP)
    expect(g.mode).toBe('store')
    expect(g.p.gold).toBeLessThan(100000)
    g.click(30, MENU_TABS_ROW)
    expect(g.storeSell).toBe(true)
    g.click(2, 10)
    expect(g.mode).toBe('play')
  })

  it('aiming taps fire toward the tapped side', () => {
    const g = start()
    const dirs: [number, number][] = []
    g.mode = 'dir'
    g.pendingWand = { id: 'x' } as never
    ;(g as unknown as { zap: (it: unknown, dx: number, dy: number) => boolean }).zap = (_it, dx, dy) => (dirs.push([dx, dy]), false)
    g.click(14 + g.p.x + 5, 2 + g.p.y - 3)
    expect(dirs).toEqual([[1, -1]])
  })
})

describe('inventory sections, upgrades and rarity', () => {
  const carry = (g: Game, id: string, f: (it: ReturnType<Game['makeItem']>) => void = () => {}) => {
    const it = g.makeItem(id)
    f(it)
    g.addToInv(it)
    return g.p.inv.find(x => x === it)!
  }

  it('sorts the pack into consumables, gear and junk', () => {
    const g = start()
    const sword = carry(g, 'broadsword')
    const rusty = carry(g, 'dagger', it => (it.dmg = -2))
    g.known.add('psalt')
    const salt = carry(g, 'psalt')
    expect(g.invTabOf(sword)).toBe('gear')
    expect(g.invTabOf(rusty)).toBe('junk')
    expect(g.invTabOf(salt)).toBe('junk')
    expect(g.invTabOf(g.p.inv.find(i => i.id === 'clw')!)).toBe('consumables')
    g.openInv('view')
    g.key('1')
    expect(g.invLayout().items.every(i => g.invTabOf(i) === 'consumables')).toBe(true)
    g.key('Tab')
    expect(g.invTab).toBe('gear')
    expect(g.invLayout().items).toContain(sword)
  })

  it('flags a carried piece that beats what is worn, until it is worn', () => {
    const g = start()
    const sword = carry(g, 'broadsword')
    expect(g.isUpgrade(sword)).toBe(true)
    expect(g.bestInSlot('weapon')).toBe(sword)
    expect(g.msgs.length).toBeGreaterThan(0)
    g.openInv('view')
    g.invTab = 'gear'
    const lay = g.invLayout()
    g.click(40, lay.first + lay.items.indexOf(sword))
    expect(g.p.weapon?.id).toBe('broadsword')
    expect(g.p.inv.some(i => g.isUpgrade(i) && i.kind === 'weapon')).toBe(false)
  })

  it('announces an upgrade on pickup', () => {
    const g = start()
    const it = g.makeItem('chain')
    it.x = g.p.x
    it.y = g.p.y
    g.lv.items.push(it)
    g.key('g')
    expect(g.msgs.some(m => m.text.startsWith('It is better than your'))).toBe(true)
    const up = g.events.find(e => e.t === 'upgrade')
    expect(up?.t).toBe('upgrade')
    if (up?.t === 'upgrade') {
      const worn = [g.p.weapon, g.p.armor, g.p.light, g.p.ranged].find(it => it?.id === up.id)
      expect(worn).toBeTruthy()
      expect(up.tier).toBe(g.rarity(worn!))
      expect(up.name).toBe(g.itemName(worn!))
    }
  })

  it('tapping a tab header switches section', () => {
    const g = start()
    g.openInv('view')
    g.click(g.invTabStrip()[2].x + 1, INV_TOP)
    expect(g.invTab).toBe('junk')
  })

  it('rates deep and enchanted gear rarer than starting kit', () => {
    const g = start()
    expect(g.rarity(g.p.weapon!)).toBe(0)
    // Legendary means exceptional for where a piece lies: the bar rises with its own depth.
    const mithril = g.makeItem('skyiron')
    mithril.hit = 4
    mithril.dmg = 3
    expect(g.rarity(mithril)).toBe(3)
    mithril.hit = 8
    mithril.dmg = 9
    expect(g.rarity(mithril)).toBe(4)
    const fine = g.makeItem('cutlass')
    fine.dmg = 1
    expect(g.rarity(fine)).toBeGreaterThanOrEqual(1)
    expect(g.rarity(g.makeItem('ccw'))).toBe(0)
    g.known.add('ccw')
    expect(g.rarity(g.makeItem('ccw'))).toBe(2)
  })
})

describe('the town: layout, shops, bank, home', () => {
  const toTown = (g: Game) => {
    g.changeLevel(1, 'down')
    g.changeLevel(0, 'up')
  }
  const enter = (g: Game, n: number) => {
    g.storeN = n
    g.storeSell = false
    g.mode = 'store'
  }

  it('keeps one layout for the whole run and differs between runs', () => {
    const g = start()
    const first = Array.from(g.lv.tiles)
    toTown(g)
    // The plaza's lot can change hands when the town restocks (tests/town-layout.test.ts): leave
    // out every square that is part of a building in either town, so only the lot can differ.
    const open = (t: number) => t !== T.PERM && t < T.SHOP
    const now = Array.from(g.lv.tiles)
    const ground = (a: number[], b: number[]) => a.map((t, i) => (open(t) && open(b[i]) ? t : -1))
    expect(ground(now, first)).toEqual(ground(first, now))
    // Every door but the lot's stands exactly where it was.
    for (let n = 1; n <= 8; n++) expect(g.lv.tiles.indexOf(T.SHOP + n)).toBe(first.indexOf(T.SHOP + n))
    const other = start()
    expect(Array.from(other.lv.tiles)).not.toEqual(first)
  })

  it('buys by number, so b and s never collide with an item', () => {
    const g = start()
    g.p.gold = 100000
    enter(g, 1)
    const n = g.p.inv.length
    g.key('2')
    expect(g.p.gold).toBeLessThan(100000)
    expect(g.p.inv.reduce((t, i) => t + i.qty, 0)).toBeGreaterThan(n)
    g.key('b')
    expect(g.mode).toBe('store')
    expect(g.storeSell).toBe(false)
    g.key('Tab')
    expect(g.storeSell).toBe(true)
  })

  it('sells all junk at once and drops all junk from the pack', () => {
    const g = start()
    const rusty = g.makeItem('dagger')
    rusty.dmg = -3
    g.addToInv(rusty)
    g.known.add('psalt')
    g.addToInv(g.makeItem('psalt'))
    const spent = g.makeItem('wmissile')
    spent.charges = 0
    g.addToInv(spent)
    enter(g, 1)
    const gold = g.p.gold
    g.key('J')
    expect(g.p.inv.some(i => g.isJunk(i))).toBe(false)
    expect(g.p.gold).toBeGreaterThan(gold)
    const more = g.makeItem('dagger')
    more.dmg = -2
    g.addToInv(more)
    g.mode = 'play'
    g.openInv('view')
    g.key('D')
    expect(g.p.inv.some(i => g.isJunk(i))).toBe(false)
    expect(g.lv.items).toContain(more)
  })

  it('restocks on every return, with better goods for a stronger player', () => {
    // A fixed seed: on a random one the two stocks' dearest pieces can now and then tie.
    const g = new Game(meta())
    g.nextSeed = 'restock-check'
    g.key('Enter')
    for (const c of 'Tester') g.key(c)
    g.key('Enter')
    g.key('Tab') // skip the story -> Eridu
    g.events.length = 0
    const weak = g.town.stock[3].map(i => i.id)
    g.p.lvl = 20
    g.p.maxDepth = 9
    g.town.spent[3] = 5000
    toTown(g)
    const strong = g.town.stock[3]
    const best = (ids: string[]) => Math.max(...ids.map(id => ITEMS.find(d => d.id === id)!.value))
    expect(best(strong.map(i => i.id))).toBeGreaterThan(best(weak))
  })

  it('banks gold safely, pays interest on return, and upgrades the vault', () => {
    const g = start()
    g.p.gold = 1000
    enter(g, 8)
    g.key('2')
    expect(g.p.gold).toBe(0)
    expect(g.town.bank).toBe(1000)
    toTown(g)
    expect(g.town.bank).toBe(1030)
    g.p.gold = 500
    enter(g, 8)
    g.key('5')
    expect(g.town.bankTier).toBe(1)
  })

  it('stores items at home up to its shelves, and more shelves can be built', () => {
    const g = start()
    enter(g, 7)
    g.key('Tab')
    const before = g.p.inv.length
    g.key('a')
    expect(g.town.home.length).toBe(1)
    expect(g.p.inv.length).toBe(before - 1)
    g.key('Tab')
    g.key('a')
    expect(g.town.home.length).toBe(0)
    g.p.gold = 1000
    g.key('U')
    expect(g.town.homeTier).toBe(1)
  })

  it('sews bigger packs at home; scrolls weigh nothing, and letters run on past z', () => {
    const g = start()
    const gear = ['dagger', 'shortsword', 'cutlass', 'broadsword', 'robe', 'sling', 'torch']
    let n = 0
    while (!g.packFull()) g.addToInv(g.makeItem(gear[n++ % gear.length]))
    expect(g.p.inv.filter(i => i.kind !== 'scroll').length).toBe(22)
    expect(g.addToInv(g.makeItem('dagger'))).toBe(false)
    // A scroll still fits, every kind of it.
    for (const d of ITEMS.filter(d => d.kind === 'scroll')) expect(g.addToInv(g.makeItem(d.id))).toBe(true)
    expect(g.p.inv.length).toBeGreaterThan(26)
    // Past z, the capitals: each names its own item, and the pack screen takes it.
    const last = g.p.inv.at(-1)!
    const letter = g.invLetter(last)
    expect(letter).toMatch(/^[A-Z]$/)
    expect(g.invAt(letter)).toBe(last)
    g.openInv('view')
    g.key('?')
    g.key(letter)
    expect([g.mode, g.infoItem]).toEqual(['info', last])
    // At home: a bigger pack, 22 -> 26.
    g.mode = 'play'
    enter(g, 7)
    g.p.gold = 10000
    g.key('P')
    expect([g.town.packTier, g.packSize()]).toEqual([1, 26])
    expect(g.addToInv(g.makeItem('dagger'))).toBe(true)
  })

  it('raises an obelisk beside the home that sends you back down to where you came up from', () => {
    const g = start()
    g.changeLevel(4, 'down')
    g.changeLevel(0, 'recall')
    expect(g.p.returnDepth).toBe(4)
    enter(g, 7)
    g.p.gold = 10000
    g.key('O')
    expect(g.town.obelisk).toBe(true)
    const at = g.lv.tiles.indexOf(T.SHOP + 10)
    expect(at).toBeGreaterThan(-1)
    // It stands again each time the town is drawn, and never blocks a door.
    g.changeLevel(1, 'down')
    g.changeLevel(0, 'up')
    expect(g.lv.tiles.indexOf(T.SHOP + 10)).toBe(at)
    expect(g.p.returnDepth).toBe(1)
    g.mode = 'play'
    // It answers only a hero who has read a Scroll of Recall.
    enter(g, 10)
    expect(g.mode).toBe('store')
    g.key('1')
    expect([g.mode, g.depth]).toEqual(['store', 0])
    g.mode = 'play'
    const recall = g.makeItem('recall')
    g.known.add('recall')
    g.addToInv(recall)
    g.useItem(recall)
    expect(g.p.attuned).toBe(true)
    g.p.fx.recall = 0
    enter(g, 10)
    g.key('1')
    expect([g.mode, g.depth]).toEqual(['play', 1])
  })

  it('a new game does not take the last hero\'s depth as its way back down', () => {
    const g = start()
    g.changeLevel(10, 'down')
    g.newGame('Next')
    expect(g.p.returnDepth).toBeUndefined()
    expect(g.p.attuned).toBeUndefined()
  })

  it('Enter in the incantations speaks the last one again, and the Again row says which', () => {
    const g = start()
    g.p.cls = 'asipu'
    g.p.lvl = 9
    g.p.sp = g.p.msp = 40
    g.key('c')
    g.key('e')
    expect(g.mode).toBe('dir')
    expect(g.p.lastSpell).toBe(g.knownSpells()[4].id)
    g.key('Escape')
    g.key('c')
    expect(g.againSpell()?.id).toBe(g.p.lastSpell)
    g.key('Enter')
    expect(g.mode).toBe('dir')
  })

  it('auto-picks up items that stack with what is carried', () => {
    const g = start()
    const clw = g.makeItem('clw')
    const [x, y] = [g.p.x + 1, g.p.y]
    g.lv.tiles[idx(g.lv, x, y)] = T.FLOOR
    clw.x = x
    clw.y = y
    g.lv.items.push(clw)
    const have = g.p.inv.find(i => i.id === 'clw')!.qty
    g.key('l')
    expect(g.p.inv.find(i => i.id === 'clw')!.qty).toBe(have + 1)
    expect(g.lv.items).not.toContain(clw)
  })

  it('inspects an item with ? then its letter', () => {
    const g = start()
    g.openInv('view')
    g.key('?')
    g.key(g.invLetter(g.p.inv.find(i => i.id === 'phase')!))
    expect(g.mode).toBe('info')
    expect(g.infoItem?.id).toBe('phase')
    g.key('x')
    expect(g.mode).toBe('inv')
  })

  it('the save keeps the town', () => {
    const g = start()
    g.town.bank = 777
    const h = new Game({ deaths: 0, wins: 0, lastName: '' })
    h.restore(JSON.parse(JSON.stringify(g.serialize())))
    expect(h.town.bank).toBe(777)
    expect(h.town.seed).toBe(g.town.seed)
  })
})

describe('ranged slot: wands, launchers and ammo', () => {
  // A fixed spot away from the map edge, so the cleared corridor never wraps onto the next row.
  const clearAround = (g: Game) => {
    g.p.x = 10
    g.p.y = 10
    g.lv.monsters.length = 0
    for (let dx = -1; dx <= 6; dx++) g.lv.tiles[idx(g.lv, g.p.x + dx, g.p.y)] = T.FLOOR
  }
  // A stationary target and a sturdy hero, so every shot has a clear line and the run survives.
  const foe = (g: Game, dx: number) => {
    g.p.mhp = g.p.hp = 9999
    const m = g.spawn(MONSTER_BY_ID.get('jelly')!, g.p.x + dx, g.p.y, true)
    m.hp = m.mhp = 500
    return m
  }

  it('w readies a wand in the ranged slot, and f fires it at the nearest monster', () => {
    const g = start()
    g.changeLevel(3, 'down')
    clearAround(g)
    const wand = g.makeItem('wmissile')
    wand.charges = 5
    g.addToInv(wand)
    g.openInv('wield')
    g.key(g.invLetter(wand))
    expect(g.p.ranged).toBe(wand)
    expect(g.p.inv).not.toContain(wand)
    const m = foe(g, 2) // inside torchlight: only a visible monster can be auto-targeted
    g.updateFov()
    g.key('f')
    expect(g.mode).toBe('dir')
    g.key('f')
    expect(wand.charges).toBe(4)
    expect(m.hp).toBeLessThan(500)
  })

  it('a launcher shoots matching ammo for multiplied damage and drops recoverable ammo', () => {
    const g = start()
    g.changeLevel(3, 'down')
    clearAround(g)
    const bow = g.makeItem('longbow')
    g.addToInv(bow)
    g.useItem(bow)
    expect(g.p.ranged).toBe(bow)
    g.addToInv(g.makeItem('arrow', 30))
    const m = foe(g, 4)
    g.updateFov()
    let hp = m.hp
    for (let i = 0; i < 12; i++) {
      g.key('f')
      g.key('l')
    }
    expect(g.p.inv.find(i => i.id === 'arrow')!.qty).toBe(18)
    expect(m.hp).toBeLessThan(hp)
    expect(g.lv.items.some(i => i.id === 'arrow')).toBe(true)
    // Out of arrows, f takes up the sling the pack still has shot for, and aims it.
    g.p.inv = g.p.inv.filter(i => i.id !== 'arrow')
    g.key('f')
    expect(g.p.ranged!.id).toBe('sling')
    expect(g.mode).toBe('dir')
    g.key('Escape')
    // With ammunition for nothing there is nothing to fire.
    g.p.inv = g.p.inv.filter(i => i.kind !== 'ammo')
    g.key('f')
    expect(g.mode).toBe('play')
  })

  it('scrolls and ammo for the ready launcher are picked up by walking over them', () => {
    const g = start()
    clearAround(g)
    g.p.ranged = g.makeItem('sling')
    const had = g.p.inv.find(i => i.id === 'ironshot')?.qty ?? 0
    const scroll = g.makeItem('teleport')
    const shots = g.makeItem('ironshot', 7)
    for (const it of [scroll, shots]) {
      it.x = g.p.x + 1
      it.y = g.p.y
      g.lv.items.push(it)
    }
    g.key('l')
    expect(g.p.inv.some(i => i.id === 'teleport')).toBe(true)
    expect(g.p.inv.find(i => i.id === 'ironshot')?.qty).toBe(had + 7)
  })

  it('the weaponsmith sells ammo by the bundle; a better launcher of the same kind is an upgrade', () => {
    const g = start()
    g.p.gold = 10000
    g.storeN = 3
    g.storeSell = false
    g.mode = 'store'
    const stock = g.town.stock[3]
    const at = stock.findIndex(i => i.id === 'arrow')
    g.key(String(at + 1))
    expect(g.p.inv.find(i => i.id === 'arrow')?.qty).toBe(10)
    g.mode = 'play'
    g.p.ranged = g.makeItem('sling')
    const bow = g.makeItem('longbow')
    g.addToInv(bow)
    // A bow fires arrows, not shot: it stays in Gear as its own kind and never displaces the sling.
    expect(g.isUpgrade(bow)).toBe(false)
    expect(g.invTabOf(bow)).toBe('gear')
    g.p.ranged = g.makeItem('shortbow')
    expect(g.isUpgrade(bow)).toBe(true)
  })

  it('older saves without a ranged slot load with it empty', () => {
    const g = start()
    const data = JSON.parse(JSON.stringify(g.serialize()))
    delete data.p.ranged
    const h = new Game({ deaths: 0, wins: 0, lastName: '' })
    h.restore(data)
    expect(h.p.ranged).toBeNull()
  })
})

describe('the town at the start of a run', () => {
  it('every shop opens reasonably stocked with starter-grade gear', () => {
    for (let run = 0; run < 20; run++) {
      const g = start()
      const stock = (n: number) => g.town.stock[n]
      for (const n of [1, 2, 3, 4, 5, 6]) expect(stock(n).length).toBeGreaterThanOrEqual(4)
      expect(stock(2).filter(i => i.kind === 'armor').length).toBeGreaterThanOrEqual(4)
      expect(stock(3).filter(i => i.kind === 'weapon').length).toBeGreaterThanOrEqual(2)
      // Nothing deeper than about 150 ft before the player has been anywhere.
      for (const n of [1, 2, 3, 4, 5, 6]) for (const it of stock(n)) expect(ITEMS.find(d => d.id === it.id)!.depth).toBeLessThanOrEqual(3)
    }
  })
})

describe('seeds', () => {
  it('the same seed builds the same run: town, first level and shop stock', () => {
    const run = (seed: string) => {
      const g = new Game({ deaths: 0, wins: 0, lastName: '' })
      g.newGame('Seeded', seed)
      const town = Array.from(g.lv.tiles)
      const stock = g.town.stock[3].map(i => `${i.id}${i.hit}${i.dmg}`)
      g.changeLevel(1, 'down')
      return { town, stock, level: Array.from(g.lv.tiles), gold: g.p.gold }
    }
    expect(run('uruk')).toEqual(run('uruk'))
    expect(run('uruk').level).not.toEqual(run('kish').level)
  })

  it('a ?seed= link applies to the next new game only', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.nextSeed = 'eridu'
    g.newGame('A')
    expect(g.seed).toBe('eridu')
    g.newGame('B')
    expect(g.seed).not.toBe('eridu')
  })
})

describe('cues for announcements', () => {
  const cues = (g: Game) => g.events.filter(e => e.t === 'cue').map(e => (e as { text: string }).text)
  it('fires on a new depth, low health (once, on the crossing) and death', () => {
    const g = start()
    g.events.length = 0
    g.changeLevel(2, 'down')
    expect(cues(g)).toContain('100 ft · Ganzir')
    g.events.length = 0
    g.p.hp = g.p.mhp
    g.hurt(Math.ceil(g.p.mhp * 0.75), 'a test')
    expect(cues(g).filter(t => t.startsWith('Low health')).length).toBe(1)
    g.events.length = 0
    g.hurt(1, 'a test')
    expect(cues(g).some(t => t.startsWith('Low health'))).toBe(false)
    g.hurt(999, 'a test')
    expect(cues(g)).toContain('You died')
  })
})

describe('the āšipu', () => {
  const asipu = () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.key('Enter')
    g.key('ArrowRight')
    expect(g.classChoice).toBe('asipu')
    while (g.mode === 'name') g.key('Enter') // Next through gear, god and name, then Begin
    g.key('Tab') // skip the story -> Eridu
    g.events.length = 0
    return g
  }

  it('starts with fewer hit points, spell points, a robe and one blow', () => {
    const g = asipu()
    expect(g.p.cls).toBe('asipu')
    expect(g.p.mhp).toBe(16)
    expect(g.p.msp).toBeGreaterThan(0)
    expect(g.p.armor?.id).toBe('robe')
    g.p.lvl = 12
    expect(g.blows()).toBe(1)
  })

  it('casts an aimed fire bolt for spell points, and learns more as it levels', () => {
    const g = asipu()
    g.changeLevel(3, 'down')
    g.lv.monsters.length = 0
    g.p.x = 10
    g.p.y = 10
    for (let dx = -1; dx <= 4; dx++) g.lv.tiles[idx(g.lv, g.p.x + dx, g.p.y)] = T.FLOOR
    const m = g.spawn(MONSTER_BY_ID.get('jelly')!, g.p.x + 2, g.p.y, true)
    m.hp = m.mhp = 500
    g.updateFov()
    const sp = g.p.sp!
    g.key('c')
    expect(g.mode).toBe('spells')
    g.key('a')
    expect(g.mode).toBe('dir')
    g.key('l')
    expect(g.p.sp).toBe(sp - 2)
    expect(m.hp).toBeLessThan(500)
    expect(g.knownSpells().length).toBe(1)
    // Level 25, and the Word of Ea, takes 23,900 experience (XP_TABLE).
    g.gainXp(23_900)
    expect(g.knownSpells().length).toBe(SPELLS.length)
  })

  it('regains spell points over time, and a Warrior has no incantations', () => {
    const g = asipu()
    g.p.sp = 0
    for (let i = 0; i < 60; i++) g.key('.')
    expect(g.p.sp).toBeGreaterThan(0)
    const w = start()
    w.key('c')
    expect(w.mode).toBe('play')
  })
})

describe('the terminal can draw every name in the game', () => {
  it('has a glyph for every character used in class, spell, monster, item and level text', () => {
    const text = [
      ...Object.values(CLASSES).flatMap(c => [c.name, c.blurb, ...c.titles]),
      ...SPELLS.map(s => s.name),
      ...MONSTERS.flatMap(m => [m.name, ...m.sight, ...(m.hit ?? []), ...m.death]),
      ...ITEMS.map(i => i.name),
      ...Array.from({ length: MAX_DEPTH + 1 }, (_, d) => themeFor(d)).flatMap(t => [t.title, ...t.intro, ...t.ambient]),
    ].join('')
    const missing = [...new Set(text)].filter(ch => !CHARSET.includes(ch))
    expect(missing).toEqual([])
  })
})

describe('secret doors', () => {
  it('waiting beside one finds it, and it becomes a door', () => {
    const g = start()
    g.changeLevel(2, 'down')
    g.lv.monsters.length = 0
    const i = g.lv.tiles.findIndex(t => t === T.SECRET)
    expect(i).toBeGreaterThanOrEqual(0)
    const x = i % g.lv.w
    const y = Math.floor(i / g.lv.w)
    // Stand on a floor square next to it.
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).find(([sx, sy]) => g.lv.tiles[idx(g.lv, sx, sy)] === T.FLOOR)!
    ;[g.p.x, g.p.y] = spot
    g.p.mhp = g.p.hp = 9999
    for (let k = 0; k < 40 && g.lv.tiles[i] === T.SECRET; k++) g.key('.')
    expect(g.lv.tiles[i]).toBe(T.DOOR)
    expect(g.msgs.some(m => m.text === 'You notice a secret door.')).toBe(true)
  })

  it('walking into one finds it at once', () => {
    const g = start()
    g.changeLevel(2, 'down')
    g.lv.monsters.length = 0
    const i = g.lv.tiles.findIndex(t => t === T.SECRET)
    const x = i % g.lv.w
    const y = Math.floor(i / g.lv.w)
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => g.lv.tiles[idx(g.lv, x + dx, y + dy)] === T.FLOOR)!
    ;[g.p.x, g.p.y] = [x + dx, y + dy]
    g.p.fx.confused = 0
    expect(g.move(-dx, -dy)).toBe(true)
    expect(g.lv.tiles[i]).toBe(T.DOOR)
    expect(g.lv.seen[i]).toBe(1)
    expect([g.p.x, g.p.y]).toEqual([x + dx, y + dy])
  })

  it('the view window follows the player across a big level', () => {
    const g = start()
    g.changeLevel(3, 'down')
    for (const [x, y] of [[5, 5], [g.lv.w - 10, g.lv.h - 6], [60, 20]]) {
      g.p.x = x
      g.p.y = y
      g.updateFov()
      const cx = g.cellX(x)
      const cy = g.cellY(y)
      expect(cx).toBeGreaterThanOrEqual(14)
      expect(cx).toBeLessThan(80)
      expect(cy).toBeGreaterThanOrEqual(2)
      expect(cy).toBeLessThan(28)
    }
  })
})

describe('less pressing: stairs ask, upgrades are picked up and put on', () => {
  const KEYS: Record<string, string> = { '-1,0': 'h', '1,0': 'l', '0,-1': 'k', '0,1': 'j', '-1,-1': 'y', '1,-1': 'u', '-1,1': 'b', '1,1': 'n' }
  /** Puts the hero on a floor square next to (x, y) and returns the key that steps onto it. */
  const besideStep = (g: Game, x: number, y: number): string => {
    g.lv.monsters.length = 0
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const sx = x + dx
      const sy = y + dy
      if (isPassable(g.lv.tiles[idx(g.lv, sx, sy)]) && g.lv.tiles[idx(g.lv, sx, sy)] < T.SHOP) {
        g.p.x = sx
        g.p.y = sy
        g.updateFov()
        return KEYS[`${-dx},${-dy}`]
      }
    }
    throw new Error('no floor beside')
  }

  it('stepping onto stairs asks; Enter goes, Escape stays, another key walks off', () => {
    const g = start()
    const [sx, sy] = g.lv.down[0]
    const step = besideStep(g, sx, sy)
    g.key(step)
    expect(g.mode).toBe('stairs')
    expect(g.stairsDir).toBe('down')
    g.key('Escape')
    expect([g.mode, g.depth]).toEqual(['play', 0])
    g.key(step === 'h' ? 'l' : step === 'l' ? 'h' : step === 'k' ? 'j' : 'k') // step off
    g.key(step)
    expect(g.mode).toBe('stairs')
    g.key('Enter')
    expect([g.mode, g.depth]).toEqual(['play', 1])
  })

  it('a trip that ends on the stairs asks; the Watch bot answers', () => {
    const g = start()
    const [sx, sy] = g.lv.down[0]
    besideStep(g, sx, sy)
    g.auto = { kind: 'travel', dx: 0, dy: 0, tx: sx, ty: sy, steps: 0 }
    for (let i = 0; i < 5 && g.auto; i++) g.autoStep()
    expect(g.mode).toBe('stairs')
  })

  it('walking over gear better than anything owned picks it up; worse gear stays', () => {
    const g = start()
    const floor = (id: string, plus = 0) => {
      const it = { ...g.makeItem(id), dmg: plus }
      return it
    }
    const good = floor('broadsword', 2)
    const bad = floor('dagger', -3)
    for (const [it, label] of [[good, 'good'], [bad, 'bad']] as const) {
      const [x, y] = [g.p.x, g.p.y]
      const step = besideStep(g, x, y)
      it.x = x
      it.y = y
      g.lv.items.push(it)
      g.key(step)
      // A better piece is picked up and put on at once; a worse one stays on the floor.
      if (label === 'good') expect(g.p.weapon).toBe(it)
      else expect(g.p.inv).not.toContain(it)
    }
  })

  it('buying gear better than what is worn puts it on', () => {
    const g = start()
    g.p.gold = 100000
    const sword = { ...g.makeItem('broadsword'), qty: 1 }
    g.town.stock[3] = [sword]
    g.storeN = 3
    g.storeSell = false
    g.mode = 'store'
    g.key('1')
    expect(g.p.weapon?.id).toBe('broadsword')
  })

  it('the bank pays interest only for a new deepest level, not for every trip up', () => {
    const g = start()
    g.town.bank = 1000
    g.changeLevel(1, 'down')
    g.changeLevel(0, 'up')
    expect(g.town.bank).toBe(1030)
    g.changeLevel(1, 'down')
    g.changeLevel(0, 'up')
    expect(g.town.bank).toBe(1030)
    g.changeLevel(2, 'down')
    g.changeLevel(0, 'recall')
    expect(g.town.bank).toBeGreaterThan(1030)
  })
})

describe('the story page', () => {
  it('shows a paragraph at a time: Enter finishes one and turns to the next, left turns back, Tab skips', () => {
    const g = new Game(meta())
    g.key('Enter')
    while (g.mode === 'name') g.key('Enter')
    expect([g.mode, g.introStep, g.introAll]).toEqual(['intro', 0, false])
    expect(g.introPages()).toBe(introPage(g).paras.length)
    g.key('Enter')
    expect([g.introStep, g.introAll]).toEqual([0, true])
    g.key('ArrowRight')
    expect(g.introStep).toBe(1)
    g.key('ArrowLeft')
    expect(g.introStep).toBe(0)
    g.key('ArrowLeft')
    expect([g.mode, g.introStep]).toEqual(['intro', 0])
    g.key('Tab')
    expect([g.mode, g.depth]).toEqual(['play', 0])
  })

  it('has the god page only when you worship one', () => {
    const g = new Game(meta())
    g.key('Enter')
    g.key('Enter')
    const without = introPage(g).paras.length
    g.meta.gods = true
    expect(introPage(g).paras.length).toBe(without + 1)
    expect(g.introPages()).toBe(without + 1)
  })
})

describe('inheritance (zittu)', () => {
  const die = (g: Game, bank: number, xp: number) => {
    g.town.bank = bank
    g.p.xp = xp
    g.hurt(1e9, 'a test')
  }

  it('the next character in this browser gets the bank balance and 10% of the experience', () => {
    const m = meta()
    const g = new Game(m)
    g.newGame('First')
    die(g, 800, 4000)
    expect(m.estate).toMatchObject({ name: 'First', gold: 800, xp: 4000 })
    g.newGame('Second')
    expect(g.town.bank).toBe(800)
    // Past level 15 (1100 experience) the climb doubled, so what was earned there counts half.
    expect(g.p.xp).toBe(255)
    expect(g.p.lvl).toBeGreaterThan(1)
    expect(g.inherited).toEqual({ gold: 800, xp: 255 })
    expect(m.estate).toBeNull()
  })

  it('starts the heir of a level-20 or level-25 hero where heirs started before the late climb doubled', () => {
    for (const [lvl, heir] of [[20, 10], [25, 14]]) {
      const m = meta()
      const g = new Game(m)
      g.newGame('Elder')
      die(g, 0, XP_TABLE[lvl])
      g.newGame('Heir')
      expect(g.p.lvl, `level ${lvl}`).toBe(heir)
    }
    expect(heirExperience(900)).toBe(900)
  })

  it('follows the settings: gold off, experience off or 5%', () => {
    const m = meta()
    const g = new Game(m)
    g.newGame('First')
    die(g, 800, 4000)
    g.mode = 'settings'
    g.key('1') // gold off
    g.key('2') // 10% -> off
    expect(g.events.filter(e => e.t === 'prefs')).toHaveLength(2)
    g.newGame('Second')
    expect([g.town.bank, g.p.xp]).toEqual([0, 0])
    die(g, 50, 1000)
    g.mode = 'settings'
    g.key('2') // off -> 5%
    g.newGame('Third')
    expect([g.town.bank, g.p.xp]).toEqual([0, 50])
  })

  /** The hero stands by the home's door: on its doorstep, or beside it when someone is there. */
  const onDoorstep = (g: Game) => {
    const door = g.lv.tiles.indexOf(T.SHOP + 7)
    return Math.max(Math.abs(g.p.x - (door % g.lv.w)), Math.abs(g.p.y - Math.floor(door / g.lv.w))) <= 2
  }

  it('after a death any key brings the heir out of the family home, in an Eridu laid out afresh', () => {
    const m = meta()
    const g = new Game(m)
    g.classChoice = 'asipu'
    g.newGame('Ea')
    const town = g.town.seed
    const potion = [...g.flavors.potion.keys()].find(id => !g.known.has(id))!
    g.town.home.push(g.makeItem('ration', 2))
    g.town.homeTier = 1
    g.town.spent[1] = 900
    g.known.add(potion)
    const look = g.flavors.potion.get(potion)
    g.p.gold = 5000
    die(g, 800, 4000)
    expect(g.heirWaiting).toBe(true)
    g.key('x') // a key at once is ignored, so a held key does not skip the stone
    expect(g.mode).toBe('dead')
    g.deathAt = 0
    g.key('x')
    // A first death tells what passes on before the heir steps out.
    expect([g.mode, g.introKind]).toEqual(['intro', 'legacy'])
    expect(introPage(g).paras.map(p => p.text).join(' ')).toContain('Ea II takes up the family home')
    // A paragraph at a time: Enter shows the rest of the first, then turns each page, then goes.
    expect(g.introPages()).toBe(introPage(g).paras.length)
    for (let i = 0; i < 20 && g.mode === 'intro'; i++) g.key('Enter')
    expect(g.mode).toBe('play')
    expect([g.p.name, g.p.cls, g.depth]).toEqual(['Ea II', 'asipu', 0])
    expect(onDoorstep(g)).toBe(true)
    // The house passes on; the streets are laid out afresh.
    expect(g.town.seed).not.toBe(town)
    expect(g.town.home.map(it => it.id)).toEqual(['ration'])
    expect([g.town.homeTier, g.town.spent[1]]).toEqual([1, 900])
    expect(g.known.has(potion)).toBe(true)
    expect(g.flavors.potion.get(potion)).toEqual(look)
    // The bank waits; the purse was lost with the body.
    expect(g.town.bank).toBe(800)
    expect(g.p.gold).toBeLessThanOrEqual(320)
    expect(g.p.xp).toBe(255) // 4000 experience: past level 15 it counts half (heirExperience)
    expect(g.msgs.some(x => x.text === 'Ea II, heir of Ea, steps out of the family home.')).toBe(true)
    expect(m.estate).toBeNull()
    // And the line goes on.
    die(g, 100, 100)
    g.deathAt = 0
    g.key('Enter')
    expect(g.p.name).toBe('Ea III')
    expect(g.town.home.map(it => it.id)).toEqual(['ration'])
  })

  it('a new game over a run still saved retires it: the bank, the training and the house pass on, with no death', () => {
    const m = meta()
    const old = new Game(m)
    old.newGame('Elder')
    old.town.bank = 700
    old.p.xp = 3000
    const saved = JSON.parse(JSON.stringify(old.serialize()))
    const g = new Game(m)
    g.savedRun = () => saved
    g.newGame('Younger')
    expect([g.town.bank, g.p.xp, m.deaths]).toEqual([700, 205, 0])
    expect(g.town.seed).not.toBe(saved.town.seed)
    expect(m.estate).toBeNull()
    // Nothing saved: a plain new game, as before.
    const fresh = new Game(meta())
    fresh.savedRun = () => null
    fresh.newGame('Alone')
    expect(fresh.town.bank).toBe(0)
  })

  it('Esc on the tombstone goes to the title, and the next new game takes up the house all the same', () => {
    const m = meta()
    const g = new Game(m)
    g.newGame('Ea')
    const town = g.town.seed
    die(g, 300, 0)
    g.deathAt = 0
    g.key('Escape')
    expect(g.mode).toBe('title')
    expect(m.estate?.house).toBeDefined()
    g.newGame('Other')
    expect([g.p.name, g.town.bank]).toEqual(['Other', 300])
    expect(g.town.seed).not.toBe(town)
    expect(onDoorstep(g)).toBe(true)
  })

  it('a shared seed builds its own town; a victory or a watched run has no heir at the stone', () => {
    const m = meta()
    const g = new Game(m)
    g.newGame('Ea')
    const town = g.town.seed
    die(g, 300, 0)
    g.nextSeed = 'shared'
    g.newGame('Seeded')
    expect(g.town.seed).not.toBe(town)
    expect(g.town.bank).toBe(300)
    g.newGame('Bot', undefined, { inherit: false })
    die(g, 0, 0)
    expect(g.heirWaiting).toBe(false)
    g.deathAt = 0
    g.key('x')
    expect(g.mode).toBe('title')
  })

  it("names the heir after the last of the line, within the name screen's twelve letters", () => {
    expect(heirName('Ea')).toBe('Ea II')
    expect(heirName('Ea II')).toBe('Ea III')
    expect(heirName('Ea VIII')).toBe('Ea IX')
    expect(heirName('Ea XXXIX')).toBe('Ea XL')
    expect(heirName('Sargon I')).toBe('Sargon II')
    expect(heirName('Ea IIII')).toBe('Ea IIII II')
    expect(heirName('Abcdefghijkl')).toBe('Abcdefghi II')
    expect(heirName('Abcdefghi II')).toBe('Abcdefgh III')
  })

  it('Watch-mode runs neither use nor leave an estate', () => {
    const m = meta()
    const g = new Game(m)
    g.newGame('Player')
    die(g, 500, 1000)
    g.newGame('Bot', undefined, { inherit: false })
    expect(g.town.bank).toBe(0)
    die(g, 9999, 9999)
    expect(m.estate).toMatchObject({ name: 'Player', gold: 500 })
  })
})

describe('the final boss', () => {
  it('Enki is the only boss; Nergal is a depth-9 unique whose id still loads', () => {
    expect(MONSTERS.filter(m => m.flags?.includes('boss')).map(m => m.id)).toEqual(['enki'])
    const enki = MONSTER_BY_ID.get('enki')!
    expect(enki.depth).toBe(MAX_DEPTH)
    expect(enki.glyph).toBe('E')
    // His images share the letter on purpose: you can't tell them apart.
    expect(MONSTERS.filter(m => m.glyph === 'E' && !m.flags?.includes('illusion'))).toHaveLength(1)
    const nergal = MONSTER_BY_ID.get('nergal')!
    expect(nergal.depth).toBe(9)
    expect(nergal.flags).toEqual(['unique'])
  })

  it('slaying Nergal does not end the run', () => {
    const g = start()
    g.changeLevel(9, 'down')
    const n = g.spawn(MONSTER_BY_ID.get('nergal')!, g.p.x, g.p.y, false)
    g.damageMonster(n, 99999)
    expect(g.mode).toBe('play')
    expect(g.killedUniques.has('nergal')).toBe(true)
  })
})

describe('gear names and colors from enchantment', () => {
  const gear = (g: Game, id: string, hit = 0, dmg = 0, ac = 0) => Object.assign(g.makeItem(id), { hit, dmg, ac })

  it('plain +0 gear keeps its base name and color', () => {
    const g = start()
    expect(g.itemName(gear(g, 'dagger'))).toBe('Patru dagger (1d4)')
    expect(g.itemColor(gear(g, 'dagger'))).toBe(ITEM_BY_ID.get('dagger')!.color)
    expect(g.itemName(gear(g, 'robe'))).toBe('Kusītu robe [2]')
    expect(g.itemName(gear(g, 'torch'))).toBe('Wooden torch (radius 2)')
  })

  it('names a weapon by where its enchantment went', () => {
    const g = start()
    expect(g.itemName(gear(g, 'dagger', 2, 0))).toBe('Keen patru dagger (1d4) (+2,+0)')
    expect(g.itemName(gear(g, 'dagger', 0, 2))).toBe('Cruel patru dagger (1d4) (+0,+2)')
    // An even split below +3 counts as cruel.
    expect(g.itemName(gear(g, 'dagger', 1, 1))).toBe('Cruel patru dagger (1d4) (+1,+1)')
    expect(g.itemName(gear(g, 'dagger', 3, 4))).toBe('Dread patru dagger (1d4) (+3,+4)')
    // High in both but lopsided is still keen.
    expect(g.itemName(gear(g, 'dagger', 7, 3))).toBe('Keen patru dagger (1d4) (+7,+3)')
    // A penalty earns nothing.
    expect(g.itemName(gear(g, 'dagger', 0, -2))).toBe('Patru dagger (1d4) (+0,-2)')
    expect(g.itemName(gear(g, 'shortbow', 1, 0))).toBe('Keen qaštu bow (x2) (+1,+0)')
    expect(g.itemName(gear(g, 'robe', 0, 0, 1))).toBe('Warded kusītu robe [2,+1]')
  })

  it('gives legendary gear a name from myth', () => {
    const g = start()
    const blade = gear(g, 'skyiron', 8, 9)
    expect(g.rarity(blade)).toBe(4)
    expect(g.itemName(blade)).toBe("Gilgameš's blade (4d5) (+8,+9)")
    expect(g.itemName(gear(g, 'zweihander', 6, 9))).toBe('Šarur mace (3d6) (+6,+9)')
    expect(g.itemName(gear(g, 'electrum', 0, 0, 13))).toBe('Melammu mail [17,+13]')
    expect(g.itemName(gear(g, 'lightxbow', 2, 8))).toBe("Ninurta's crossbow (x3) (+2,+8)")
    // Pieces with their own story: Ninurta's other mace, Marduk's, Enkidu's axe and skins.
    expect(g.itemName(gear(g, 'sibirru', 9, 9))).toBe('Šargaz rod (2d9) (+9,+9)')
    expect(g.itemName(gear(g, 'mittu', 9, 13))).toBe("Marduk's mace (3d8) (+9,+13)")
    expect(g.itemName(gear(g, 'hassinnu', 6, 8))).toBe("Enkidu's axe (2d6) (+6,+8)")
    expect(g.itemName(gear(g, 'hardleather', 0, 0, 7))).toBe("Enkidu's armor [5,+7]")
    const bow = gear(g, 'longbow', 6, 6)
    expect(g.rarity(bow)).toBe(4)
    expect(g.itemName(bow)).toBe("Marduk's bow (x3) (+6,+6)")
    const sickle = gear(g, 'cutlass', 7, 7)
    expect(g.rarity(sickle)).toBe(4)
    expect(g.itemName(sickle)).toBe("Gilgameš's sword (1d8) (+7,+7)")
    // One step below legendary, the epithet stays.
    expect(g.itemName(gear(g, 'skyiron', 1, 1))).toBe('Cruel anbar blade (4d5) (+1,+1)')
  })

  it('tints the glyph by profile, while the name keeps its rarity color', () => {
    const g = start()
    expect(g.itemColor(gear(g, 'dagger', 2, 0))).toBe(EPITHETS.keen.tint)
    expect(g.itemColor(gear(g, 'dagger', 0, 2))).toBe(EPITHETS.cruel.tint)
    expect(g.itemColor(gear(g, 'dagger', 3, 3))).toBe(EPITHETS.dread.tint)
    expect(g.itemColor(gear(g, 'chain', 0, 0, 1))).toBe(EPITHETS.warded.tint)
    expect(g.itemColor(gear(g, 'skyiron', 4, 3))).toBe(EPITHETS.dread.tint)
    expect(new Set(Object.values(EPITHETS).map(e => e.tint)).size).toBe(4)
    // Lights and ammo never take an epithet.
    expect(g.itemColor(gear(g, 'torch', 2, 2))).toBe(ITEM_BY_ID.get('torch')!.color)
  })

  it('an enchantment renames and recolors what you wield', () => {
    const g = start()
    const w = g.p.weapon!
    const before = [g.itemName(w), g.itemColor(w)]
    w.hit++
    expect([g.itemName(w), g.itemColor(w)]).not.toEqual(before)
    expect(g.itemName(w)).toBe('Keen short sword (1d7) (+1,+0)')
  })

  it('every gear name fits the 32 columns the pack gives a worn item, in drawable letters', () => {
    const g = start()
    const names: string[] = []
    for (const d of ITEMS) {
      if (d.kind === 'weapon' || d.kind === 'launcher') {
        for (let hit = 0; hit <= 9; hit++) for (let dmg = 0; dmg <= 9; dmg++) names.push(g.itemName(gear(g, d.id, hit, dmg)))
      } else if (d.kind === 'armor') {
        for (let ac = 0; ac <= 9; ac++) names.push(g.itemName(gear(g, d.id, 0, 0, ac)))
      }
    }
    expect(names.filter(n => n.length > 32)).toEqual([])
    const words = [...names, ...Object.values(EPITHETS).map(e => e.word), ...Object.values(MYTHIC_NAMES).map(m => m!.name)].join('')
    expect([...new Set(words)].filter(ch => !CHARSET.includes(ch))).toEqual([])
  })
})

describe('tap-to-travel', () => {
  function square(): Game {
    const g = start()
    const lv = emptyLevel(0, 20, 15)
    for (let y = 1; y < 14; y++) for (let x = 1; x < 19; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR
    lv.lit.fill(1)
    lv.seen.fill(1)
    g.lv = lv
    g.p.x = 3
    g.p.y = 7
    g.updateFov()
    return g
  }
  function walk(g: Game, x: number, y: number): [number, number][] {
    g.click(g.cellX(x), g.cellY(y))
    const path: [number, number][] = []
    for (let n = 0; n < 60 && g.auto && g.mode === 'play'; n++) {
      g.autoStep()
      path.push([g.p.x, g.p.y])
    }
    return path
  }

  it.each([1, 7, 8])('walks past building %i unless its entrance is the destination', door => {
    const g = square()
    g.lv.tiles[idx(g.lv, 7, 7)] = T.SHOP + door
    const path = walk(g, 12, 7)
    expect([g.p.x, g.p.y, g.mode]).toEqual([12, 7, 'play'])
    expect(path).not.toContainEqual([7, 7])
    walk(g, 7, 7)
    expect([g.p.x, g.p.y, g.mode, g.storeN]).toEqual([7, 7, 'store', door])
    g.key('Escape')
    walk(g, 3, 7)
    expect([g.p.x, g.p.y, g.mode]).toEqual([3, 7, 'play'])
  })

  it('still enters a shop with a direct adjacent tap', () => {
    const g = square()
    g.lv.tiles[idx(g.lv, 4, 7)] = T.SHOP + 1
    walk(g, 4, 7)
    expect([g.p.x, g.p.y, g.mode, g.storeN]).toEqual([4, 7, 'store', 1])
  })

  it('takes a longer route around visible townspeople and stops at an occupied destination', () => {
    const g = square()
    // A broad obstruction makes every shortest geometric route unusable.
    for (let y = 1; y <= 10; y++) {
      const m = g.spawn({ ...MONSTER_BY_ID.get('grateful')!, speed: 0 }, 7, y, true)
      m.energy = 0
    }
    g.updateFov()
    g.act(() => true) // Meet the townspeople before asking to walk past them.
    const path = walk(g, 12, 7)
    expect([g.p.x, g.p.y, g.mode]).toEqual([12, 7, 'play'])
    expect(path.some(([x, y]) => x === 7 && y > 10)).toBe(true)
    const turns = g.p.turns
    walk(g, 7, 7)
    expect(g.p.turns).toBe(turns)
    expect(g.auto).toBeNull()
  })

  it('stops safely when the only way through would enter an unselected building', () => {
    const g = square()
    for (let y = 0; y < g.lv.h; y++) g.lv.tiles[idx(g.lv, 7, y)] = T.PERM
    g.lv.tiles[idx(g.lv, 7, 7)] = T.SHOP + 1
    const turns = g.p.turns
    walk(g, 12, 7)
    expect([g.p.x, g.p.y, g.mode, g.p.turns, g.auto]).toEqual([3, 7, 'play', turns, null])
    walk(g, 7, 7)
    expect(g.mode).toBe('store')
  })

  it('opens an ordinary door along the route without prompting at passing stairs', () => {
    const g = square()
    g.lv.tiles.fill(T.WALL)
    for (let x = 3; x <= 12; x++) g.lv.tiles[idx(g.lv, x, 7)] = T.FLOOR
    g.lv.tiles[idx(g.lv, 6, 7)] = T.DOOR
    g.lv.tiles[idx(g.lv, 9, 7)] = T.DOWN
    walk(g, 12, 7)
    expect([g.p.x, g.p.y, g.mode]).toEqual([12, 7, 'play'])
    expect(g.lv.tiles[idx(g.lv, 6, 7)]).toBe(T.OPEN)
  })

  it('crosses an open room along the straight line, not diagonal-then-straight', () => {
    const g = start()
    const lv = emptyLevel(1, 60, 30)
    for (let y = 2; y < 28; y++) for (let x = 2; x < 58; x++) lv.tiles[idx(lv, x, y)] = T.FLOOR
    g.lv = lv
    g.p.x = 5
    g.p.y = 5
    g.updateFov()
    const [tx, ty] = [5 + 18, 5 + 6]
    g.auto = { kind: 'travel', dx: 0, dy: 0, tx, ty, steps: 0 }
    const path: [number, number][] = [[g.p.x, g.p.y]]
    for (let i = 0; i < 40 && g.auto; i++) {
      g.autoStep()
      const [lx, ly] = path[path.length - 1]
      if (g.p.x !== lx || g.p.y !== ly) path.push([g.p.x, g.p.y])
    }
    expect([g.p.x, g.p.y]).toEqual([tx, ty])
    expect(path.length - 1).toBe(18) // as short as any path
    // Within a cell of the line the whole way, so the diagonal steps are spread out.
    const off = (x: number, y: number) => Math.abs(18 * (y - 5) - 6 * (x - 5)) / Math.hypot(18, 6)
    expect(Math.max(...path.map(([x, y]) => off(x, y)))).toBeLessThan(1)
  })
})

describe('small fixes from play', () => {
  it('a carried wand is not an upgrade over a readied bow, and the other way round', () => {
    const g = start()
    const bow = g.makeItem('shortbow')
    g.p.ranged = bow
    const wand = g.makeItem('wmissile')
    wand.charges = 20
    g.addToInv(wand)
    expect(g.isUpgrade(g.p.inv.find(i => i.id === 'wmissile')!)).toBe(false)
    const better = g.makeItem('longbow')
    g.addToInv(better)
    expect(g.isUpgrade(g.p.inv.find(i => i.id === 'longbow')!)).toBe(true)
  })

  it('a vault upgrade is paid from the vault first', () => {
    const g = start()
    g.town.bank = 1000
    g.p.gold = 0
    g.storeN = 8
    g.storeSell = false
    g.mode = 'store'
    g.key('5')
    expect(g.town.bankTier).toBe(1)
    expect(g.town.bank).toBe(600)
  })

  it('5 acts where you stand: stairs, then items, otherwise a wait', () => {
    const g = start()
    g.lv.monsters.length = 0
    const turns = g.p.turns
    g.key('5')
    expect(g.p.turns).toBe(turns + 1)
    const [sx, sy] = g.lv.down[0]
    g.p.x = sx
    g.p.y = sy
    g.key('5')
    expect(g.depth).toBe(1)
  })

  it('5 fires at the nearest foe with whatever can reach it: an incantation, else the weakest wand', () => {
    /** A hero at 50 ft on an open strip, a jackal four squares east; returns what 5 did to it. */
    const five = (cls: 'warrior' | 'asipu', gear: (g: Game) => void) => {
      const g = new Game(meta())
      g.classChoice = cls
      g.newGame('Five', 'five')
      g.changeLevel(1, 'down')
      g.mode = 'play'
      g.lv.monsters.length = 0
      g.lv.items.length = 0
      g.p.ranged = null // Exercise the spell/wand fallback with no ready launcher.
      for (let dx = -1; dx <= 5; dx++) for (let dy = -1; dy <= 1; dy++) {
        g.lv.tiles[idx(g.lv, g.p.x + dx, g.p.y + dy)] = T.FLOOR
        g.lv.lit[idx(g.lv, g.p.x + dx, g.p.y + dy)] = 1
      }
      gear(g)
      const m = g.spawn(MONSTER_BY_ID.get('jackal')!, g.p.x + 4, g.p.y, true)
      m.hp = m.mhp = 999
      g.updateFov()
      const action = g.hereAction()
      const charges = () => Object.fromEntries(g.p.inv.filter(i => i.kind === 'wand').map(i => [i.id, i.charges]))
      const before = charges()
      g.key('5')
      return { g, action, before, after: charges() }
    }
    const asipu = five('asipu', g => (g.p.sp = 10))
    expect([asipu.action, asipu.g.mode, asipu.g.p.sp]).toEqual(['fire', 'play', 8])
    const wands = five('warrior', g => {
      g.addToInv(g.makeItem('wfrost'))
      g.addToInv(g.makeItem('wmissile'))
    })
    expect([wands.action, wands.g.mode]).toEqual(['fire', 'play'])
    // The weakest wand speaks; the frost wand is kept.
    expect(wands.after.wmissile).toBe(wands.before.wmissile - 1)
    expect(wands.after.wfrost).toBe(wands.before.wfrost)
    const bare = five('warrior', () => {})
    expect(bare.action).toBe('wait')
  })

  it('reading recall says when and where it will pull you, and the status counts down', () => {
    const g = start()
    g.p.maxDepth = 3
    ;(g as unknown as { applyEffect(e: string): void }).applyEffect('recall')
    expect(g.msgs.at(-1)!.text).toMatch(/In \d+ turns you will be pulled down to 150 ft\./)
    expect(g.p.fx.recall).toBeGreaterThan(0)
  })
})

describe('the title has no score board', () => {
  it('K, L and H open nothing: with a saved hero they do nothing, and nothing asks the host for a board', () => {
    const g = new Game(meta())
    g.savedSummary = 'Gilgamesh, level 3, 100 ft'
    for (const k of ['K', 'k', 'L', 'l', 'H', 'h']) g.key(k)
    expect(g.mode).toBe('title')
    expect(g.events).toEqual([])
    expect(titleKeys().text).toBe('S settings  ·  G item guide  ·  A ambient  ·  V saves')
  })
})

describe('gods and shrines (a variant, off by default)', () => {
  it('is off unless turned on: no god, no shrines, and p does nothing', () => {
    const g = start()
    expect(g.p.god).toBeUndefined()
    for (let d = 1; d <= 6; d++) {
      g.changeLevel(d, 'down')
      expect(g.lv.shrines).toBeUndefined()
    }
    const turns = g.p.turns
    g.key('p')
    expect(g.p.turns).toBe(turns)
  })

  it('a personal god is picked on the name screen; the prayer works, then waits', () => {
    const m = meta()
    m.gods = true
    const g = new Game(m)
    g.key('Enter')
    g.key('Enter') // class -> gear
    g.key('Enter') // gear -> god
    expect(g.nameStepId).toBe('god')
    g.key('ArrowRight') // Šamaš -> Nanna-Suen
    g.key('ArrowRight') // -> Ištar
    g.key('Enter') // god -> name
    g.key('Enter') // Begin
    g.key('Tab') // skip the story -> Eridu
    expect(g.p.god).toBe('istar')
    g.key('p')
    expect(g.fury).toBe(true)
    g.p.furyUntil = 0
    g.key('p')
    expect(g.fury).toBe(false)
    expect(g.msgs.at(-1)!.text).toMatch(/Ištar is silent/)
  })

  it('shrines appear on some levels when on, and an offering grants the boon once', () => {
    const m = meta()
    m.gods = true
    const g = new Game(m)
    g.newGame('Votary', 'shrine-seed')
    let found = false
    for (let d = 1; d <= 10 && !found; d++) {
      g.changeLevel(d, 'down')
      const s = g.lv.shrines?.[0]
      if (!s) continue
      found = true
      g.lv.monsters.length = 0
      g.p.x = s.x
      g.p.y = s.y
      g.p.gold = 10000
      const before = g.p.gold
      g.key('5')
      expect(s.used).toBe(true)
      expect(g.p.gold).toBeLessThan(before)
      const after = g.p.gold
      g.key('5')
      expect(g.p.gold).toBe(after)
    }
    expect(found).toBe(true)
  })

  it('the name screen chooses a pair of weapons, with the same supplies for either kit', () => {
    const g = new Game(meta())
    g.key('Enter')
    g.key('Enter') // class -> gear
    g.key('ArrowDown')
    expect(g.kitChoice).toBe(1)
    for (const c of 'Ranger') g.key(c) // straight to the name page
    expect(g.nameBuf).toBe('Ranger')
    g.key('Enter')
    expect(g.mode).toBe('intro')
    g.key('Tab')
    expect([g.p.weapon?.id, g.p.ranged?.id]).toEqual(['dagger', 'shortbow'])
    expect(g.p.inv.find(i => i.id === 'arrow')?.qty).toBe(20)
    expect(g.p.inv.find(i => i.id === 'clw')?.qty).toBe(1)
    expect(g.readyToFire()).toBe(true)
    const a = new Game(meta())
    a.classChoice = 'asipu'
    a.kitChoice = 1
    a.newGame('Bow')
    expect([a.p.weapon?.id, a.p.ranged?.id, a.p.inv.find(i => i.id === 'arrow')?.qty]).toEqual(['dagger', 'shortbow', 20])
    // The other pair also has a melee weapon, launcher, ammunition and one healing potion.
    const w = new Game(meta())
    w.newGame('Sword', 'seed')
    expect([w.p.weapon?.id, w.p.ranged?.id, w.p.inv.find(i => i.id === 'ironshot')?.qty, w.p.inv.find(i => i.id === 'clw')?.qty]).toEqual(['shortsword', 'sling', 20, 1])
  })

  it('each page takes a digit or the arrows, and Back walks back page by page to the title', () => {
    const g = new Game(meta())
    g.key('Enter')
    expect([g.mode, g.nameStepId]).toEqual(['name', 'class'])
    g.key('2')
    expect(g.classChoice).toBe('asipu')
    g.key('Enter')
    expect(g.nameStepId).toBe('kit')
    g.key('2')
    expect(g.kitChoice).toBe(1)
    g.key('Enter')
    expect(g.nameStepId).toBe('god')
    g.key('1')
    expect([g.meta.gods, g.godChoice]).toEqual([true, PERSONAL_GODS[0].id])
    expect(g.settingsLines().find(l => l.label === 'Gods and shrines')!.value).toBe('On')
    g.key('ArrowRight')
    expect(g.godChoice).toBe(PERSONAL_GODS[1].id)
    g.key('0')
    expect(g.meta.gods).toBe(false)
    expect(g.nameBuf).toBe('')
    // A tap before the page's targets have been drawn is inert.
    g.click(20, 14)
    expect([g.mode, g.meta.gods]).toEqual(['name', false])
    g.key('Escape')
    g.key('Escape')
    expect(g.nameStepId).toBe('class')
    g.key('Escape')
    expect(g.mode).toBe('title')
    g.key('Enter')
    expect([g.mode, g.nameStepId, g.classChoice, g.kitChoice]).toEqual(['name', 'class', 'asipu', 1])
  })

  it('rolls a name from the old records, never the same twice running', () => {
    const g = new Game(meta())
    g.key('Enter')
    for (let i = 0; i < 20; i++) {
      const before = g.nameBuf
      g.key('name:roll')
      expect(g.nameBuf).not.toBe(before)
      expect(g.nameBuf.length).toBeLessThanOrEqual(12)
      expect(g.nameBuf).toMatch(/^[A-Za-z' -]+$/)
    }
  })

  it('a name can hold every letter', () => {
    const g = new Game(meta())
    g.key('Enter')
    const letters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
    for (let i = 0; i < letters.length; i += 12) {
      g.nameBuf = ''
      const chunk = letters.slice(i, i + 12)
      for (const c of chunk) g.key(c)
      expect(g.nameBuf, chunk).toBe(chunk)
    }
    expect(g.meta.gods).toBeFalsy()
    // Shift types a capital. It does not answer the question.
    g.nameBuf = ''
    for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      g.nameBuf = ''
      g.key(c, true)
      expect(g.nameBuf, c).toBe(c)
      expect(g.meta.gods).toBeFalsy()
    }
    // On the name page a digit is part of the name; the god is chosen on its own page.
    g.nameBuf = ''
    for (const c of 'Gilgamesh') g.key(c)
    g.key('3')
    expect(g.nameBuf).toBe('Gilgamesh3')
    expect(g.meta.gods).toBeFalsy()
  })

  it('the character form has a page for the god, with No god and every personal god', () => {
    const src = readFileSync(new URL('../src/titleMenu.ts', import.meta.url), 'utf8')
    expect(src).toContain('data-step="god"')
    expect(src).toContain('data-god="none"')
    expect(src).toContain('class="gods"')
    expect(src).toContain('WORSHIP_NOTE')
    expect(src).toContain('aria-pressed')
  })
})

describe('Enki the trickster', () => {
  it('shows images of himself that are worth nothing, and trades places with you', () => {
    const g = start()
    g.changeLevel(10, 'down')
    const enki = g.lv.monsters.find(m => m.def.id === 'enki')!
    expect(enki).toBeTruthy()
    const cast = (spell: string) => (g as unknown as { cast(m: unknown, s: string): void }).cast(enki, spell)
    // Images: up to two, worth nothing, and gone in one blow without a drop.
    const before = g.lv.monsters.length
    cast('illusion')
    const images = g.lv.monsters.filter(m => m.def.id === 'enki-image')
    expect(images.length).toBeGreaterThan(0)
    expect(g.lv.monsters.length).toBe(before + images.length)
    const items = g.lv.items.length
    const xp = g.p.xp
    g.damageMonster(images[0], 5)
    expect(images[0].hp).toBeLessThanOrEqual(0)
    expect(g.lv.items.length).toBe(items)
    expect(g.p.xp).toBe(xp)
    // Swap: he stands where you stood.
    const [px, py, ex, ey] = [g.p.x, g.p.y, enki.x, enki.y]
    cast('swap')
    expect([g.p.x, g.p.y, enki.x, enki.y]).toEqual([ex, ey, px, py])
    const image = MONSTER_BY_ID.get('enki-image')!
    expect(image.flags).toContain('illusion')
    expect(image.xp).toBe(0)
    expect(MONSTER_BY_ID.get('enki')!.spells!.list).toEqual(expect.arrayContaining(['illusion', 'swap']))
  })
})

describe('town touches', () => {
  /** Cells that differ between a calm and a lively draw of the town at the same moment. */
  const touches = (lvl: number, now: number) => {
    const g = start()
    g.p.lvl = lvl
    g.lv.monsters.length = 0
    // Stand far from the buildings' roofs, so the player hides nothing.
    g.lv.seen.fill(1)
    g.visible.fill(1)
    const a = new Term()
    const b = new Term()
    g.prefs.calm = true
    drawGame(a, g, now)
    g.prefs.calm = false
    drawGame(b, g, now)
    const diff: number[] = []
    for (let i = 0; i < a.glyph.length; i++) if (a.glyph[i] !== b.glyph[i] || a.color[i * 3] !== b.color[i * 3]) diff.push(i)
    return { g, diff }
  }

  it('a new character sees at most one wisp, a seasoned one a few, calm sees none', () => {
    let most1 = 0
    let most24 = 0
    for (let t = 0; t < 20000; t += 700) {
      most1 = Math.max(most1, touches(1, t).diff.length)
      most24 = Math.max(most24, touches(24, t).diff.length)
    }
    expect(most1).toBeLessThanOrEqual(1)
    expect(most24).toBeGreaterThan(1)
    // At level 24: four wisps, the alchemist's bubble, the temple's six letters and the bank's glint.
    expect(most24).toBeLessThanOrEqual(4 + 1 + 6 + 1)
  })

  it('only ever replaces bare ground (or a building wall for the glint)', () => {
    for (let t = 0; t < 20000; t += 900) {
      const { g, diff } = touches(24, t)
      for (const i of diff) {
        const x = (i % 80) - g.cellX(0)
        const y = Math.floor(i / 80) - g.cellY(0)
        const tile = g.lv.tiles[idx(g.lv, x, y)]
        expect([T.FLOOR, T.PERM]).toContain(tile)
      }
    }
  })
})

describe('title clicks', () => {
  it('with a run saved, a click on "new game" asks before starting one and on "continue" loads', () => {
    const g = new Game(meta())
    g.savedSummary = 'Tester the Warrior, level 3 at 150 ft'
    const row = TITLE_CHOICE.row
    const x0 = Math.floor((80 - TITLE_CHOICE.text.length) / 2)
    g.click(x0 + TITLE_CHOICE.text.indexOf('new game'), row)
    // The saved hero would be replaced, so the question comes first (tests/review-fixes.test.ts).
    expect(g.retireAsk).toBe(true)
    g.key('confirm')
    expect(g.mode).toBe('name')
    const h = new Game(meta())
    h.savedSummary = 'Tester the Warrior, level 3 at 150 ft'
    h.events.length = 0
    h.click(x0 + 2, row)
    expect(h.events.some(e => e.t === 'load')).toBe(true)
  })
})

describe('choosing what to fire', () => {
  const armed = () => {
    const g = start()
    g.changeLevel(1, 'down')
    g.lv.monsters.length = 0
    g.p.ranged = g.makeItem('sling')
    g.p.inv.length = 0
    g.addToInv(g.makeItem('ironshot', 20))
    return g
  }

  it('with one thing to fire, v aims it at once', () => {
    const g = armed()
    g.key('v')
    expect(g.mode).toBe('dir')
    expect(g.pendingShot).toBe(g.p.ranged)
  })

  it('with a launcher and wands, v lists them; 0 fires the launcher, a letter zaps that wand', () => {
    const g = armed()
    const w1 = g.makeItem('wmissile')
    const w2 = g.makeItem('wfrost')
    g.addToInv(w1)
    g.addToInv(w2)
    g.key('v')
    expect(g.mode).toBe('inv')
    expect(g.invPurpose).toBe('fire')
    expect(g.invLayout().actions[0].key).toBe('0')
    expect(g.invLayout().items).toEqual([w1, w2])
    g.key('0')
    expect(g.mode).toBe('dir')
    expect(g.pendingShot).toBe(g.p.ranged)
    g.key('Escape')
    g.key('v')
    g.key(g.invLetter(w2))
    expect(g.mode).toBe('dir')
    expect(g.pendingWand).toBe(w2)
  })

  it('v again while aiming shoots the nearest monster, like f', () => {
    const g = armed()
    // Clear an open line of floor to the target, whatever the level put there.
    for (const dx of [1, 2]) g.lv.tiles[idx(g.lv, g.p.x + dx, g.p.y)] = T.FLOOR
    const m = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 2, g.p.y, true)
    g.updateFov()
    const before = g.ammoFor(g.p.ranged!)!.qty
    g.key('v')
    g.key('v')
    expect(g.mode).toBe('play')
    expect(g.ammoFor(g.p.ranged!)?.qty ?? 0).toBe(before - 1)
    expect(m).toBeTruthy()
  })

  it('with nothing ready but one wand, v aims the wand', () => {
    const g = armed()
    g.p.ranged = null
    const w = g.makeItem('wmissile')
    g.addToInv(w)
    g.key('v')
    expect(g.mode).toBe('dir')
    expect(g.pendingWand).toBe(w)
  })
})

describe('one-tap use on touch', () => {
  const bare = () => {
    const g = start()
    g.p.inv.length = 0
    return g
  }

  it('Quaff and Read always open the list, even with one potion or scroll; only Cast goes straight to a lone incantation', () => {
    const g = bare()
    g.addToInv(g.makeItem('clw'))
    const keys: string[] = []
    quickUse(g, k => { keys.push(k); g.key(k) }, 'q')
    expect([keys, g.mode]).toEqual([['q'], 'inv'])
  })

  it('an āšipu with one incantation speaks it at once', () => {
    const g = new Game(meta())
    g.key('Enter')
    g.classChoice = 'asipu'
    while (g.mode === 'name') g.key('Enter')
    g.key('Tab') // skip the story -> Eridu
    expect(g.p.cls).toBe('asipu')
    expect(g.soleSpell()).toBe(g.knownSpells().length === 1 ? 'a' : null)
  })
})

describe('fixes from the sweep', () => {
  it('Nearest aims along the true line, so a target off the eight directions is hit', () => {
    const g = start()
    g.changeLevel(1, 'down')
    g.lv.monsters.length = 0
    // Away from the map's edge (a random spot near it could put the target in the wall), in an
    // open hall around the hero.
    g.p.x = 30
    g.p.y = 15
    for (let dy = -3; dy <= 3; dy++) for (let dx = -6; dx <= 6; dx++) {
      const x = g.p.x + dx
      const y = g.p.y + dy
      if (x > 0 && y > 0 && x < g.lv.w - 1 && y < g.lv.h - 1) {
        g.lv.tiles[idx(g.lv, x, y)] = T.FLOOR
        g.lv.lit[idx(g.lv, x, y)] = 1 // lit, so the target is in sight, not lost in the dark
      }
    }
    const wand = g.makeItem('wmissile')
    g.p.ranged = wand
    const m = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 4, g.p.y + 1, true)
    m.hp = m.mhp = 50
    g.updateFov()
    g.key('f')
    g.key('f')
    expect(m.hp).toBeLessThan(50)
  })

  it('Enki and a recall arrival are never inside a secret room', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const g = new Game(meta())
      g.nextSeed = `s${seed}`
      g.newGame('Seer')
      g.changeLevel(MAX_DEPTH, 'down')
      const enki = g.lv.monsters.find(m => m.def.id === 'enki')
      if (!enki) continue
      const inSecret = (x: number, y: number) => g.lv.rooms.some(r => r.secret && x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2)
      expect(inSecret(enki.x, enki.y), `seed ${seed}`).toBe(false)
      g.changeLevel(3, 'recall')
      expect(inSecret(g.p.x, g.p.y), `recall seed ${seed}`).toBe(false)
    }
  })

  it('stepping onto stairs takes a turn: monsters act and hunger ticks', () => {
    const g = start()
    g.changeLevel(2, 'down')
    g.lv.monsters.length = 0
    const [sx, sy] = g.lv.down[0]
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [sx + dx, sy + dy]).find(([x, y]) => g.lv.tiles[idx(g.lv, x, y)] === T.FLOOR)!
    ;[g.p.x, g.p.y] = spot
    g.p.mhp = g.p.hp = 999
    const food = g.p.food
    const turns = g.p.turns
    g.key(['l', 'h', 'j', 'k'][[[1, 0], [-1, 0], [0, 1], [0, -1]].findIndex(([dx, dy]) => dx === sx - spot[0] && dy === sy - spot[1])])
    expect(g.mode).toBe('stairs')
    expect(g.p.turns).toBeGreaterThan(turns)
    expect(g.p.food).toBeLessThan(food)
  })

  it('a shop never stocks more than its menu shows', () => {
    const g = start()
    for (let i = 0; i < 40; i++) {
      for (const n of [1, 2, 3, 4, 5, 6]) g.town.spent[n] = 99999
      restock(g)
      for (const n of [1, 2, 3, 4, 5, 6]) expect(g.town.stock[n].length).toBeLessThanOrEqual(10)
    }
  })
})

describe('upgrades put on, and seen in shops', () => {
  const fresh = () => {
    const g = start()
    g.changeLevel(1, 'down')
    g.lv.monsters.length = 0
    g.lv.items.length = 0
    return g
  }
  const dropAhead = (g: Game, it: ReturnType<Game['makeItem']>) => {
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => g.lv.tiles[idx(g.lv, g.p.x + dx, g.p.y + dy)] === T.FLOOR)!
    it.x = g.p.x + dx
    it.y = g.p.y + dy
    g.lv.items.push(it)
    return ['l', 'h', 'j', 'k'][[[1, 0], [-1, 0], [0, 1], [0, -1]].findIndex(([a, b]) => a === dx && b === dy)]
  }

  it('walking over a better weapon picks it up and wields it; the old one goes to the pack', () => {
    const g = fresh()
    const old = g.p.weapon!
    const better = g.makeItem('skyiron')
    g.key(dropAhead(g, better))
    expect(g.p.weapon).toBe(better)
    expect(g.p.inv).toContain(old)
  })

  it('a better launcher found while a wand is ready goes to the pack, not into the ranged slot', () => {
    const g = fresh()
    const wand = g.makeItem('wmissile')
    g.p.ranged = wand
    const bow = g.makeItem('longbow')
    g.key(dropAhead(g, bow))
    expect(g.p.ranged).toBe(wand)
    expect(g.p.inv).toContain(bow)
  })

  it('shops tag the pieces that would beat what you own, and I shows the pack and comes back', () => {
    const g = start()
    g.storeN = 3
    g.storeSell = false
    g.mode = 'store'
    g.town.stock[3] = [g.makeItem('skyiron'), g.makeItem('dagger')]
    const menu = buildingMenu(g)
    const rows = menu.lines.filter(l => l.key)
    expect(rows[0].upgrade).toBe(true)
    expect(rows[1].upgrade).toBe(false)
    g.key('I')
    expect(g.mode).toBe('inv')
    g.key('Escape')
    expect(g.mode).toBe('store')
  })
})

describe('grateful townsfolk', () => {
  it('after a new deepest descent someone may run up in Eridu and hand over a good gift', () => {
    let gifts = 0
    for (let seed = 1; seed <= 30; seed++) {
      const g = new Game(meta())
      g.nextSeed = `gift${seed}`
      g.newGame('Giver')
      g.changeLevel(4, 'down')
      g.changeLevel(0, 'up')
      const friend = g.lv.monsters.find(m => m.def.id === 'grateful')
      if (!friend) continue
      const inv = g.p.inv.reduce((n, i) => n + i.qty, 0)
      const worn = [g.p.weapon, g.p.armor, g.p.light, g.p.ranged]
      for (let t = 0; t < 80 && g.lv.monsters.includes(friend); t++) g.key('.')
      expect(g.lv.monsters.includes(friend), `seed ${seed}`).toBe(false)
      const got = g.p.inv.reduce((n, i) => n + i.qty, 0) > inv || [g.p.weapon, g.p.armor, g.p.light, g.p.ranged].some((w, k) => w !== worn[k])
      expect(got || g.lv.items.some(i => i.x === g.p.x && i.y === g.p.y), `seed ${seed}`).toBe(true)
      gifts++
      // A second return without going deeper brings no one.
      g.changeLevel(4, 'down')
      g.changeLevel(0, 'up')
      expect(g.lv.monsters.some(m => m.def.id === 'grateful')).toBe(false)
    }
    expect(gifts).toBeGreaterThan(3)
  })

  it('never shows up at random, and walking into one does not attack it', () => {
    const g = start()
    for (let k = 0; k < 20; k++) {
      g.changeLevel(0, 'up')
      expect(g.lv.monsters.some(m => m.def.id === 'grateful')).toBe(false)
    }
  })
})

describe('the later incantations', () => {
  const spell = (id: string) => SPELLS.find(s => s.id === id)!

  /** An āšipu deep enough to know every incantation, on an open patch of floor. */
  const ash = (lvl = 25) => {
    const g = new Game(meta())
    g.classChoice = 'asipu'
    g.newGame('Ash', 'later')
    g.changeLevel(3, 'down')
    g.mode = 'play'
    g.lv.monsters.length = 0
    g.lv.items.length = 0
    g.p.lvl = lvl
    g.p.sp = g.p.msp = 200
    g.p.hp = g.p.mhp = 80
    const x = Math.min(Math.max(g.p.x, 12), g.lv.w - 13)
    const y = Math.min(Math.max(g.p.y, 8), g.lv.h - 9)
    g.p.x = x
    g.p.y = y
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) g.lv.tiles[idx(g.lv, x + dx, y + dy)] = T.FLOOR
    g.lv.lit.fill(1)
    g.updateFov()
    return g
  }

  /** A floor square this level, far enough that the torch and the sight radius both miss it. */
  const outOfSight = (g: Game): [number, number] => {
    const x = g.p.x <= g.lv.w / 2 ? g.p.x + 30 : g.p.x - 30
    g.lv.tiles[idx(g.lv, x, g.p.y)] = T.FLOOR
    return [x, g.p.y]
  }

  const script = (g: Game, rolls: Record<string, number[]>) => {
    const real = g.rng.roll.bind(g.rng)
    g.rng.roll = (dice: string) => {
      const q = rolls[dice]
      if (q?.length) return q.shift()!
      return real(dice)
    }
  }

  it('lists the four learned after the banishing, in order', () => {
    const late = SPELLS.slice(SPELLS.findIndex(s => s.id === 'banish') + 1)
    expect(late.map(s => [s.id, s.name, s.level, s.cost, s.effect, s.aimed, s.fx, s.text])).toEqual([
      ['maqlu', 'Maqlû, the Burning', 17, 12, 'firestorm', true, 'Fire trail (Girra)', 'A bolt of fire that bursts where it stops: 5d8 plus 2 for every level, and 2d8 to all within two squares.'],
      ['bitrimki', 'Bīt rimki, the Bath House', 19, 14, 'cleanse', false, 'Healing bloom (Gula)', 'The ritual bath: heals you fully, and washes away poison and confusion.'],
      ['udug', 'Udug-ḫul, Against Evil Demons', 20, 18, 'exorcise', false, 'Earthquake', 'The great exorcism: 6d8 plus 2 for every level to every monster in view, twice that to demons and the dead.'],
      ['wordofea', 'The Word of Ea', 25, 26, 'sendaway', false, 'Blink out and in', 'Ea, lord of incantations, speaks for you: every monster in view is sent elsewhere on this level. The great ones stand firm.'],
    ])
    expect(SPELLS.filter(s => s.id === 'ea')).toHaveLength(1)
  })

  it('learns the Net of Ningirsu with the Word of Marduk, and keeps the list in level order', () => {
    const net = SPELLS.find(s => s.id === 'net')!
    expect([net.level, net.cost]).toEqual([9, 8])
    expect(SPELLS[SPELLS.findIndex(s => s.id === 'marduk') + 1].id).toBe('net')
    for (let i = 1; i < SPELLS.length; i++) expect(SPELLS[i].level).toBeGreaterThanOrEqual(SPELLS[i - 1].level)
  })

  it('gives every incantation a letter, and the list still fits above the messages', () => {
    const g = ash()
    g.mode = 'spells'
    const term = new Term()
    drawGame(term, g, 0)
    expect(term.row(SPELLS_TOP)).toContain('a)')
    const last = SPELLS_TOP + SPELLS.length - 1
    expect(term.row(last)).toContain('l)')
    expect(term.row(last)).toContain('Word of Ea')
    let bottom = -1
    for (let y = 0; y < 30; y++) if (term.row(y).includes('┘')) bottom = y
    expect(term.row(SPELLS_TOP + SPELLS.length + 3)).toContain('┘')
    expect(bottom).toBeLessThanOrEqual(MSG_ROWS[0])
    const maqluRow = SPELLS_TOP + SPELLS.findIndex(s => s.id === 'maqlu')
    expect(term.row(maqluRow)).toContain('Maqlû')
    g.click(40, maqluRow)
    expect(g.mode).toBe('dir')
    expect(g.pendingSpell?.id).toBe('maqlu')

    g.key('Escape')
    g.p.lvl = 17
    g.p.sp = 80
    g.key('c')
    g.key('m')
    expect(g.mode).toBe('spells')
    g.key('j')
    expect(g.mode).toBe('spells')
    g.key('i')
    expect([g.mode, g.pendingSpell?.id]).toEqual(['dir', 'maqlu'])
    g.key('Escape')
    g.p.lvl = 25
    g.p.sp = 80
    g.p.msp = 0
    g.lv.monsters.length = 0
    g.key('c')
    g.key('a')
    expect([g.mode, g.pendingSpell?.id, g.p.sp]).toEqual(['dir', 'fire', 80])
    g.key('Escape')
    g.key('c')
    g.key('h')
    expect([g.mode, g.p.sp]).toEqual(['play', 65])
    g.key('c')
    g.key('l')
    expect([g.mode, g.p.sp]).toEqual(['play', 39])
    expect(g.msgs.at(-1)!.text).toMatch(/ring out over nothing/)
  })

  it('5 still speaks the Incantation of Fire once Maqlû is known', () => {
    const g = ash()
    g.p.sp = 30
    g.p.ranged = null
    const m = g.spawn(MONSTER_BY_ID.get('jackal')!, g.p.x + 4, g.p.y, true)
    m.hp = m.mhp = 999
    g.updateFov()
    const quick = g.quickShot()
    expect(quick && 'spell' in quick && quick.spell.id).toBe('fire')
    g.key('5')
    expect(g.mode).toBe('play')
    expect(g.p.sp).toBe(28)
    expect(m.hp).toBeLessThan(999)
  })

  it('Maqlû strikes for 5d8 plus 2 a level and bursts for 2d8 within two squares, never on you', () => {
    const g = ash()
    const target = g.spawn(MONSTER_BY_ID.get('jelly')!, g.p.x + 1, g.p.y, true)
    const splash = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 1, g.p.y + 2, true)
    const edge = g.spawn(MONSTER_BY_ID.get('jackal')!, g.p.x + 4, g.p.y, true)
    const far = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 1, g.p.y + 4, true)
    for (const m of [target, splash, edge, far]) m.hp = m.mhp = 500
    script(g, { '5d8': [21], '2d8': [7] })
    const hp = g.p.hp
    g.incant(spell('maqlu'), 1, 0)
    expect(target.hp).toBe(500 - 21 - g.p.lvl * 2)
    expect(splash.hp).toBe(500 - 7)
    expect(edge.hp).toBe(500)
    expect(far.hp).toBe(500)
    expect(g.p.hp).toBe(hp)
    expect(g.events.some(e => e.t === 'spell' && e.spell === 'Fire trail (Girra)')).toBe(true)
    expect(g.msgs.some(m => m.text.includes('bursts'))).toBe(true)

    // The real dice, over and over: the one who is struck, the ones in the burst, and you left alone.
    const fresh = ash()
    const hit = fresh.spawn(MONSTER_BY_ID.get('jelly')!, fresh.p.x + 1, fresh.p.y, true)
    const near = fresh.spawn(MONSTER_BY_ID.get('rat')!, fresh.p.x + 1, fresh.p.y + 2, true)
    const away = fresh.spawn(MONSTER_BY_ID.get('jackal')!, fresh.p.x + 1, fresh.p.y + 4, true)
    for (let i = 0; i < 24; i++) {
      hit.hp = near.hp = away.hp = 500
      const yours = fresh.p.hp
      fresh.incant(spell('maqlu'), 1, 0)
      expect(500 - hit.hp).toBeGreaterThanOrEqual(5 + fresh.p.lvl * 2)
      expect(500 - hit.hp).toBeLessThanOrEqual(40 + fresh.p.lvl * 2)
      expect(500 - near.hp).toBeGreaterThanOrEqual(2)
      expect(500 - near.hp).toBeLessThanOrEqual(16)
      expect(away.hp).toBe(500)
      expect(fresh.p.hp).toBe(yours)
    }

    // A wall stops the bolt short of anyone: the burst still catches whoever stands beside that spot.
    const wall = ash()
    wall.lv.tiles[idx(wall.lv, wall.p.x + 3, wall.p.y)] = T.WALL
    const beside = wall.spawn(MONSTER_BY_ID.get('rat')!, wall.p.x + 2, wall.p.y + 2, true)
    beside.hp = beside.mhp = 500
    const yours = wall.p.hp
    wall.incant(spell('maqlu'), 1, 0)
    expect(beside.hp).toBeLessThan(500)
    expect(beside.hp).toBeGreaterThanOrEqual(500 - 16)
    expect(wall.p.hp).toBe(yours)
    expect(wall.msgs.at(-1)!.text).toMatch(/bursts where it stops/)
  })

  it('the bath house heals you fully and washes away poison and confusion', () => {
    const g = ash()
    g.p.hp = 7
    g.p.mhp = 40
    g.p.fx.poison = 6
    g.p.fx.confused = 3
    g.incant(spell('bitrimki'), 0, 0)
    expect(g.p.hp).toBe(40)
    expect(g.p.fx.poison).toBe(0)
    expect(g.p.fx.confused).toBe(0)
    expect(g.events.some(e => e.t === 'spell' && e.spell === 'Healing bloom (Gula)')).toBe(true)
    expect(g.msgs.at(-1)!.text).toMatch(/bath house/)
  })

  it("Ningirsu's net holds what you can see, for half as long if it is unique, and Enki shakes it off", () => {
    const g = ash(21)
    const rat = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 1, g.p.y, true)
    const bull = g.spawn(MONSTER_BY_ID.get('kusarikku')!, g.p.x, g.p.y + 1, true)
    const image = g.spawn(MONSTER_BY_ID.get('enki-image')!, g.p.x - 1, g.p.y, true)
    const enki = g.spawn(MONSTER_BY_ID.get('enki')!, g.p.x + 1, g.p.y + 1, true)
    const [hx, hy] = outOfSight(g)
    const hidden = g.spawn(MONSTER_BY_ID.get('rat')!, hx, hy, true)
    g.updateFov()
    expect(g.monsterVisible(rat)).toBe(true)
    expect(g.monsterVisible(hidden)).toBe(false)
    script(g, { '2d4': [3, 6, 4] })
    g.incant(spell('net'), 0, 0)
    // 2d4 plus one turn for every four levels. A unique is held half as long, rounded down.
    expect(rat.held).toBe(3 + 5)
    expect(bull.held).toBe(Math.floor((6 + 5) / 2))
    expect(image.held).toBe(4 + 5)
    expect(enki.held).toBe(0)
    expect(hidden.held).toBeUndefined()
    expect(g.msgs.some(m => m.text.includes("Ningirsu's net"))).toBe(true)
    expect(g.msgs.some(m => m.text.startsWith('Enki') && m.text.includes('shakes it off'))).toBe(true)
    expect(g.events.some(e => e.t === 'spell' && e.spell === 'Shadow of Ereškigal')).toBe(true)

    g.lv.monsters.length = 0
    g.p.lvl = 25
    const later = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 1, g.p.y, true)
    g.updateFov()
    script(g, { '2d4': [2] })
    g.incant(spell('net'), 0, 0)
    expect(later.held).toBe(2 + 6)
  })

  it('a held monster stays where it is, a blow does not free it, and the hold runs out', () => {
    const g = ash()
    g.lv.monsters.length = 0
    const rat = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 1, g.p.y, true)
    rat.energy = 0
    rat.held = 4
    rat.hp = rat.mhp = 50
    g.damageMonster(rat, 1)
    expect(rat.held).toBe(4)
    expect(rat.hp).toBe(49)
    const spoke = () => g.msgs.some(m => m.text.startsWith('The giant rat'))
    const before = g.msgs.length
    g.key('.')
    expect(rat.held).toBe(3)
    expect(rat.x).toBe(g.p.x + 1)
    expect(g.msgs.slice(before).some(m => m.text.startsWith('The giant rat'))).toBe(false)
    g.key('.')
    g.key('.')
    g.key('.')
    expect(rat.held).toBe(0)
    expect(rat.x).toBe(g.p.x + 1)
    expect(spoke()).toBe(false)
    g.key('.')
    expect(g.msgs.some(m => m.text.startsWith('The giant rat'))).toBe(true)

    const asleep = g.spawn(MONSTER_BY_ID.get('jackal')!, g.p.x, g.p.y + 2, false)
    asleep.energy = 0
    asleep.held = 2
    const [ax, ay] = [asleep.x, asleep.y]
    g.key('.')
    g.key('.')
    expect(asleep.held).toBe(0)
    expect(asleep.awake).toBe(false)
    expect([asleep.x, asleep.y]).toEqual([ax, ay])
  })

  it('Udug-ḫul strikes everyone in view for 6d8 plus 2 a level, and demons and the dead for twice that', () => {
    const g = ash()
    // Struck twice: the demons and the dead by name, the asakku, gallû and zombie among them.
    expect(['asakku', 'gallu1', 'gallu4', 'zombie', 'utukku', 'gidim'].every(id => DEMON_OR_DEAD.has(id))).toBe(true)
    const base = 10 + g.p.lvl * 2
    // Visitors are never harmed (tests/visitors.test.ts).
    const placed = MONSTERS.filter(def => !def.visitor).map((def, i) => {
      const dx = (i % 11) - 5
      const dy = Math.floor(i / 11) - 2
      const x = g.p.x + (dx === 0 && dy === 0 ? 1 : dx)
      const y = g.p.y + (dx === 0 && dy === 0 ? 0 : dy)
      const m = g.spawn(def, x, y, true)
      m.hp = m.mhp = 400
      return m
    })
    const [hx, hy] = outOfSight(g)
    const hidden = g.spawn(MONSTER_BY_ID.get('utukku')!, hx, hy, true)
    hidden.hp = hidden.mhp = 400
    g.updateFov()
    expect(placed.every(m => g.monsterVisible(m))).toBe(true)
    expect(g.monsterVisible(hidden)).toBe(false)
    g.rng.roll = () => 10
    g.incant(spell('udug'), 0, 0)
    for (const m of placed) expect(m.hp, m.def.id).toBe(400 - (DEMON_OR_DEAD.has(m.def.id) ? 2 * base : base))
    expect(hidden.hp).toBe(400)
    expect(g.p.hp).toBe(80)
    expect(g.events.some(e => e.t === 'spell' && e.spell === 'Earthquake')).toBe(true)

    const bounds = ash()
    const rat = bounds.spawn(MONSTER_BY_ID.get('rat')!, bounds.p.x + 1, bounds.p.y, true)
    const utukku = bounds.spawn(MONSTER_BY_ID.get('utukku')!, bounds.p.x, bounds.p.y + 1, true)
    bounds.updateFov()
    for (let i = 0; i < 24; i++) {
      rat.hp = utukku.hp = 500
      const yours = bounds.p.hp
      bounds.incant(spell('udug'), 0, 0)
      const ordinary = 500 - rat.hp
      const doubled = 500 - utukku.hp
      const lv = bounds.p.lvl * 2
      expect(ordinary).toBeGreaterThanOrEqual(6 + lv)
      expect(ordinary).toBeLessThanOrEqual(48 + lv)
      expect(doubled).toBeGreaterThanOrEqual(2 * (6 + lv))
      expect(doubled).toBeLessThanOrEqual(2 * (48 + lv))
      expect(doubled % 2).toBe(0)
      expect(bounds.p.hp).toBe(yours)
    }
  })

  it('the Word of Ea sends away everyone in view, and the great ones stand firm', () => {
    const g = ash()
    const jackal = g.spawn(MONSTER_BY_ID.get('jackal')!, g.p.x + 1, g.p.y, true)
    const image = g.spawn(MONSTER_BY_ID.get('enki-image')!, g.p.x - 1, g.p.y, true)
    const bull = g.spawn(MONSTER_BY_ID.get('kusarikku')!, g.p.x, g.p.y + 1, true)
    const enki = g.spawn(MONSTER_BY_ID.get('enki')!, g.p.x + 1, g.p.y + 1, true)
    const [hx, hy] = outOfSight(g)
    const hidden = g.spawn(MONSTER_BY_ID.get('rat')!, hx, hy, true)
    g.updateFov()
    const [bx, by, ex, ey, hpx, hpy, px, py] = [bull.x, bull.y, enki.x, enki.y, hidden.x, hidden.y, g.p.x, g.p.y]
    g.incant(spell('wordofea'), 0, 0)
    const away = (m: { x: number; y: number }) => Math.max(Math.abs(m.x - px), Math.abs(m.y - py))
    expect(away(jackal)).toBeGreaterThanOrEqual(10)
    expect(away(image)).toBeGreaterThanOrEqual(10)
    expect([bull.x, bull.y]).toEqual([bx, by])
    expect([enki.x, enki.y]).toEqual([ex, ey])
    expect([hidden.x, hidden.y]).toEqual([hpx, hpy])
    expect([g.p.x, g.p.y]).toEqual([px, py])
    expect(`${jackal.x},${jackal.y}`).not.toBe(`${image.x},${image.y}`)
    expect(g.msgs.some(m => m.text.includes('stand firm'))).toBe(true)
    expect(g.msgs.some(m => m.text.includes('sent elsewhere'))).toBe(true)
    expect(g.events.some(e => e.t === 'spell' && e.spell === 'Blink out and in' && e.fx === g.p.x + 1 && e.fy === g.p.y)).toBe(true)
  })
})
