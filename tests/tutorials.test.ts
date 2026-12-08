import { describe, expect, it } from 'vitest'
import { CHARSET, Term } from '../src/core/term'
import { makeSaveFile, readSaveFile } from '../src/core/savefile'
import { Game, type Meta, XP_TABLE } from '../src/game/game'
import { isSaveData } from '../src/game/persist'
import { LESSONS, isLesson, isTutorialRun, lessonPages, lessonScreen, newTutorialRun } from '../src/game/tutorials'
import { HOME, HOME_SLOTS, HOME_UPGRADE, OBELISK_COST, PACK_SLOTS, PACK_UPGRADE } from '../src/game/town'
import { drawGame } from '../src/game/view'
import { screenReaderPage } from '../src/screenReader'

const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })

function game(record = meta(), owner = true, cls: 'warrior' | 'asipu' = 'warrior'): Game {
  const g = new Game(record)
  g.classChoice = cls
  g.tutorialOwner = owner
  g.newGame('Learner', 'lessons-without-turns')
  g.events.length = 0
  return g
}

/** Reader preferences and family acknowledgements may change; the living world must not. */
function world(g: Game) {
  const data = g.serialize()
  return structuredClone({
    runId: data.runId, rng: data.rng, p: data.p, lv: data.lv, town: data.town, known: data.known,
    killedUniques: data.killedUniques, visited: data.visited,
    regen: data.counters.regen, spRegen: data.counters.spRegen, paraImmune: data.counters.paraImmune,
    detectUntil: data.counters.detectUntil, uid: data.counters.uid,
    pendingWand: g.pendingWand, pendingShot: g.pendingShot, pendingSpell: g.pendingSpell,
  })
}

