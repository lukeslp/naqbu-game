import { describe, expect, it } from 'vitest'
import { CHARSET, Term } from '../src/core/term'
import { Game, type Meta } from '../src/game/game'
import { drawGame } from '../src/game/view'
import { buildingMenu } from '../src/game/town'

const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })
function start(): Game {
  const g = new Game(meta())
  g.key('Enter')
  for (const c of 'Thumb') g.key(c)
  g.key('Enter')
  g.key('Tab') // skip the story -> Eridu
  g.events.length = 0
  g.lv.monsters.length = 0
  return g
}
const at = (t: Term, x: number, y: number) => CHARSET[t.glyph[y * 80 + x]]
const row = (t: Term, y: number) => Array.from({ length: 40 }, (_, i) => at(t, 20 + i, y)).join('')
const phone = (g: Game) => {
  g.touchHints = true
  const t = new Term()
  drawGame(t, g, 0, true)
  return t
}
const tap = (g: Game, hit: NonNullable<Game['menuTaps']>[number]) => g.click(hit.x0 === undefined ? 30 : Math.floor((hit.x0 + hit.x1!) / 2), hit.row)

describe("a phone's menus as narrow text", () => {
  it('draws the pack in the narrow box; a tap chooses an item, a second lets it go', () => {
    const g = start()
    g.key('i')
    expect(g.mode).toBe('inv')
    const t = phone(g)
    expect(row(t, 1)).toContain('Pack')
    const first = g.menuTaps!.find(m => m.key.startsWith('#'))!
    expect(first).toBeDefined()
    const letter = first.key.slice(1)
    expect(row(t, first.row)).toContain(`${letter})`)
    g.click(30, first.row)
    expect(g.packChoice).toBe(letter)
    expect(g.mode).toBe('inv')
    phone(g)
    expect(g.menuTaps!.find(m => m.row === first.row)?.label).toContain('(chosen)')
    g.click(30, first.row)
    expect(g.packChoice).toBeNull()
  })

  it('replaces phone targets with the wide menu’s actual item rows and controls', () => {
    const g = start()
    g.key('i')
    phone(g)
    expect(g.menuTaps).not.toBeNull()
    const t = new Term()
    g.touchHints = false
    drawGame(t, g, 0)
    expect(g.menuTaps!.some(hit => hit.key.startsWith('#'))).toBe(false)
    for (const item of g.invLayout().items) {
      const hit = g.menuTaps!.find(hit => hit.key === g.invLetter(item))!
      expect(hit).toBeDefined()
      expect(t.row(hit.row)).toContain(g.itemName(item))
    }
    const before = g.p.turns
    tap(g, g.menuTaps!.find(hit => hit.key === '2')!)
    expect(g.invTab).toBe('gear')
    drawGame(t, g, 0)
    tap(g, g.menuTaps!.find(hit => hit.key === 'Escape' && hit.label)!)
    expect(g.mode).toBe('play')
    expect(g.p.turns).toBe(before)
  })

  it.each([20, 30])('pages the log through terminal controls and opens its newest lines with %i rows', menuRows => {
    const g = start()
    g.menuRows = menuRows
    for (let i = 0; i < 40; i++) g.say(`Line ${i} of a long, long log of the dust of Kur and its clay walls.`)
    g.mode = 'history'
    // The log opens on its newest lines, with the earlier ones above.
    let t = phone(g)
    expect(g.menuTaps!.some(m => m.key === 'PageDown')).toBe(false)
    const up = g.menuTaps!.find(m => m.key === 'PageUp' && m.label)
    expect(up).toBeDefined()
    expect(row(t, up!.row)).toMatch(/Earlier|Prev/)
    const content = Array.from({ length: menuRows - 10 }, (_, i) => row(t, i + 5)).join('')
    expect(content).toContain('Line 39')
    expect(content).toContain('walls.')
    const newest = g.historyScroll, turns = g.p.turns, rng = g.rng.state
    tap(g, up!)
    expect(g.historyScroll).toBeLessThan(newest)
    t = phone(g)
    const down = g.menuTaps!.find(m => m.key === 'PageDown' && m.label)
    expect(down).toBeDefined()
    expect(row(t, down!.row)).toMatch(/Later|Next/)
    tap(g, down!)
    phone(g)
    expect(g.historyScroll).toBe(newest)
    expect([g.p.turns, g.rng.state]).toEqual([turns, rng])
    g.mode = 'spells'
    phone(g)
    expect(g.menuScroll).toBe(0)
  })

  it('a tab line switches the shop between buying and selling', () => {
    const g = start()
    g.storeN = 1
    g.storeSell = false
    g.mode = 'store'
    phone(g)
    const tab = g.menuTaps!.find(m => m.key === 'Tab' && m.label)
    expect(tab).toBeDefined()
    g.click(Math.floor((tab!.x0! + tab!.x1!) / 2), tab!.row)
    expect(g.storeSell).toBe(true)
  })

  it("the pack's tabs open the one tapped, and the footer keeps clear of the frame", () => {
    const g = start()
    g.openInv('view')
    phone(g)
    for (const [label, tab] of [['Junk', 'junk'], ['Gear', 'gear'], ['Consumables', 'consumables']] as const) {
      const hit = g.menuTaps!.find(m => m.label.startsWith(label) && m.label.endsWith(' tab'))
      expect(hit, label).toBeDefined()
      g.click(Math.floor((hit!.x0! + hit!.x1!) / 2), hit!.row)
      expect(g.invTab).toBe(tab)
      phone(g)
    }
    // Footer buttons end with a clear row between them and the box's bottom border.
    const footer = g.menuTaps!.filter(m => m.key === 'Escape')
    expect(Math.max(...footer.map(m => m.row))).toBe(g.menuRows - 4)
  })

  it.each([20, 30])('keeps every shop item and its full price reachable in a whole target with %i rows', menuRows => {
    const g = start()
    g.storeN = 1
    g.mode = 'store'
    g.menuRows = menuRows
    g.menuTargetRows = 4
    const lines = buildingMenu(g).lines.filter(l => l.key)
    const expected = lines.map(l => l.key!)
    const found: string[] = []
    const before = g.serialize()
    do {
      const t = phone(g)
      const items = g.menuTaps!.filter(tap => expected.includes(tap.key) && tap.label)
      for (const item of items) {
        const target = g.menuTaps!.filter(tap => tap.key === item.key)
        expect(target.length).toBeGreaterThanOrEqual(4)
        // Never under the footer's buttons.
        expect(Math.max(...target.map(t => t.row))).toBeLessThan(menuRows - 6)
        const price = lines.find(line => line.key === item.key)!.right?.trim()
        if (price) expect(row(t, item.row)).toContain(`${price} gold`)
        expect(g.menuSay.filter(s => s.row === item.row)).toHaveLength(1)
        found.push(item.key)
      }
      if (g.menuPages!.next === null) break
      g.key('PageDown')
    } while (true)
    expect(found).toEqual(expected)
    const after = g.serialize()
    expect(after.p).toEqual(before.p)
    expect(after.rng).toEqual(before.rng)
    g.key('Tab')
    phone(g)
    expect(g.menuPages!.page).toBe(1)
  })

  it('lets every part of a pack target select the same item', () => {
    const g = start()
    g.key('i')
    phone(g)
    const item = g.menuTaps!.find(t => t.key.startsWith('#'))!
    for (const tap of g.menuTaps!.filter(t => t.key === item.key)) {
      g.packChoice = null
      g.click(30, tap.row)
      expect(g.packChoice).toBe(item.key.slice(1))
    }
  })

  it('keeps a short shop closing note beside an item on the smallest phone pages', () => {
    const g = start()
    g.storeN = 1
    g.mode = 'store'
    g.p.inv = []
    g.town.stock[1] = ['ration', 'torch', 'lantern', 'clw', 'recall', 'softleather', 'sling', 'ironshot'].map(id => g.makeItem(id))
    g.menuTargetRows = 4
    do {
      phone(g)
      expect(g.menuTaps!.some(t => /^\d$/.test(t.key))).toBe(true)
      if (g.menuPages!.next === null) break
      g.key('PageDown')
    } while (true)
    expect(g.menuSay.some(s => s.row === undefined && s.text.includes('Spend'))).toBe(true)
  })

  it('keeps an unlearned spell name clear of its level', () => {
    const g = start()
    g.p.cls = 'asipu'
    g.p.lvl = 9
    g.mode = 'spells'
    let found = false
    do {
      const t = phone(g)
      for (let y = 3; y < 27; y++) {
        if (!row(t, y).includes('Udug-ḫul')) continue
        expect(row(t, y)).toContain('Udug-ḫul, Against Evil Demons lvl 20')
        found = true
      }
      if (g.menuPages!.next === null) break
      g.key('PageDown')
    } while (true)
    expect(found).toBe(true)
  })
})
