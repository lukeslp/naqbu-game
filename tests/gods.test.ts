import { describe, expect, it } from 'vitest'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { PERSONAL_GODS, PRAYER_COOLDOWN, SAMAS_LIGHT_RADIUS, SAMAS_LIGHT_TURNS, SAMAS_MAP_RADIUS } from '../src/game/data/gods'
import { Game, XP_TABLE } from '../src/game/game'
import { historyWrap } from '../src/game/history'
import { isSaveData } from '../src/game/persist'
import { T } from '../src/game/types'
import { emptyLevel, idx } from '../src/game/mapgen'
import { lessonPages, lessonScreen } from '../src/game/tutorials'
import { drawGame, statusParts } from '../src/game/view'
import { CHARSET, Term } from '../src/core/term'
import { screenReaderPage } from '../src/screenReader'

function votary(): Game {
  const g = new Game({ deaths: 0, wins: 0, lastName: '', gods: true })
  g.classChoice = 'asipu'
  g.newGame('Votary', 'gods-scale', { inherit: false })
  g.changeLevel(1, 'down')
  g.lv.monsters.length = 0
  g.p.gold = 100000
  return g
}

function offer(g: Game, god: string): boolean {
  g.lv.tiles[idx(g.lv, g.p.x, g.p.y)] = T.SHRINE
  g.lv.shrines = [{ x: g.p.x, y: g.p.y, god, used: false }]
  return g.offerAtShrine()
}

function hit(g: Game): number {
  const target = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 1, g.p.y, true)
  target.hp = target.mhp = 10000
  g.rng.chance = p => p > 0.5 // Hit without a critical blow.
  g.attack(target)
  return 10000 - target.hp
}

function sunlitHero(): Game {
  const g = votary()
  g.p.god = 'samas'
  g.lv = emptyLevel(1, 55, 55)
  g.lv.tiles.fill(T.FLOOR)
  g.p.x = g.p.y = 27
  g.detectUntil = -1
  g.updateFov()
  return g
}