describe('advice when it becomes useful', () => {
  it('offers backup advice on the fourth floor, without forcing the reader open', () => {
    const g = game()
    g.p.gold = 0
    g.changeLevel(3, 'down')
    expect(g.tutorial.pending).toBeNull()
    g.changeLevel(4, 'down')
    expect(g.tutorial.pending).toBe('backup')
    expect(g.tutorial.offered).toBe(true)
    expect(g.mode).toBe('play')
    expect(g.meta.lessons ?? []).not.toContain('backup')
  })

  it.each([499, 500, 501])('checks %i carried gold on a town return', gold => {
    const g = game()
    g.changeLevel(1, 'down')
    g.p.gold = gold
    g.changeLevel(0, 'up')
    expect(g.tutorial.pending).toBe(gold >= 500 ? 'backup' : null)
    expect(g.mode).toBe('play')
  })

  it('does not count banked gold, character levels, or gaining gold while already in town', () => {
    const g = game()
    g.p.gold = 499
    g.town.bank = 10000
    g.gainXp(XP_TABLE[5], true)
    expect(g.tutorial.pending).toBeNull()
    g.changeLevel(1, 'down')
    g.changeLevel(0, 'up')
    expect(g.tutorial.pending).toBeNull()
    g.p.gold = 500
    g.refreshHomeTip()
    expect(g.tutorial.pending).toBeNull()
  })

  it('keeps a qualifying invitation after shopping and merges simultaneous qualifying events', () => {
    const g = game()
    g.changeLevel(4, 'down')
    g.p.gold = 500
    g.changeLevel(0, 'up')
    g.p.gold = 0
    g.refreshHomeTip()
    expect(g.tutorial.pending).toBe('backup')
    expect(g.tutorial.offered).toBe(true)
    expect(g.mode).toBe('play')
  })

  it('does not teach or complete topics for an unowned demonstration', () => {
    const g = game(meta(), false)
    g.changeLevel(4, 'down')
    expect(g.tutorial.pending).toBeNull()
    g.openLesson('backup', true)
    g.key('Enter')
    g.key('Enter')
    expect(g.meta.lessons ?? []).not.toContain('backup')
    const lab = game()
    lab.newGame('Lab', 'not-an-estate', { inherit: false })
    lab.changeLevel(4, 'down')
    expect(lab.tutorial.pending).toBeNull()
  })

  it('does not catch up at startup or when restoring an older deep save', () => {
    const g = game()
    g.changeLevel(6, 'start')
    expect(g.tutorial.pending).toBeNull()
    const old = JSON.parse(JSON.stringify(g.serialize()))
    delete old.tutorial
    expect(isSaveData(old)).toBe(true)
    const resumed = game()
    resumed.restore(old)
    expect(resumed.tutorial.pending).toBeNull()
    expect(resumed.tutorial.newSpells).toEqual([])
    resumed.changeLevel(5, 'up')
    expect(resumed.tutorial.pending).toBe('backup')
  })

  it('remembers a skipped invitation for later trips and the next hero', () => {
    const record = meta()
    const g = game(record)
    g.changeLevel(4, 'down')
    g.key('tip:skip')
    expect(record.lessons).toContain('backup')
    expect(g.tutorial.pending).toBeNull()
    g.changeLevel(0, 'up')
    g.changeLevel(4, 'down')
    expect(g.tutorial.pending).toBeNull()
    const heir = game(record)
    heir.changeLevel(4, 'down')
    expect(heir.tutorial.pending).toBeNull()
  })

  it('limits general invitations to one per expedition and gives backup advice priority', () => {
    const g = game()
    g.changeLevel(1, 'down')
    g.noteHomeNeed('pack')
    g.p.gold = 500
    g.changeLevel(0, 'up')
    expect(g.tutorial.pending).toBe('backup')
    g.key('tip:skip')
    g.refreshHomeTip()
    expect(g.tutorial.pending).toBeNull()
    g.changeLevel(1, 'down')
    g.p.gold = 0
    g.changeLevel(0, 'up')
    expect(g.tutorial.pending).toBe('home')
  })

  it('turns off all queued advice and reenables without reviving its old eligibility', () => {
    const g = game()
    g.changeLevel(4, 'down')
    g.noteHomeNeed('pack')
    g.tutorial.returned = true
    g.tutorial.newSpells = ['samas']
    g.events.length = 0
    g.setHints(false)
    expect(g.prefs.hints).toBe(false)
    expect(g.tutorial.pending).toBeNull()
    expect(g.tutorial.homeNeed).toBeNull()
    expect(g.tutorial.newSpells).toEqual([])
    expect(g.tutorial.returned).toBe(false)
    expect(g.events).toContainEqual({ t: 'save', quiet: true })
    g.changeLevel(0, 'up')
    g.setHints(true)
    g.refreshHomeTip()
    expect(g.tutorial.pending).toBeNull()
    g.changeLevel(4, 'down')
    expect(g.tutorial.pending).toBe('backup')
  })

  it('defaults hints on and offers the same setting in Settings', () => {
    const g = game()
    expect(g.prefs.hints).not.toBe(false)
    const setting = g.settingsLines().find(line => line.label === 'Tutorial hints')!
    expect(setting.value).toBe('On')
    setting.toggle()
    expect(g.prefs.hints).toBe(false)
    expect(g.settingsLines().find(line => line.label === 'Tutorial hints')?.value).toBe('Off')
  })
})

