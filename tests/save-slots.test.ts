import { describe, expect, it } from 'vitest'
import { Term } from '../src/core/term'
import { Game } from '../src/game/game'
import { drawGame, savesPage } from '../src/game/view'

const meta = () => ({ deaths: 0, wins: 0, lastName: '' })
const saves = (g: Game) => g.events.filter(e => e.t === 'saves').map(e => (e.t === 'saves' ? [e.op, e.slot ?? 0] : []))

function onTitle(): Game {
  const g = new Game(meta())
  g.key('Enter')
  g.mode = 'title'
  g.savedSummary = 'Ea · level 7 Warrior · 300 ft'
  g.events.length = 0
  return g
}

describe('save slots on the title', () => {
  it('V opens the Saves screen, which asks the host for the slots and lists them', () => {
    const g = onTitle()
    g.key('V')
    expect(g.mode).toBe('saves')
    expect(saves(g)).toEqual([['slots', 0]])
    g.slots = [null, { summary: 'Ea II · level 12 Warrior · Below 3', savedAt: '2026-10-06T22:14:00Z' }, null, null, null]
    const page = savesPage(g)
    expect(page.actions.map(a => a.label)[0]).toBe('1. Empty')
    expect(page.actions[1].label).toMatch(/^2\. Ea II · level 12 Warrior · Below 3 · Oct 6/)
    const t = new Term()
    drawGame(t, g, 0, true)
    expect(g.menuTaps!.some(hit => hit.key === 'slot:2')).toBe(true)
  })

  it('PageDown reaches the later slots when the Saves screen takes more than one page', () => {
    const g = onTitle()
    g.key('V')
    g.slots = [null, null, null, null, null]
    g.menuRows = 20
    const t = new Term()
    drawGame(t, g, 0, true)
    expect(g.menuPages?.total).toBeGreaterThan(1)
    const first = g.menuScroll
    g.key('PageDown')
    expect(g.menuScroll).toBeGreaterThan(first)
  })

  it('a long slot label on the phone breaks between its parts, not inside "50 ft"', () => {
    const g = onTitle()
    g.key('V')
    g.slots = [{ summary: 'Wanderer · level 1 Warrior · 50 ft', savedAt: '2026-10-06T22:02:00Z' }, null, null, null, null]
    const t = new Term()
    drawGame(t, g, 0, true)
    const rows = Array.from({ length: 40 }, (_, y) => t.row(y))
    expect(rows.some(r => r.includes('1. Wanderer · level 1 Warrior') && !r.includes('50'))).toBe(true)
    expect(rows.some(r => /50 ft · Oct 6/.test(r))).toBe(true)
  })

  it('saves into an empty slot at once, and asks before saving over, loading or deleting', () => {
    const g = onTitle()
    g.key('V')
    g.slots = [null, { summary: 'Older', savedAt: '' }, null, null, null]
    g.events.length = 0
    g.key('1')
    g.key('s')
    expect(saves(g)).toEqual([['slot-save', 1]])
    g.key('Escape')
    g.key('2')
    g.events.length = 0
    for (const [key, op] of [['s', 'slot-save'], ['l', 'slot-load'], ['d', 'slot-delete']] as const) {
      g.key(key)
      expect(saves(g)).toEqual([])
      expect(savesPage(g).actions[0].key).toBe('confirm')
      g.key('confirm')
      expect(saves(g)).toEqual([[op, 2]])
      g.events.length = 0
    }
    // Escape steps back: a confirmation, then the slot, then the title.
    g.key('l')
    g.key('Escape')
    expect([g.slotConfirm, g.slotOpen]).toEqual([null, 2])
    g.key('Escape')
    expect(g.slotOpen).toBeNull()
    g.key('Escape')
    expect(g.mode).toBe('title')
  })

  it('an empty slot offers only saving; the title shows a saves button', () => {
    const g = onTitle()
    g.key('V')
    g.slots = [null, null, null, null, null]
    g.key('3')
    expect(savesPage(g).actions.map(a => a.key)).toEqual(['s'])
    g.key('l')
    g.key('d')
    expect(g.slotConfirm).toBeNull()
    g.key('Escape')
    g.key('Escape')
    const t = new Term()
    drawGame(t, g, 0, true)
    expect(g.menuTaps!.some(hit => hit.key === 'V' && hit.label === 'saves')).toBe(true)
  })
})