describe('Šamaš shows the way', () => {
  it('maps exactly twenty squares locally and gives moving light without seeing through walls', () => {
    const g = sunlitHero()
    const { x, y } = g.p
    for (let wallY = 0; wallY < g.lv.h; wallY++) g.lv.tiles[idx(g.lv, x + 5, wallY)] = T.WALL
    const hidden = g.spawn(MONSTER_BY_ID.get('rat')!, x + 6, y, true)
    hidden.hp = hidden.mhp = 100
    g.updateFov()
    expect(g.canSee(x - SAMAS_LIGHT_RADIUS, y)).toBe(false)
    expect(g.pray()).toBe(true)
    expect(g.lv.seen[idx(g.lv, x - SAMAS_MAP_RADIUS, y - SAMAS_MAP_RADIUS)]).toBe(1)
    expect(g.lv.seen[idx(g.lv, x - SAMAS_MAP_RADIUS - 1, y)]).toBe(0)
    expect(g.lv.seen[idx(g.lv, x + 6, y)]).toBe(1)
    expect(g.canSee(x + 6, y)).toBe(false)
    expect(g.monsterVisible(hidden)).toBe(false)
    expect(hidden.hp).toBe(100)
    expect(g.canSee(x - SAMAS_LIGHT_RADIUS, y)).toBe(true)
    expect(g.canSee(x - SAMAS_LIGHT_RADIUS - 1, y)).toBe(false)
    g.p.x -= 5
    g.updateFov()
    expect(g.canSee(g.p.x - SAMAS_LIGHT_RADIUS, y)).toBe(true)
    expect(g.msgs.some(m => m.text.includes('within 20 squares') && m.text.includes('60 turns') && m.text.includes('400 turns'))).toBe(true)
  })

  it('counts sixty turns from the prayer and keeps its separate four-hundred-turn cooldown', () => {
    const g = sunlitHero()
    const normal = g.lightRadius()
    g.key('p')
    expect(g.p.turns).toBe(1)
    expect(g.sunlightTurns()).toBe(SAMAS_LIGHT_TURNS - 1)
    expect(g.prayerWait()).toBe(PRAYER_COOLDOWN - 1)
    expect(statusParts(g).map(([label]) => label)).toContain('Sunlight 59')
    const before = structuredClone(g.p)
    const rng = g.rng.state
    g.key('p')
    expect(g.p).toEqual(before)
    expect(g.rng.state).toBe(rng)
    expect(g.msgs.at(-1)?.text).toContain('399 turns')
    for (let turn = 1; turn < SAMAS_LIGHT_TURNS; turn++) g.key('.')
    expect(g.sunlightTurns()).toBe(0)
    expect(g.lightRadius()).toBe(normal)
    expect(g.canSee(g.p.x - SAMAS_LIGHT_RADIUS, g.p.y)).toBe(false)
    expect(statusParts(g).some(([label]) => label.startsWith('Sunlight'))).toBe(false)
    expect(g.msgs.filter(m => m.text.includes('sunlight fades'))).toHaveLength(1)
    expect(g.prayerWait()).toBe(PRAYER_COOLDOWN - SAMAS_LIGHT_TURNS)
    g.p.turns = PRAYER_COOLDOWN - 1
    g.key('p')
    expect(g.msgs.at(-1)?.text).toContain('1 turns')
    expect(g.p.turns).toBe(PRAYER_COOLDOWN - 1)
    g.key('.')
    expect(g.prayerWait()).toBe(0)
    g.key('p')
    expect(g.p.prayedAt).toBe(PRAYER_COOLDOWN)
    expect(g.sunlightTurns()).toBe(SAMAS_LIGHT_TURNS - 1)
  })

  it('never reduces a stronger light or the town’s daylight', () => {
    const g = sunlitHero()
    g.p.lightBonus = 20
    const radius = g.lightRadius()
    expect(radius).toBeGreaterThan(SAMAS_LIGHT_RADIUS)
    g.pray()
    expect(g.lightRadius()).toBe(radius)
    g.lv.depth = 0
    expect(g.lightRadius()).toBe(30)
  })

  it.each([20, SAMAS_LIGHT_TURNS, SAMAS_LIGHT_TURNS + 1])('restores a prayer at turn %i using only existing save fields', turns => {
    const g = sunlitHero()
    g.pray()
    g.p.turns = turns
    const saved = JSON.parse(JSON.stringify(g.serialize()))
    expect(isSaveData(saved)).toBe(true)
    const resumed = new Game({ deaths: 0, wins: 0, lastName: '', gods: false })
    resumed.restore(saved)
    expect(resumed.sunlightTurns()).toBe(Math.max(0, SAMAS_LIGHT_TURNS - turns))
    expect(resumed.lightRadius()).toBe(turns < SAMAS_LIGHT_TURNS ? SAMAS_LIGHT_RADIUS : 3)
    expect(resumed.prayerWait()).toBe(PRAYER_COOLDOWN - turns)
    const messages = resumed.msgs.filter(m => m.text.includes('sunlight fades')).length
    resumed.key('.')
    expect(resumed.msgs.filter(m => m.text.includes('sunlight fades'))).toHaveLength(messages)
    expect(Object.keys(resumed.p).filter(key => /sunlight|samas/i.test(key))).toEqual([])
  })

  it.each([undefined, -PRAYER_COOLDOWN, -1, 1])('does not treat an absent, unused or future prayer (%s) as sunlight', prayedAt => {
    const g = sunlitHero()
    g.p.prayedAt = prayedAt
    expect(g.p.turns).toBe(0)
    expect(g.sunlightTurns()).toBe(0)
    expect(g.lightRadius()).toBe(3)
  })

  it.each(['suen', 'unknown', undefined])('does not give sunlight to %s', god => {
    const g = sunlitHero()
    g.p.god = god
    g.p.prayedAt = 0
    expect(g.sunlightTurns()).toBe(0)
    expect(g.lightRadius()).toBe(2)
  })
})

