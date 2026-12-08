import { afterEach, describe, expect, it, vi } from 'vitest'
import { readSaveFile } from '../src/core/savefile'
import { cloneData } from '../src/core/clone'
import { loadMeta, saveMeta } from '../src/core/save'
import { Term } from '../src/core/term'
import { FOOD_MAX, Game, HUNGRY, type Meta } from '../src/game/game'
import { isSaveData, type SaveData } from '../src/game/persist'
import { describeSpot } from '../src/game/look'
import { T } from '../src/game/types'
import { drawGame, savesPage } from '../src/game/view'
import { menuSnapshot } from '../src/menuTransitions'
import { screenReaderPage } from '../src/screenReader'
import oldSave from './fixtures/save-e1c9ab6.json'

// Fixes from an outside code review and play-through (November 16).
const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })
function hero(depth = 0, m: Meta = meta()): Game {
  const g = new Game(m)
  g.classChoice = 'warrior'
  g.newGame('Tester', 'review-fixes', { inherit: false })
  if (depth) g.changeLevel(depth, 'down')
  g.lv.monsters.length = 0
  // A noticed secret door would interrupt a rest; these checks measure whole turns.
  for (let i = 0; i < g.lv.tiles.length; i++) if (g.lv.tiles[i] === T.SECRET) g.lv.tiles[i] = T.WALL
  g.events.length = 0
  return g
}
const screen = (g: Game, compact = false) => {
  const term = new Term()
  drawGame(term, g, 0, compact)
  return Array.from({ length: 30 }, (_, y) => term.row(y)).join('\n')
}
const cues = (g: Game) => g.events.filter(e => e.t === 'cue').map(e => (e as { text: string }).text)

afterEach(() => vi.unstubAllGlobals())

describe('a web view older than Safari 15.4', () => {
  /** Takes away what WebKit gained in 15.4, for as long as `run` lasts. */
  function old<R>(run: () => R): R {
    const hasOwn = Object.hasOwn
    const at = Array.prototype.at
    const uuid = crypto.randomUUID
    vi.stubGlobal('structuredClone', undefined)
    Reflect.deleteProperty(Object, 'hasOwn')
    Reflect.deleteProperty(Array.prototype, 'at')
    Reflect.set(crypto, 'randomUUID', undefined)
    try {
      return run()
    } finally {
      Object.hasOwn = hasOwn
      Object.defineProperty(Array.prototype, 'at', { value: at, writable: true, configurable: true })
      Reflect.set(crypto, 'randomUUID', uuid)
      vi.unstubAllGlobals()
    }
  }

  it('copies saved data whole, sharing nothing with the original', () => {
    const town = { bank: 120, home: [{ id: 'ration', qty: 2 }], stock: { 1: [{ id: 'torch' }] }, special: null, gift: undefined, tiles: new Uint8Array([1, 2, 3]), known: new Set(['clw']), looks: new Map([['clw', { name: 'red' }]]) }
    const copy = old(() => cloneData(town))
    expect(copy).toEqual(town)
    expect('gift' in copy).toBe(true)
    expect(copy.home[0]).not.toBe(town.home[0])
    expect(copy.stock[1]).not.toBe(town.stock[1])
    expect(copy.tiles).not.toBe(town.tiles)
    expect(copy.looks.get('clw')).not.toBe(town.looks.get('clw'))
    // With the browser's own copier present, it is the one used.
    expect(cloneData(town)).toEqual(structuredClone(town))
  })

  it('saves a run, checks it and restores it', () => {
    const out = old(() => {
      const g = hero(1)
      g.say('You are getting hungry.', 0xffffff, 'food')
      const save = JSON.parse(JSON.stringify(g.serialize())) as SaveData
      const valid = isSaveData(save)
      const h = new Game(meta())
      h.restore(save)
      for (let i = 0; i < 5; i++) h.key('.')
      return { valid, turns: h.p.turns - g.p.turns, id: g.runId, tutorial: h.tutorial !== save.tutorial }
    })
    expect(out.valid).toBe(true)
    expect(out.turns).toBe(5)
    expect(out.id).toMatch(/\w{8}/)
    // A copy, as before: the restored run never edits the object it was read from.
    expect(out.tutorial).toBe(true)
  })

  it('leaves an estate at death and hands the house to the heir', () => {
    const out = old(() => {
      const m = meta()
      const g = new Game(m)
      g.newGame('Elder', undefined)
      g.town.bank = 120
      g.hurt(1e9, 'a test')
      const estate = m.estate
      const sameTown = estate?.house?.town === g.town
      g.deathAt = 0
      g.key('Enter')
      if (g.mode === 'intro') g.key('Tab')
      return { mode: g.mode, name: g.p.name, bank: g.town.bank, estateBank: estate?.gold, sameTown }
    })
    expect(out.estateBank).toBe(120)
    expect(out.sameTown).toBe(false)
    expect(out).toMatchObject({ mode: 'play', name: 'Elder II', bank: 120 })
  })

  it('reads a square with several things on it', () => {
    const out = old(() => {
      const g = hero(1)
      // The square beside the hero, lit and in sight.
      const [x, y] = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [g.p.x + dx, g.p.y + dy]).find(([x, y]) => g.lv.tiles[y * g.lv.w + x] === T.FLOOR)!
      g.lv.items.push({ ...g.makeItem('ration'), x, y }, { ...g.makeItem('torch'), x, y })
      g.updateFov()
      return { title: describeSpot(g, x, y).title }
    })
    expect(out.title).toMatch(/torch/i)
  })

  it('still loads the archived e1c9ab6 save', () => {
    const out = old(() => {
      const save = JSON.parse(JSON.stringify(oldSave)) as unknown
      if (!isSaveData(save)) return null
      const g = new Game(meta())
      g.restore(save)
      for (let i = 0; i < 10; i++) g.key('.')
      return { lvl: g.p.lvl, gold: g.p.gold, bank: g.town.bank, mode: g.mode }
    })
    expect(out).toEqual({ lvl: 20, gold: oldSave.p.gold, bank: oldSave.town.bank, mode: 'play' })
  })
})

