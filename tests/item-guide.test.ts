import { describe, expect, it } from 'vitest'
import { CHARSET, Term } from '../src/core/term'
import { ITEMS } from '../src/game/data/items'
import { Game, type Meta } from '../src/game/game'
import { GUIDE_TABS, GUIDE_TABS_ROW, guideEntries, guideTabSpans } from '../src/game/itemGuide'
import { drawGame } from '../src/game/view'

const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })
const screen = (t: Term) => Array.from({ length: 30 }, (_, y) => Array.from({ length: 80 }, (_, x) => CHARSET[t.glyph[y * 80 + x]]).join('')).join('\n')
function play(): Game {
  const g = new Game(meta())
  g.key('Enter')
  for (const c of 'Reader') g.key(c)
  g.key('Enter')
  g.key('Tab') // skip the story -> Eridu
  g.events.length = 0
  return g
}

describe('the item guide', () => {
  it('lists every item once, each with what it does', () => {
    const all = GUIDE_TABS.flatMap((_, i) => guideEntries(i))
    expect(all.map(e => e.id).sort()).toEqual(ITEMS.map(d => d.id).sort())
    for (const e of all) expect(e.text.length, e.id).toBeGreaterThan(5)
    const bless = all.find(e => e.id === 'bless')!
    expect(bless.name).toBe('Scroll of Blessing')
    expect(bless.text).toContain('armor class')
    expect(all.find(e => e.id === 'psalt')!.name).toBe('Salt Water')
  })

  it.each(['G', 'g', 'I'])('opens from the title on %s, turns its sections, and goes back', key => {
    const g = new Game(meta())
    g.key(key)
    expect(g.mode).toBe('guide')
    const t = new Term()
    drawGame(t, g, 0)
    expect(screen(t)).toContain('Potion of Cure Light Wounds')
    g.key('Tab')
    expect(g.guideTab).toBe(1)
    g.key('ArrowLeft')
    g.key('ArrowLeft')
    expect(g.guideTab).toBe(GUIDE_TABS.length - 1)
    g.key('2')
    drawGame(t, g, 0)
    expect(screen(t)).toContain('Scroll of Blessing')
    g.key('Escape')
    expect(g.mode).toBe('title')
  })

  it('opens in play on / and from a shop, and returns to each', () => {
    const g = play()
    g.key('/')
    expect(g.mode).toBe('guide')
    g.key('Escape')
    expect(g.mode).toBe('play')
    g.storeN = 1
    g.mode = 'store'
    g.key('/')
    expect(g.mode).toBe('guide')
    g.key('Escape')
    expect(g.mode).toBe('store')
  })

  it('a click on a section name opens it on the wide screen', () => {
    const g = new Game(meta())
    g.key('I')
    const wands = guideTabSpans()[2]
    g.click(wands.x0 + 1, GUIDE_TABS_ROW)
    expect(g.guideTab).toBe(2)
    expect(guideTabSpans().at(-1)!.x1).toBeLessThanOrEqual(80)
  })

  it('gives each phone category arrow its own target; the label and margins do nothing', () => {
    const g = new Game(meta())
    g.key('I')
    g.menuTargetRows = 4
    const t = new Term()
    drawGame(t, g, 0, true)
    expect(screen(t)).toContain('Potions 1/8')
    const left = g.menuTaps!.filter(m => m.key === 'ArrowLeft')
    const right = g.menuTaps!.filter(m => m.key === 'ArrowRight')
    expect(left).toHaveLength(4)
    expect(right).toHaveLength(4)
    expect(left[0].x1).toBeLessThan(right[0].x0!)
    for (const target of [...left, ...right]) {
      g.click(40, target.row)
      g.click(19, target.row)
      g.click(60, target.row)
      expect(g.guideTab).toBe(0)
    }
    for (const target of left) {
      g.click(target.x0!, target.row)
      expect(g.guideTab).toBe((GUIDE_TABS.length - 1 - left.indexOf(target)))
      drawGame(t, g, 0, true)
    }
    g.key('1')
    drawGame(t, g, 0, true)
    const next = g.menuTaps!.find(m => m.key === 'ArrowRight')!
    g.click(next.x1! - 1, next.row)
    expect(g.guideTab).toBe(1)
    drawGame(t, g, 0, true)
    expect(g.menuSay.some(s => s.text.includes('Scroll of Blessing'))).toBe(true)
  })

  it('keeps each simple equipment name and stat on one line across phone pages', () => {
    const g = new Game(meta())
    g.key('I')
    g.menuTargetRows = 4
    for (const category of ['Weapons', 'Armor', 'Light', 'Ranged']) {
      const tab = GUIDE_TABS.findIndex(t => t.label === category)
      g.key(String(tab + 1))
      const seen = new Set<string>()
      for (let page = 0; page < 10; page++) {
        const t = new Term()
        drawGame(t, g, 0, true)
        for (const item of guideEntries(tab)) {
          if (Array.from({ length: 30 }, (_, y) => t.row(y)).some(row => row.includes(`${item.name} • ${item.summary}`))) seen.add(item.id)
        }
        expect(screen(t)).not.toMatch(/more lines|earlier lines/)
        if (g.menuPages!.next === null) break
        g.key('PageDown')
      }
      expect([...seen]).toEqual(guideEntries(tab).map(i => i.id))
    }
    const dagger = guideEntries(GUIDE_TABS.findIndex(t => t.label === 'Weapons')).find(e => e.id === 'dagger')!
    expect(`${dagger.name} • ${dagger.summary}`).toBe('Patru dagger • 1d4')
  })

  it('pages long descriptions as whole items, keeps every item, and spends no time or RNG', () => {
    const g = play()
    const before = g.serialize()
    g.openGuide('play', 0)
    g.menuTargetRows = 4
    const expected = guideEntries(0)
    const seen: string[] = []
    let pageCount = 0
    do {
      const t = new Term()
      drawGame(t, g, 0, true)
      const body = Array.from({ length: 24 }, (_, i) => t.row(i + 3).slice(24, 58)).join(' ').replace(/\s+/g, ' ')
      for (const item of expected) {
        if (!body.includes(item.name)) continue
        expect(body, item.name).toContain(`${item.name} • ${item.summary}`)
        seen.push(item.id)
      }
      expect(screen(t)).not.toMatch(/more lines|earlier lines/)
      expect(g.menuTaps!.every(m => !m.key.startsWith('scroll:'))).toBe(true)
      pageCount++
      if (g.menuPages!.next === null) break
      g.key('PageDown')
    } while (pageCount < 20)
    expect(pageCount).toBeGreaterThan(1)
    expect(seen).toEqual(expected.map(e => e.id))
    g.key('PageUp')
    drawGame(new Term(), g, 0, true)
    expect(g.menuPages!.page).toBe(pageCount - 1)
    g.key('ArrowUp')
    drawGame(new Term(), g, 0, true)
    expect(g.menuPages!.page).toBe(Math.max(1, pageCount - 2))
    g.key('Tab')
    drawGame(new Term(), g, 0, true)
    expect(g.menuPages!.page).toBe(1)
    g.key('Escape')
    expect(g.mode).toBe('play')
    const after = g.serialize()
    expect(after.p).toEqual(before.p)
    expect(after.rng).toEqual(before.rng)
    expect(after.p.turns).toBe(before.p.turns)
  })
})