describe('home, recall and spell advice', () => {
  it('records a blocked pickup and waits until town to offer pack advice', () => {
    const g = game({ ...meta(), lessons: ['backup'] })
    g.changeLevel(1, 'down')
    g.p.inv = Array.from({ length: g.packSize() }, () => g.makeItem('dagger'))
    const found = { ...g.makeItem('shortsword'), x: g.p.x, y: g.p.y }
    g.lv.items = [found]
    g.pickup()
    expect(g.tutorial.homeNeed).toBe('pack')
    expect(g.tutorial.pending).toBeNull()
    expect(g.lv.items).toContain(found)
    g.changeLevel(0, 'up')
    expect(g.tutorial.pending).toBe('home')
  })

  it('does not mistake a weightless scroll or an existing stack for a blocked pickup', () => {
    const g = game()
    g.changeLevel(1, 'down')
    g.p.inv = [g.makeItem('ration'), ...Array.from({ length: g.packSize() - 1 }, () => g.makeItem('dagger'))]
    g.lv.items = ['recall', 'ration'].map(id => ({ ...g.makeItem(id), x: g.p.x, y: g.p.y }))
    g.pickup()
    expect(g.lv.items).toHaveLength(0)
    expect(g.tutorial.homeNeed).toBeNull()
  })

  it.each(['pack', 'shelves'] as const)('does not offer an already completed %s expansion', kind => {
    const g = game({ ...meta(), lessons: ['backup'] })
    g.town.packTier = PACK_SLOTS.length - 1
    g.town.homeTier = HOME_SLOTS.length - 1
    g.noteHomeNeed(kind)
    g.refreshHomeTip()
    expect(g.tutorial.pending).toBeNull()
  })

  it('removes pending pack advice when the final pack expansion is bought', () => {
    const g = game({ ...meta(), lessons: ['backup'] })
    g.town.packTier = 2
    g.p.gold = PACK_UPGRADE[2]
    g.noteHomeNeed('pack')
    expect(g.pendingTip).toBe('home')
    g.storeN = HOME.n
    g.mode = 'store'
    g.key('P')
    expect(g.town.packTier).toBe(3)
    expect(g.p.gold).toBe(0)
    expect(g.tutorial.pending).toBeNull()
    expect(g.pendingTip).toBeNull()
    expect(g.tutorial.offered).toBe(true)
  })

  it('offers the obelisk only after a return, earlier home advice, and enough combined gold', () => {
    const g = game({ ...meta(), lessons: ['backup', 'home'] })
    g.p.gold = 100
    g.town.bank = OBELISK_COST - 101
    g.refreshHomeTip()
    expect(g.tutorial.pending).toBeNull()
    g.changeLevel(1, 'down')
    g.town.paidDepth = 1 // Hold interest out of this price-boundary fixture.
    g.changeLevel(0, 'up')
    expect(g.tutorial.pending).toBeNull()
    g.town.bank++
    g.refreshHomeTip()
    expect(g.tutorial.pending).toBe('obelisk')
  })

  it('does not suggest building an existing obelisk or leap ahead of home advice', () => {
    for (const owned of [false, true]) {
      const g = game({ ...meta(), lessons: owned ? ['backup', 'home'] : ['backup'] })
      g.town.obelisk = owned
      g.p.gold = OBELISK_COST
      g.changeLevel(1, 'down')
      g.changeLevel(0, 'up')
      g.refreshHomeTip()
      expect(g.tutorial.pending).toBeNull()
    }
  })

  it('removes pending obelisk advice when the obelisk is built', () => {
    const g = game({ ...meta(), lessons: ['backup', 'home'] })
    g.p.gold = OBELISK_COST
    g.changeLevel(1, 'down')
    g.changeLevel(0, 'up')
    expect(g.pendingTip).toBe('obelisk')
    g.storeN = HOME.n
    g.mode = 'store'
    g.key('O')
    expect(g.town.obelisk).toBe(true)
    expect(g.p.gold).toBe(0)
    expect(g.tutorial.pending).toBeNull()
    expect(g.pendingTip).toBeNull()
    expect(g.tutorial.offered).toBe(true)
  })

  it('offers Recall help only for an identified scroll and returns to that item', () => {
    const g = game()
    const scroll = g.makeItem('recall')
    g.infoItem = scroll
    g.mode = 'info'
    g.known.delete('recall')
    g.key('learn:recall')
    expect(g.mode).not.toBe('lesson')
    g.known.add('recall')
    g.mode = 'info'
    g.infoItem = scroll
    const before = world(g)
    g.key('learn:recall')
    expect(g.lessonTopic).toBe('recall')
    g.key('Enter')
    expect(g.mode).toBe('info')
    expect(g.infoItem).toBe(scroll)
    expect(world(g)).toEqual(before)
  })

  it('marks newly learned incantations but does not produce a burst from inheritance', () => {
    const g = game(meta(), true, 'asipu')
    g.gainXp(XP_TABLE[3])
    expect(g.tutorial.newSpells).toContain('ea')
    expect(g.mode).toBe('play')
    expect(g.msgs.some(message => message.text.includes('You learn'))).toBe(true)
    const inherited = game(meta(), true, 'asipu')
    inherited.gainXp(XP_TABLE[12], true)
    expect(inherited.knownSpells().length).toBeGreaterThan(1)
    expect(inherited.tutorial.newSpells).toEqual([])
    const disabled = game(meta(), true, 'asipu')
    disabled.setHints(false)
    disabled.gainXp(XP_TABLE[3])
    expect(disabled.tutorial.newSpells).toEqual([])
    expect(disabled.msgs.some(message => message.text.includes('You learn'))).toBe(true)
  })

  it('clears a new-spell mark on use and clears the rest when its note is finished', () => {
    const g = game(meta(), true, 'asipu')
    g.gainXp(XP_TABLE[5])
    expect(g.tutorial.newSpells).toEqual(['ea', 'samas'])
    const light = g.knownSpells().find(spell => spell.id === 'samas')!
    g.incant(light, 0, 0)
    expect(g.tutorial.newSpells).toEqual(['ea'])
    g.mode = 'spells'
    g.key('learn:spells')
    g.key('Enter')
    expect(g.mode).toBe('spells')
    expect(g.tutorial.newSpells).toEqual([])
  })

  it('still marks later incantations after their introductory note is handled', () => {
    const g = game(meta(), true, 'asipu')
    g.gainXp(XP_TABLE[3])
    g.mode = 'spells'
    g.key('learn:spells')
    g.key('Enter')
    expect(g.meta.lessons).toContain('spells')
    expect(g.tutorial.newSpells).toEqual([])
    g.gainXp(XP_TABLE[5] - g.p.xp)
    expect(g.tutorial.newSpells).toContain('samas')
    expect(g.msgs.some(message => message.text.includes('You learn'))).toBe(true)
  })
})