describe('the family record write', () => {
  it('says whether the record was kept', () => {
    const data = new Map<string, string>()
    let full = false
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (full) throw new Error('Storage full')
        data.set(key, value)
      },
      removeItem: (key: string) => void data.delete(key),
    })
    expect(saveMeta({ deaths: 1, wins: 0, lastName: 'Kept' })).toBe(true)
    full = true
    expect(saveMeta({ deaths: 2, wins: 0, lastName: 'Lost' })).toBe(false)
    expect(loadMeta()).toMatchObject({ deaths: 1, lastName: 'Kept' })
  })
})

describe('an end screen when the family record could not be kept', () => {
  const notice = 'The family record was not saved (a private window, or storage is full). Your last save was kept.'
  const words = (g: Game, compact: boolean) => screen(g, compact).replace(/[│┌┐└┘─\s]+/g, ' ')

  it('says so on the tombstone and on the victory screen, wide and narrow', () => {
    for (const mode of ['dead', 'won'] as const) {
      const g = hero(mode === 'won' ? 10 : 2)
      g.mode = mode
      g.endNotice = notice
      for (const compact of [false, true]) expect(words(g, compact), `${mode} ${compact}`).toContain(notice)
      g.endNotice = ''
      for (const compact of [false, true]) expect(words(g, compact)).not.toContain('family record')
    }
  })

  it('forgets an old notice when the next run ends', () => {
    const g = hero(2)
    g.endNotice = notice
    g.hurt(1e9, 'a test')
    expect(g.mode).toBe('dead')
    expect(g.endNotice).toBe('')
  })
})

