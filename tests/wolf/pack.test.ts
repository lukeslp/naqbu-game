import '../../src/game/packs/apply'
import { describe, expect, it } from 'vitest'
import { MONSTERS, MONSTER_BY_ID } from '../../src/game/data/monsters'
import { ITEMS } from '../../src/game/data/items'
import { THEMES } from '../../src/game/data/levels'
import { Game, type Meta } from '../../src/game/game'
import { moodText, moodTextValid } from '../../src/game/moodtext'
import { WOLF_ITEMS, WOLF_MONSTERS, WOLF_HER, WOLF_NOTE_WORDS, WOLF_POTION_LOOKS } from '../../src/game/packs/wolf/beings'
import { BLOW_VERBS, MEDS_TEXT, MOOD_SHIFT, WOLF_LINES } from '../../src/game/packs/wolf/rules'
import { CHARSET, Term } from '../../src/core/term'
import { drawGame } from '../../src/game/view'
import { SPELLS } from '../../src/game/data/classes'
import { WOLF_CLASSES, WOLF_ENDINGS, WOLF_EPITAPHS, WOLF_SPELLS, WOLF_STORES, WOLF_SPECIALS, WOLF_TEXT, WOLF_THEMES } from '../../src/game/packs/wolf/world'
import { MOOD } from '../../src/game/mood'
import { T } from '../../src/game/types'
import { DEPTH_STYLES } from '../../src/game/style'

/** Every string in a value, however deep. */
const strings = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []

const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })
function start(): Game {
  const g = new Game(meta())
  g.key('Enter')
  for (const c of 'Tester') g.key(c)
  g.key('Enter')
  g.key('Enter') // the story page -> Eridu
  g.events.length = 0
  return g
}

describe('the Selfawarewolf pack', () => {
  it('covers every monster and every item the engine has, and adds her', () => {
    for (const m of MONSTERS.filter(m => m.id !== 'her')) expect(WOLF_MONSTERS[m.id], m.id).toBeDefined()
    for (const d of ITEMS) expect(WOLF_ITEMS[d.id], d.id).toBeDefined()
    for (const m of MONSTERS) for (const b of m.blows) expect(BLOW_VERBS[b.verb], `${m.id}: ${b.verb}`).toBeDefined()
    expect(MONSTER_BY_ID.get('her')?.flags).toContain('friendly')
    expect(moodText(MONSTER_BY_ID.get('her')!.name, 3)).toContain('Nora')
    for (let d = 0; d <= 10; d++) expect(WOLF_THEMES[d], `depth ${d}`).toBeDefined()
    // Laid over: nothing Sumerian left in what the player reads.
    expect(MONSTERS.map(m => m.name).join(' ')).not.toMatch(/Enki|Abzu|Humbaba|gallû/)
    expect(THEMES.map(t => t.title).join(' ')).not.toMatch(/Eridu|Abzu|Kur/)
  })

  it('writes every mood variant well, and fits the short names and the signs', () => {
    const all = strings([WOLF_THEMES, WOLF_MONSTERS, WOLF_HER, WOLF_ITEMS, WOLF_STORES, WOLF_SPECIALS, WOLF_EPITAPHS, WOLF_ENDINGS, WOLF_TEXT])
    for (const s of all) expect(moodTextValid(s), s).toBe(true)
    for (const [id, o] of Object.entries(WOLF_MONSTERS)) {
      if (!o.short) continue
      for (let l = 1; l <= 5; l++) expect([...moodText(o.short, l)].length, `${id}: ${o.short}`).toBeLessThanOrEqual(11)
    }
    for (const o of [...Object.values(WOLF_STORES), ...Object.values(WOLF_SPECIALS)]) expect(o.sign.length, o.sign).toBeLessThanOrEqual(9)
    for (const w of WOLF_TEXT.moods) expect(w.length).toBeLessThanOrEqual(6)
  })

  it('keeps its own seventh-floor look and colors when the Garden of Jewels changes', () => {
    expect(THEMES[7]).toMatchObject(WOLF_THEMES[7])
    expect(DEPTH_STYLES[7]).toMatchObject({ look: 'starlit', grade: 'none', arrive: 'zoom' })
    expect(DEPTH_STYLES[7].theme).toBeUndefined()
  })

  it('has a name for every incantation, in this city, with the same numbers', () => {
    const named: Record<string, { name: string; text: string } | undefined> = WOLF_SPELLS
    for (const s of SPELLS) expect(named[s.id]?.name, s.id).toBeTruthy()
    const late = ['maqlu', 'bitrimki', 'net', 'udug', 'wordofea'] as const
    expect(late.map(id => WOLF_SPELLS[id].name)).toEqual(['Burn It Down', 'Long Shower', 'Hold the Room', 'Name It', 'Ask Them to Leave'])
    expect(WOLF_SPELLS.maqlu.text).toContain('5d8')
    expect(WOLF_SPELLS.maqlu.text).toContain('2d8')
    expect(WOLF_SPELLS.udug.text).toContain('6d8')
    const said = late.map(id => `${WOLF_SPELLS[id].name} ${WOLF_SPELLS[id].text}`).join('\n')
    expect(said).not.toMatch(/Maql|Ningir|Udug|Enki|Girra|Gula|Erešk|Asall|Š|ḫ|ā|ī|û/)
    for (const id of late) expect(SPELLS.find(s => s.id === id)!.text).toBe(WOLF_SPELLS[id].text)
  })

  it('uses only letters the screen can draw', () => {
    const all = strings([WOLF_THEMES, WOLF_MONSTERS, WOLF_HER, WOLF_ITEMS, WOLF_STORES, WOLF_SPECIALS, WOLF_EPITAPHS, WOLF_ENDINGS, WOLF_TEXT, WOLF_CLASSES, WOLF_SPELLS, WOLF_POTION_LOOKS, WOLF_NOTE_WORDS, MOOD_SHIFT, MEDS_TEXT, BLOW_VERBS, WOLF_LINES])
    const drawable = new Set(CHARSET)
    for (const s of all) for (const ch of s) expect(drawable.has(ch), `${JSON.stringify(ch)} in ${s}`).toBe(true)
  })

  it('names every person and thing without a mood mark showing, at every mood', () => {
    const g = start()
    for (let lv = 1; lv <= 5; lv++) {
      g.p.mood = { mood: lv, phase: 0, period: 900, drive: lv }
      expect(g.moodLv()).toBe(lv)
      for (const m of MONSTERS) {
        expect(g.monName(m), m.id).not.toMatch(/[{}|]/)
        expect(g.monName(m, true)[0], m.id).toMatch(/[A-Z0-9]/)
      }
      for (const d of ITEMS) {
        const it = g.makeItem(d.id)
        for (const reveal of [false, true]) {
          const name = g.itemName({ ...it, qty: 1 }, reveal)
          expect(name, d.id).not.toMatch(/[{}|]|Potion|Scroll|Wand of/)
          expect(g.itemName({ ...it, qty: 3 }, reveal), d.id).not.toMatch(/[{}|]/)
        }
      }
      // His images go by his name, never "the the man".
      expect(g.monName(MONSTER_BY_ID.get('enki-image')!)).not.toMatch(/^the the/)
    }
  })
})