describe('reading without changing the descent', () => {
  it('exports the live run, reads both pages, goes back, and keeps exploring without a turn', () => {
    const g = game()
    g.changeLevel(4, 'down')
    g.p.fx.recall = 12
    const before = world(g)
    g.auto = { kind: 'rest', dx: 0, dy: 0, tx: 0, ty: 0, steps: 0 }
    g.key('tip:read')
    expect(g.mode).toBe('lesson')
    expect(g.auto).toBeNull()
    g.key('export')
    expect(g.events.some(event => event.t === 'saves' && event.op === 'export-live')).toBe(true)
    expect(g.mode).toBe('lesson')
    expect(lessonScreen(g).actions.some(action => action.key === 'export')).toBe(true)
    g.key('Enter')
    expect(g.lessonStep).toBe(1)
    expect(lessonScreen(g).actions.some(action => action.label === 'Keep exploring')).toBe(true)
    g.key('ArrowLeft')
    expect(g.lessonStep).toBe(0)
    g.key('Enter')
    g.key('Enter')
    expect(g.mode).toBe('play')
    expect(g.meta.lessons).toContain('backup')
    expect(g.tutorial.pending).toBeNull()
    expect(world(g)).toEqual(before)
  })

  it.each(['Escape', 'Backspace', 'hints:off'])('leaves with %s while preserving the hero and handling the topic', key => {
    const g = game()
    g.changeLevel(4, 'down')
    const before = world(g)
    g.openLesson('backup')
    g.key(key)
    expect(g.mode).toBe('play')
    expect(g.meta.lessons).toContain('backup')
    expect(g.tutorial.pending).toBeNull()
    if (key === 'hints:off') expect(g.prefs.hints).toBe(false)
    expect(world(g)).toEqual(before)
  })

  it('keeps every lesson in manual Help with hints off and returns to Help', () => {
    const g = game()
    g.setHints(false)
    g.mode = 'help'
    g.key('D')
    expect(g.mode).toBe('lesson')
    expect(g.lessonTopic).toBeNull()
    for (const topic of Object.keys(LESSONS)) {
      expect(lessonScreen(g).actions.some(action => action.key === `lesson:${topic}`)).toBe(true)
      g.key(`lesson:${topic}`)
      expect(g.lessonTopic).toBe(topic)
      g.key('Escape')
      expect(g.lessonTopic).toBeNull()
      expect(g.mode).toBe('lesson')
    }
    g.key('Escape')
    expect(g.mode).toBe('help')
    expect(g.prefs.hints).toBe(false)
  })

  it.each([false, true])('shares complete reader copy with assistive technology (compact %s)', compact => {
    const g = game()
    g.openLesson('backup')
    for (let page = 0; page < 2; page++) {
      g.lessonStep = page
      drawGame(new Term(), g, 0, compact)
      const shared = lessonScreen(g)
      const semantic = screenReaderPage(g, compact)!
      expect(semantic).not.toBeNull()
      expect(semantic.title).toBe(shared.title)
      expect(semantic.paragraphs).toEqual(shared.paragraphs)
      // Both layouts draw terminal controls and retain the same hidden semantic actions.
      expect(semantic.actions.map(action => action.key)).toEqual(shared.actions.map(action => action.key))
    }
  })

  it('uses the actual bank and XP inheritance settings, not carried gold or character levels', () => {
    const g = game()
    g.seeded = false
    g.town.bank = 800
    g.p.gold = 1234
    g.p.xp = 990
    g.meta.inherit = { gold: true, share: 0.05 }
    let text = lessonPages(g, 'backup')[1].join(' ')
    expect(text).toContain('800 banked gold')
    expect(text).toContain('49 XP (5%)')
    expect(text).not.toContain('1234')
    g.meta.inherit = { gold: false, share: 0 }
    text = lessonPages(g, 'backup')[1].join(' ')
    expect(text).toContain('0 banked gold')
    expect(text).toContain('0 XP (0%)')
    g.seeded = true
    expect(lessonPages(g, 'backup')[1].join(' ')).toContain('builds its own town')
    g.legacyRun = false
    expect(lessonPages(g, 'backup')[1].join(' ')).toContain('does not pass gold')
  })

  it('shows current upgrade capacities, prices, affordability and completed expansions', () => {
    const g = game()
    g.town.packTier = 1
    g.town.homeTier = 2
    g.p.gold = 0
    g.town.bank = PACK_UPGRADE[1]
    let text = lessonPages(g, 'home')[0].join(' ')
    expect(text).toContain(`Your pack holds ${PACK_SLOTS[1]} stacks`)
    expect(text).toContain(`Next: ${PACK_SLOTS[2]} for ${PACK_UPGRADE[1]} gold`)
    expect(text).toContain(`Home holds ${HOME_SLOTS[2]} stacks`)
    expect(text).toContain(`Next: ${HOME_SLOTS[3]} for ${HOME_UPGRADE[2]} gold`)
    expect(text).toContain('Withdraw gold first')
    g.town.packTier = 3
    g.town.homeTier = 3
    text = lessonPages(g, 'home')[0].join(' ')
    expect(text.match(/Fully expanded/g)).toHaveLength(2)
    expect(text).not.toContain('undefined')
  })

  it('uses only glyphs the terminal can draw and never offers New game in a lesson', () => {
    const g = game()
    const missing = new Set<string>()
    for (const topic of Object.keys(LESSONS)) {
      expect(isLesson(topic)).toBe(true)
      if (!isLesson(topic)) continue
      g.openLesson(topic)
      for (const [step, paragraphs] of lessonPages(g, topic).entries()) {
        g.lessonStep = step
        const screen = lessonScreen(g)
        const text = [screen.title, ...paragraphs, ...screen.actions.map(action => action.label)].join(' ')
        for (const ch of text) if (!CHARSET.includes(ch)) missing.add(ch)
        expect(screen.actions.some(action => /new game/i.test(action.label))).toBe(false)
      }
    }
    expect([...missing]).toEqual([])
  })
})