describe('the end screens', () => {
  it('K opens nothing on the victory screen (Go on still works) or on the tombstone (the heir still waits)', () => {
    const g = hero(10)
    g.mode = 'won'
    g.deathAt = 0
    // Inside the pause after the end no key counts; after it, K is any other key and nothing asks for a board.
    g.deathAt = Date.now()
    g.key('k')
    expect(g.mode).toBe('won')
    expect(g.events.filter(e => e.t !== 'prefs')).toEqual([])
    g.deathAt = 0
    g.key('g')
    expect(g.mode).toBe('play')
    expect(g.p.victor).toBe(true)

    const elder = new Game(meta())
    elder.newGame('Elder')
    elder.hurt(1e9, 'a test')
    expect(elder.heirWaiting).toBe(true)
    elder.key('K')
    expect(elder.mode).toBe('dead')
    expect(elder.heirWaiting).toBe(true)
  })
})

describe('a dead hero in a save file', () => {
  const file = (run: unknown) => JSON.stringify({ format: 'naqbu-save', version: 1, exportedAt: '2026-11-16T00:00:00.000Z', run, meta: meta() })
  const living = () => JSON.parse(JSON.stringify(hero(1).serialize())) as SaveData

  it('is refused, and the file says why', () => {
    const run = living()
    expect(readSaveFile(file(run)).ok).toBe(true)
    run.p.hp = 0
    expect(isSaveData(run)).toBe(false)
    const read = readSaveFile(file(run))
    expect(read).toEqual({ ok: false, why: "That save's hero is dead, so there is nothing to play. Your saved game has not changed." })
  })

  it('keeps the usual reason for any other damage', () => {
    const run = living()
    run.p.hp = 0
    run.lv.tiles = 'not base64!'
    expect(readSaveFile(file(run))).toEqual({ ok: false, why: "That save's run is damaged, or from an older version of the game." })
  })
})

describe('dying of poison or hunger', () => {
  it('ends the turn at a death by poison: no recall, no other floor', () => {
    const g = hero(2)
    g.p.maxDepth = 4
    g.p.hp = 1
    g.p.fx.poison = 1
    g.p.fx.recall = 1
    g.key('.')
    expect(g.mode).toBe('dead')
    expect(g.p.killedBy).toBe('poison')
    expect(g.depth).toBe(2)
    expect(g.events.some(e => e.t === 'level')).toBe(false)
    expect(g.msgs.at(-1)!.text).toBe('You die.')
    expect(g.msgs.some(m => m.text.includes('yanked') || m.text === 'You feel better.')).toBe(false)
    expect(g.p.fx.recall).toBe(1)
  })

  it('ends the turn at a death by starvation the same way', () => {
    const g = hero(2)
    g.p.hp = 1
    g.p.food = 0
    g.p.turns = 4
    g.p.fx.recall = 1
    g.p.fx.hero = 1
    g.key('.')
    expect(g.mode).toBe('dead')
    expect(g.p.killedBy).toBe('starvation')
    expect(g.depth).toBe(2)
    expect(g.events.some(e => e.t === 'level')).toBe(false)
    expect(g.msgs.at(-1)!.text).toBe('You die.')
  })

  it('still recalls a hero who lives through the turn', () => {
    const g = hero(2)
    g.p.fx.poison = 1
    g.p.fx.recall = 1
    g.key('.')
    expect(g.mode).toBe('play')
    expect(g.depth).toBe(0)
  })
})

describe('the low health label', () => {
  it('says the health you have when it is shown, not the health after the first blow', () => {
    const g = hero(1)
    g.p.mhp = g.p.hp = 45
    g.hurt(33, 'a test')
    expect(cues(g)).toEqual(['Low health: 12'])
    // A second blow in the same turn, before the page has shown anything.
    g.hurt(7, 'a test')
    expect(cues(g)).toEqual(['Low health: 5'])
  })

  it('is dropped when a later blow in the same turn kills', () => {
    const g = hero(1)
    g.p.mhp = g.p.hp = 45
    g.hurt(33, 'a test')
    g.hurt(99, 'a test')
    expect(cues(g)).toEqual(['You died'])
  })
})