describe('a Selfawarewolf run', () => {
  it('starts with a mood and behind on the pills; the pills pull it back toward level', () => {
    const g = start()
    expect(g.p.mood).toBeDefined()
    g.p.mood!.mood = 5
    g.p.mood!.drive = 2
    const pills = g.p.inv.find(i => i.id === 'ration')!
    g.useItem(pills)
    expect(g.p.mood!.mood).toBeLessThan(5)
    expect(g.p.mood!.mood).toBeCloseTo(5 - 2 * MOOD.dose, 5)
  })

  it('names things by the mood: the same person reads differently low, level and high', () => {
    const g = start()
    const name = MONSTERS.find(m => m.name.includes('{mood:'))!.name
    const seen = new Set<string>()
    for (const l of [1, 3, 5]) {
      g.p.mood!.mood = l
      seen.add(g.fmt(name))
    }
    expect(seen.size).toBe(3)
  })

  it('ends one of two ways at the bottom: let her go, or fight him', () => {
    const g = start()
    g.changeLevel(10, 'down')
    g.mode = 'play'
    const her = g.lv.monsters.find(m => m.def.id === 'her')
    expect(her, 'she is at the bottom with him').toBeDefined()
    g.meetHer(her!)
    expect(g.p.metHer).toBe(true)
    // Having reached her, going back up the stairs at the bottom is letting her go.
    g.lv.tiles[g.p.y * g.lv.w + g.p.x] = T.UP
    g.ascend()
    expect([g.mode, g.ending]).toEqual(['won', 'release'])

    const h = start()
    h.changeLevel(10, 'down')
    h.mode = 'play'
    const him = h.lv.monsters.find(m => m.def.id === 'enki')!
    h.damageMonster(him, 10_000)
    expect([h.mode, h.ending]).toEqual(['won', 'confront'])
  })

  it('does not ask you to worship a god', () => {
    const g = new Game(meta())
    g.meta.gods = true
    g.key('Enter')
    expect(g.mode).toBe('name')
    g.key(';')
    expect(g.meta.gods).toBe(true)
    expect(g.nameBuf).toBe('')
    const term = new Term()
    drawGame(term, g, 0)
    const screen = Array.from({ length: 30 }, (_, y) => term.row(y)).join('\n')
    expect(screen).not.toContain('Worship')
    expect(screen).not.toContain('Šamaš')
    expect(screen).not.toContain('God:')
  })
})