describe('tutorial records and old saves', () => {
  it('does not revive advice from a stale run after the family has handled it', () => {
    const record = meta()
    const g = game(record)
    g.changeLevel(4, 'down')
    const stale = structuredClone(g.serialize())
    expect(stale.tutorial?.pending).toBe('backup')
    g.key('tip:skip')
    expect(record.lessons).toContain('backup')
    // The family record was saved, but a failed run write left the older pending invitation.
    const resumed = game(record)
    resumed.restore(stale)
    expect(resumed.tutorial.pending).toBeNull()
    expect(resumed.pendingTip).toBeNull()
    resumed.changeLevel(5, 'down')
    expect(resumed.pendingTip).toBeNull()
  })

  it('round-trips pending run advice and handled family topics through export/import', () => {
    const g = game({ ...meta(), lessons: ['home', 'recall'] })
    g.changeLevel(4, 'down')
    const saved = JSON.parse(JSON.stringify(g.serialize()))
    expect(isSaveData(saved)).toBe(true)
    const file = makeSaveFile(saved, g.meta, new Date('2026-10-05T09:00:00Z'))
    const imported = readSaveFile(JSON.stringify(file))
    expect(imported.ok).toBe(true)
    if (!imported.ok || !imported.run) return
    expect(imported.meta.lessons).toEqual(['home', 'recall'])
    const resumed = game(imported.meta)
    resumed.restore(imported.run)
    expect(resumed.tutorial.pending).toBe('backup')
    expect(resumed.tutorial.offered).toBe(true)
    const disabled = game(imported.meta)
    disabled.prefs.hints = false
    disabled.restore(imported.run)
    expect(disabled.prefs.hints).toBe(false)
    expect(disabled.tutorial.pending).toBeNull()
  })

  it('keeps the device preference out of the family record and rejects invalid handled topics', () => {
    const record: Meta & { hints: boolean } = { ...meta(), lessons: ['backup'], hints: true }
    const file = makeSaveFile(null, record, new Date('2026-10-05T09:00:00Z'))
    const imported = readSaveFile(JSON.stringify(file))
    expect(imported.ok).toBe(true)
    if (imported.ok) expect('hints' in imported.meta).toBe(false)
    for (const lessons of [['__proto__'], ['unknown'], [3], 'backup']) {
      expect(readSaveFile(JSON.stringify({ ...file, meta: { ...record, lessons } })).ok).toBe(false)
    }
  })

  it('validates optional tutorial state without accepting malformed fields', () => {
    expect(isTutorialRun(newTutorialRun())).toBe(true)
    expect(isLesson('__proto__')).toBe(false)
    expect(isLesson('constructor')).toBe(false)
    const g = game()
    const saved = JSON.parse(JSON.stringify(g.serialize()))
    delete saved.tutorial
    expect(isSaveData(saved)).toBe(true)
    for (const change of [{ pending: '__proto__' }, { offered: 1 }, { returned: 'yes' }, { homeNeed: 'weapon' }, { newSpells: [false] }]) {
      saved.tutorial = { ...newTutorialRun(), ...change }
      expect(isTutorialRun(saved.tutorial)).toBe(false)
      expect(isSaveData(saved)).toBe(false)
    }
  })
})