describe('a new game over a living saved run', () => {
  function onTitle(): Game {
    const g = new Game(meta())
    g.savedSummary = 'Ea · level 7 Warrior · 300 ft'
    g.events.length = 0
    return g
  }

  it('asks first, naming the hero it would replace', () => {
    const g = onTitle()
    g.key('n')
    expect(g.mode).toBe('saves')
    const page = savesPage(g)
    expect(page.title).toBe('New game')
    expect(page.paragraphs).toEqual([
      'Ea · level 7 Warrior · 300 ft is still alive.',
      "A new hero takes this one's place. The family home, the gold in the bank and a share of the training pass on, as after a death; everything else about this hero is gone. To keep a copy first, use Export in Settings or a slot in Saves.",
    ])
    expect(page.actions).toEqual([{ key: 'confirm', label: 'Yes, start a new hero' }])
    for (const compact of [false, true]) {
      expect(screen(g, compact).replace(/[│┌┐└┘─\s]+/g, ' ')).toContain('is still alive.')
      expect(g.menuTaps?.some(t => t.key === 'confirm')).toBe(true)
    }
    expect(screenReaderPage(g)?.actions.at(-1)).toEqual({ key: 'Escape', label: 'No, keep this hero' })
    expect(g.events.some(e => e.t === 'saves')).toBe(false)
  })

  it('goes back to the title on No, and on to making a character on Yes', () => {
    const g = onTitle()
    g.key('n')
    g.key('Escape')
    expect(g.mode).toBe('title')
    g.key('n')
    // Keys meant for a slot do nothing here.
    for (const k of ['1', 's', 'l', 'd']) g.key(k)
    expect(g.mode).toBe('saves')
    g.key('confirm')
    expect(g.mode).toBe('name')
    // Back out of making the character, and the question is asked again next time.
    g.key('Escape')
    expect(g.mode).toBe('title')
    g.key('n')
    expect(g.mode).toBe('saves')
    g.key('y')
    expect(g.mode).toBe('name')
  })

  it('morphs between the question and the Saves screen as between pages', () => {
    const g = onTitle()
    g.key('n')
    const asked = JSON.stringify(menuSnapshot(g))
    g.key('Escape')
    g.key('V')
    expect(JSON.stringify(menuSnapshot(g))).not.toBe(asked)
    // The Saves screen itself never shows the question.
    expect(savesPage(g).title).toBe('Saves')
  })

  it('does not ask when no run is saved', () => {
    const g = new Game(meta())
    g.key('n')
    expect(g.mode).toBe('name')
  })
})

describe('a long rest', () => {
  it('says before it starts what it may cost, and that it can be cut short', () => {
    const g = hero(1)
    g.p.lvl = 3
    g.p.mhp = 45
    g.p.hp = 34
    g.p.food = FOOD_MAX
    g.regen = 0
    g.key('R')
    const said = g.msgs.at(-1)!.text
    expect(said).toBe('You begin resting: about 165 turns and a quarter of a meal, unless disturbed.')
    const t0 = g.p.turns
    for (let i = 0; i < 500 && g.auto; i++) g.autoStep()
    expect(g.p.hp).toBe(45)
    // The estimate is the real rule: within a regeneration step of what the rest then took.
    expect(Math.abs(g.p.turns - t0 - 165)).toBeLessThanOrEqual(15)
    expect(g.msgs.at(-1)!.text).toMatch(/^You feel rested after \d+ turns; it cost a quarter of a meal\.$/)
  })

  it('says so when hunger will end the rest first', () => {
    const g = hero(1)
    g.p.lvl = 3
    g.p.mhp = 45
    g.p.hp = 5
    g.p.food = HUNGRY + 200
    g.key('R')
    expect(g.msgs.at(-1)!.text).toBe('You begin resting. Hunger will stop it before you are whole.')
  })

  it('says nothing about cost when there is nothing to heal', () => {
    const g = hero(1)
    g.key('R')
    expect(g.msgs.at(-1)!.text).toBe('You begin resting.')
  })
})