describe('Your god reader', () => {
  it('uses this hero’s god and actual readiness, even when the next-game preference differs', () => {
    const g = votary()
    g.p.god = 'gula'
    g.godChoice = 'samas'
    g.meta.gods = false
    g.key('god:info')
    expect(g.lessonTopic).toBe('god')
    expect(lessonScreen(g).status).toBe('Ready to pray')
    const god = PERSONAL_GODS.find(god => god.id === 'gula')!
    const words = lessonPages(g, 'god')[0].join(' ')
    expect(words).toContain(god.name)
    expect(words).toContain(god.gift)
    expect(words).toContain(god.prayer)
    expect(words).not.toContain('Šamaš')
    g.p.prayedAt = g.p.turns
    expect(lessonScreen(g).status).toBe('Next prayer in 400 turns')
  })

  it.each([undefined, 'unknown'])('shows no personal god for %s without inventing a gift or prayer', god => {
    const g = votary()
    g.p.god = god
    g.key('god:info')
    expect(lessonScreen(g).status).toBe('No personal god')
    expect(lessonPages(g, 'god')[0].join(' ')).toContain('This hero has no personal god.')
    expect(lessonPages(g, 'god')[0].join(' ')).not.toMatch(/Gift:|Prayer:|Šamaš/)
  })

  it.each(['Escape', 'Backspace', 'Enter'])('closes with %s without spending turns or changing hints, lessons, pending advice or the run', close => {
    const g = sunlitHero()
    g.tutorialOwner = g.legacyRun = true
    g.tutorial.pending = 'backup'
    g.tutorial.newSpells = ['light']
    g.events.length = 0
    const before = structuredClone({ p: g.p, lv: g.lv, rng: g.rng.state, town: g.town, meta: g.meta, prefs: g.prefs, tutorial: g.tutorial })
    g.key('god:info')
    expect(lessonScreen(g).actions).toEqual([{ key: 'Escape', label: 'Close' }])
    for (const forbidden of ['hints:off', 'export', 'p', 'ArrowRight']) g.key(forbidden)
    expect(g.mode).toBe('lesson')
    g.key(close)
    expect(g.mode).toBe('play')
    expect({ p: g.p, lv: g.lv, rng: g.rng.state, town: g.town, meta: g.meta, prefs: g.prefs, tutorial: g.tutorial }).toEqual(before)
    expect(g.events).toEqual([])
  })

  it('opens as the sixth Descent guide topic and goes back through the guide to Help', () => {
    const g = votary()
    g.mode = 'help'
    g.key('D')
    expect(lessonScreen(g).actions[5]).toEqual({ key: 'lesson:god', label: '6. Your god' })
    g.key('6')
    expect(g.lessonTopic).toBe('god')
    expect(lessonScreen(g).actions).toEqual([{ key: 'Escape', label: 'Back to guide' }])
    g.key('Escape')
    expect(g.lessonTopic).toBeNull()
    g.key('Escape')
    expect(g.mode).toBe('help')
    expect(g.meta.lessons ?? []).not.toContain('god')
  })

  it.each([false, true])('shares the active sunlight reader with the terminal and assistive technology (compact %s)', compact => {
    const g = sunlitHero()
    g.key('p')
    g.key('god:info')
    drawGame(new Term(), g, 0, compact)
    const page = lessonScreen(g)
    expect(page.paragraphs.join(' ')).toContain('Sunlight: 59 turns remaining')
    expect(page.status).toBe('Next prayer in 399 turns')
    expect(screenReaderPage(g, compact)?.paragraphs).toEqual(page.paragraphs)
    expect(screenReaderPage(g, compact)?.actions).toEqual(page.actions)
    const rows = page.paragraphs.reduce((n, paragraph) => n + historyWrap(paragraph, 36).length + 1, 4)
    expect(rows).toBeLessThanOrEqual(28)
    expect([...page.paragraphs.join('')].filter(ch => !CHARSET.includes(ch))).toEqual([])
  })
})

describe('gifts that grow with the hero', () => {
  it('keeps Nidaba’s prayer ready when a full pack cannot hold her rations', () => {
    const g = votary()
    g.p.god = 'nidaba'
    g.p.inv = Array.from({ length: g.packSize() }, () => g.makeItem('dagger'))
    const before = structuredClone(g.p)
    const rng = g.rng.state
    g.key('p')
    expect(g.p).toEqual(before)
    expect(g.rng.state).toBe(rng)
    expect(g.msgs.at(-1)!.text).toContain('Make room in your pack')
    expect(g.msgs.at(-1)!.text).toContain('pray again')

    // Making one slot available lets the same prayer succeed immediately.
    g.p.inv.pop()
    g.key('p')
    expect(g.p.inv.find(it => it.id === 'ration')?.qty).toBe(2)
    expect(g.p.inv).toHaveLength(g.packSize())
    expect(g.p.turns).toBe(before.turns + 1)
    expect(g.p.prayedAt).toBe(before.turns)
  })

  it('adds Nidaba’s two rations to an existing stack even when every pack slot is filled', () => {
    const g = votary()
    g.p.god = 'nidaba'
    const rations = g.makeItem('ration', 3)
    g.p.inv = [rations, ...Array.from({ length: g.packSize() - 1 }, () => g.makeItem('dagger'))]
    expect(g.packFull()).toBe(true)
    const turn = g.p.turns
    g.key('p')
    expect(rations.qty).toBe(5)
    expect(g.p.inv).toHaveLength(g.packSize())
    expect(g.p.turns).toBe(turn + 1)
    expect(g.p.prayedAt).toBe(turn)
    expect(g.msgs.some(m => m.text === 'Nidaba fills your sack with bread.')).toBe(true)
  })

  it.each([
    { level: 1, mhp: 16, turns: 17, healed: 1, foodPerRecovery: 78 },
    { level: 16, mhp: 160, turns: 10, healed: 10, foodPerRecovery: 16 },
    { level: 25, mhp: 240, turns: 10, healed: 20, foodPerRecovery: 21 },
  ])('Gula doubles recovery at level $level and pays for every healed point', ({ level, mhp, turns, healed, foodPerRecovery }) => {
    const ordinary = votary()
    const blessed = votary()
    blessed.p.god = 'gula'
    for (const g of [ordinary, blessed]) {
      g.p.lvl = level
      g.p.mhp = mhp
      g.p.hp = 1
      g.p.food = 7500
      for (let i = 0; i < turns; i++) g.key('.')
    }
    expect(ordinary.p.hp).toBe(1 + healed)
    expect(blessed.p.hp).toBe(1 + healed * 2)
    const recoveries = level === 1 ? 1 : turns / 2
    expect(ordinary.p.food).toBe(7500 - turns - recoveries * foodPerRecovery)
    expect(blessed.p.food).toBe(7500 - turns - recoveries * foodPerRecovery * 2)
  })

  it('keeps Gula’s partial recovery through a save and does not bank old full-health turns', () => {
    const g = votary()
    g.p.god = 'gula'
    g.p.hp = 1
    for (let i = 0; i < 9; i++) g.key('.')
    const saved = JSON.parse(JSON.stringify(g.serialize()))
    const resumed = new Game({ deaths: 0, wins: 0, lastName: '' })
    resumed.restore(saved)
    for (let i = 0; i < 8; i++) { g.key('.'); resumed.key('.') }
    expect([g.p.hp, resumed.p.hp]).toEqual([3, 3])
    expect(resumed.p.food).toBe(g.p.food)
    resumed.regen = 10000 // Old saves could count every turn spent at full health.
    resumed.p.lvl = 16
    resumed.p.hp = 1
    resumed.key('.')
    expect(resumed.p.hp).toBe(2)
    expect(resumed.regen).toBe(0)
  })

  it('Ištar’s prayer adds percentages, survives a save, and expires without removing potion effects', () => {
    const g = votary()
    g.p.god = 'istar'
    g.p.armor = g.makeItem('lapismail')
    g.p.armor.ac = 1
    g.rng.roll = () => 20
    expect(hit(g)).toBe(24)
    expect(g.pray()).toBe(true)
    expect(g.fury).toBe(true)
    expect(statusParts(g).map(([label]) => label)).toContain('Fury ▪▪▪▪')
    expect([g.p.fx.hero, g.p.fx.bless]).toEqual([0, 0])
    expect(hit(g)).toBe(28)
    expect(g.playerAC()).toBe(24)
    const target = g.lv.monsters[0]
    target.def = { ...target.def, ac: 28 }
    const chances: number[] = []
    g.rng.chance = p => { chances.push(p); return false }
    g.attack(target)
    expect(chances[0]).toBeCloseTo(0.6)
    const saved = JSON.parse(JSON.stringify(g.serialize()))
    expect(isSaveData(saved)).toBe(true)
    const resumed = new Game({ deaths: 0, wins: 0, lastName: '' })
    resumed.restore(saved)
    expect(resumed.fury).toBe(true)
    expect(resumed.playerAC()).toBe(24)
    resumed.lv.monsters.length = 0
    resumed.p.fx.hero = resumed.p.fx.bless = 30
    resumed.p.turns = 19
    resumed.key('.')
    expect(resumed.fury).toBe(false)
    expect(statusParts(resumed).some(([label]) => label.startsWith('Fury'))).toBe(false)
    expect([resumed.p.fx.hero, resumed.p.fx.bless]).toEqual([29, 29])
    expect(resumed.playerAC()).toBe(25)
    expect(resumed.msgs.some(m => m.text === 'Ištar\'s battle fury leaves you.')).toBe(true)
    for (const furyUntil of [-1, 1.5, Infinity, NaN, 'twenty']) {
      expect(isSaveData({ ...saved, p: { ...saved.p, furyUntil } })).toBe(false)
    }
  })

  it.each([16, 161])('Gula’s prayer restores half of %i maximum health and cures poison', mhp => {
    const g = votary()
    g.p.god = 'gula'
    g.p.mhp = mhp
    g.p.hp = 1
    g.p.fx.poison = 8
    g.pray()
    expect(g.p.hp).toBe(1 + Math.ceil(mhp * 0.5))
    expect(g.p.fx.poison).toBe(0)
    g.p.prayedAt = -400
    g.pray()
    expect(g.p.hp).toBe(mhp)
  })

  it.each(['samas', 'nergal'])('%s’s prayer scales with the foe’s full health', god => {
    const g = votary()
    g.p.god = god
    g.p.x = 10
    g.p.y = 10
    g.lv.tiles.fill(T.FLOOR)
    g.lv.lit.fill(1)
    const foes = [
      { glyph: 'r', hp: 20, expected: 4 },
      { glyph: 'r', hp: 200, expected: 40 },
      { glyph: 'G', hp: 200, expected: god === 'samas' ? 80 : 40 },
    ].map(({ glyph, hp, expected }, i) => {
      const monster = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + i + 1, g.p.y, true)
      monster.def = { ...monster.def, glyph }
      monster.hp = monster.mhp = hp
      return { monster, hp, expected }
    })
    g.updateFov()
    expect(foes.every(({ monster }) => g.monsterVisible(monster))).toBe(true)
    expect(g.pray()).toBe(true)
    for (const { monster, hp, expected } of foes) expect(monster.hp).toBe(hp - expected)
  })

  it('ordinary heroism and blessing still use their own effects', () => {
    const g = votary()
    g.p.god = 'nabu'
    g.p.hp = 1
    g.rng.roll = () => 4
    const hero = g.makeItem('heroism')
    const blessing = g.makeItem('bless')
    g.addToInv(hero)
    g.addToInv(blessing)
    g.useItem(hero)
    g.useItem(blessing)
    expect(g.p.fx.hero).toBeGreaterThanOrEqual(25)
    expect(g.p.fx.bless).toBeGreaterThanOrEqual(12)
    expect(g.p.hp).toBe(11)
    expect(g.playerAC()).toBe(7) // Robe (2) plus the scroll's five armor.
    expect(hit(g)).toBe(7) // A blow of four plus the potion's three damage.
    expect(g.fury).toBe(false)
    expect(g.p.furyUntil).toBeUndefined()
  })

  it('Ištar and shrine damage grow with a stronger weapon without rewriting its enchantment', () => {
    const g = votary()
    g.p.god = 'istar'
    g.p.weapon = g.makeItem('dagger')
    g.p.weapon.dmg = 1 // A flat gift or enchantment from an older run stays intact.
    g.rng.roll = dice => dice === '1d4' ? 4 : 20
    expect(hit(g)).toBe(6) // (4 + 1) × 1.2
    expect(offer(g, 'girra')).toBe(true)
    expect(offer(g, 'zababa')).toBe(true)
    expect(g.p.weapon.dmg).toBe(1)
    expect(hit(g)).toBe(7) // Personal and shrine gifts add: +40%.
    g.p.weapon = g.makeItem('mittu')
    g.p.weapon.dmg = 10
    expect(hit(g)).toBe(42) // (20 + 10) × 1.4, with the new weapon.
  })

  it('accuracy is a share of the existing hit chance, with the usual upper limit', () => {
    const g = votary()
    g.p.god = 'ninurta'
    const target = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 1, g.p.y, true)
    target.def = { ...target.def, ac: 28 } // The ordinary chance is 50%.
    const chances: number[] = []
    g.rng.chance = p => { chances.push(p); return false }
    g.attack(target)
    expect(chances.at(-1)).toBeCloseTo(0.55)
    offer(g, 'zababa')
    g.attack(target)
    expect(chances.at(-1)).toBeCloseTo(0.6)
    g.p.weapon!.hit = 100
    g.attack(target)
    expect(chances.at(-1)).toBe(0.96)
  })

  it('armor and light gifts follow stronger gear, while old flat gifts survive', () => {
    const g = votary()
    g.p.armor = g.makeItem('robe')
    g.p.armor.ac = 1
    offer(g, 'ningiszida')
    expect(g.playerAC()).toBe(4) // ceil((2 + 1) × 1.1)
    g.p.armor = g.makeItem('lapismail')
    g.p.armor.ac = 1
    expect(g.playerAC()).toBe(22)
    g.p.fx.bless = 1
    expect(g.playerAC()).toBe(27)
    g.p.god = 'samas'
    g.p.lightBonus = 1
    offer(g, 'nuska')
    expect(g.lightRadius()).toBe(4) // ceil(2 × 1.5) + the old extra square.
    g.p.light = g.makeItem('nurustone')
    expect(g.lightRadius()).toBe(9)
    offer(g, 'nuska')
    expect(g.p.boons?.light).toBe(0.5)
    const gold = g.p.gold
    expect(offer(g, 'nuska')).toBe(false)
    expect(g.p.gold).toBe(gold)
  })

  it("An's health gift follows every later level and survives a save without compounding", () => {
    const g = votary()
    g.p.mhp += 6 // An's old flat gift is part of this hero's existing strength.
    g.p.hp = g.p.mhp - 4
    const base = g.p.mhp
    expect(offer(g, 'an')).toBe(true)
    expect(g.p.baseMhp).toBe(base)
    expect(g.p.mhp).toBe(Math.ceil(base * 1.2))
    expect(g.p.mhp - g.p.hp).toBe(4)
    const saved = JSON.parse(JSON.stringify(g.serialize()))
    expect(isSaveData(saved)).toBe(true)
    const resumed = new Game({ deaths: 0, wins: 0, lastName: '' })
    resumed.restore(saved)
    for (const game of [g, resumed]) {
      game.rng.int = () => 4
      game.gainXp(XP_TABLE[3])
      expect(game.p.baseMhp).toBe(base + 8)
      expect(game.p.mhp).toBe(Math.ceil((base + 8) * 1.2))
      expect(game.p.mhp - game.p.hp).toBe(4)
      expect(offer(game, 'an')).toBe(true)
      expect(game.p.mhp).toBe(Math.ceil((base + 8) * 1.4))
      expect(game.p.mhp - game.p.hp).toBe(4)
      const potion = game.makeItem('heroism')
      game.addToInv(potion)
      game.useItem(potion)
      expect(game.p.baseMhp).toBe(base + 8)
      expect(game.p.hp).toBe(game.p.mhp)
    }
    expect(resumed.p).toEqual(g.p)
  })

  it('Iškur restores half of each kind of wand’s greatest starting charge', () => {
    const g = votary()
    const missile = g.makeItem('wmissile')
    const frost = g.makeItem('wfrost')
    missile.charges = frost.charges = 1
    g.p.ranged = missile
    g.p.inv.push(frost)
    offer(g, 'iskur')
    expect([missile.charges, frost.charges]).toEqual([8, 6])
  })

  it('old saves keep their flat gifts; a new hero has no shrine gifts from the last run', () => {
    const g = votary()
    g.p.weapon!.dmg += 1
    g.p.armor!.ac += 1
    g.p.lightBonus = 2
    g.p.mhp += 6
    const old = JSON.parse(JSON.stringify(g.serialize()))
    expect(old.p.boons).toBeUndefined()
    expect(isSaveData(old)).toBe(true)
    const resumed = new Game({ deaths: 0, wins: 0, lastName: '' })
    resumed.restore(old)
    expect(resumed.p).toEqual(g.p)
    offer(resumed, 'an')
    offer(resumed, 'girra')
    resumed.newGame('Next', 'next', { inherit: false })
    expect(resumed.p.boons).toBeUndefined()
    expect(resumed.p.baseMhp).toBeUndefined()
  })
})
