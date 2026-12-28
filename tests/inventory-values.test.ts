import { describe, expect, it } from 'vitest'
import { CHARSET, Term } from '../src/core/term'
import { Game, INV_X } from '../src/game/game'
import { MENU_LINES_TOP, MENU_MAX_LINES, buildingMenu } from '../src/game/town'
import type { Item } from '../src/game/types'
import { drawGame } from '../src/game/view'

function pack() {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Seller', 'pack-values', { inherit: false })
  g.lv.monsters.length = 0
  const expensive = g.makeItem('bastard')
  const firstTie = g.makeItem('dagger')
  const cheap = g.makeItem('torch')
  const secondTie = g.makeItem('dagger')
  g.p.inv = [expensive, firstTie, cheap, secondTie]
  return { g, expensive, firstTie, cheap, secondTie }
}

const text = (term: Term) => Array.from(term.glyph, n => CHARSET[n] ?? ' ').join('')

describe('the cheapest things first', () => {
  it('orders Drop by the actual price of one item and keeps equal-price letters stable', () => {
    const { g, expensive, firstTie, cheap, secondTie } = pack()
    const before = [...g.p.inv]
    g.key('d')
    expect(g.invLayout().items).toEqual([cheap, firstTie, secondTie, expensive])
    expect(g.p.inv).toEqual(before)
    const term = new Term()
    drawGame(term, g, 0)
    expect(text(term)).toContain('1g')
    expect(text(term)).toContain('160g')
    // The first visible row is still c, although it is drawn before a and b.
    g.click(INV_X + 2, g.invLayout().first)
    expect(g.p.inv).not.toContain(cheap)
    expect(g.p.inv).toContain(expensive)
    expect(g.lv.items).toContain(cheap)
  })

  it('uses the same ascending value for Junk while leaving Gear and Consumables in pack order', () => {
    const { g, firstTie, secondTie } = pack()
    g.p.weapon = g.makeItem('skyiron')
    g.p.light = g.makeItem('lantern')
    const junk = g.p.inv.filter(it => g.isJunk(it))
    expect(g.invTabItems('junk')).toEqual(g.bySaleValue(junk))
    expect(g.invTabItems('junk').filter(it => it.id === 'dagger')).toEqual([firstTie, secondTie])
    const food = g.makeItem('ration', 10)
    const potion = g.makeItem('clw')
    g.p.inv.push(food, potion, g.makeItem('shortbow'))
    for (const tab of ['consumables', 'gear'] as const) {
      expect(g.invTabItems(tab)).toEqual(g.p.inv.filter(it => g.invTabOf(it) === tab))
    }
    // A stack of ten is ordered by the same single-item amount that Sell displays and pays.
    expect(g.bySaleValue([potion, food])).toEqual([food, potion])
  })

  it('selling the first displayed row sells that exact item, including equal-value duplicates', () => {
    const { g, expensive, firstTie, cheap, secondTie } = pack()
    g.mode = 'store'
    g.storeN = 3
    g.storeSell = true
    const rows = buildingMenu(g).lines.filter(line => line.glyph)
    expect(rows.map(row => row.key)).toEqual([g.invLetter(cheap), g.invLetter(firstTie), g.invLetter(secondTie), g.invLetter(expensive)])
    expect(rows.map(row => Number(row.right?.trim()))).toEqual([1, 5, 5, 160])
    let gold = g.p.gold
    g.click(INV_X + 2, MENU_LINES_TOP)
    expect(g.p.gold).toBe(gold + 1)
    expect(g.p.inv).not.toContain(cheap)
    expect(g.p.inv).toContain(expensive)
    // Both daggers cost five; the original first one remains first after the torch is sold.
    gold = g.p.gold
    const next = buildingMenu(g).lines.findIndex(line => line.glyph)
    g.click(INV_X + 2, MENU_LINES_TOP + next)
    expect(g.p.gold).toBe(gold + 5)
    expect(g.p.inv).not.toContain(firstTie)
    expect(g.p.inv).toContain(secondTie)
  })

  it('pages the desktop Sell list without selling the item behind the more indicator', () => {
    const { g } = pack()
    g.p.inv = Array.from({ length: 17 }, () => g.makeItem('dagger'))
    const last = g.p.inv[16], gold = g.p.gold
    g.mode = 'store'; g.storeN = 3; g.storeSell = true
    const term = new Term()
    drawGame(term, g, 0)
    const row = MENU_LINES_TOP + MENU_MAX_LINES
    expect(g.menuTaps!.some(t => t.key === g.invLetter(last))).toBe(false)
    g.click(40, row)
    g.click(term.row(row).indexOf('more'), row)
    drawGame(term, g, 0)
    expect(g.menuPages!.page).toBe(2)
    expect(g.p.gold).toBe(gold)
    expect(g.p.inv).toHaveLength(17)
    expect(term.row(MENU_LINES_TOP)).toContain(g.invLetter(last) + ')')
    g.click(INV_X, MENU_LINES_TOP)
    expect(g.p.inv.includes(last)).toBe(false)
    expect(g.p.gold).toBe(gold + 5)
  })

  it.each(['drop', 'junk', 'sell'] as const)('keeps sorted %s rows and their exact actions across phone pages', mode => {
    const { g } = pack()
    g.p.weapon = g.makeItem('skyiron')
    g.p.inv = Array.from({ length: 18 }, (_, i) => ({ ...g.makeItem('dagger'), hit: Math.floor((17 - i) / 2) }))
    const before = [...g.p.inv]
    const expected = g.bySaleValue()
    if (mode === 'sell') { g.mode = 'store'; g.storeN = 3; g.storeSell = true }
    else { g.openInv(mode === 'drop' ? 'drop' : 'view'); if (mode === 'junk') g.invTab = 'junk' }
    const term = new Term()
    const seen: Item[] = []
    let last: { row: number; item: Item } | undefined
    for (let n = 0; n < 30; n++) {
      drawGame(term, g, 0, true)
      const unique = new Map<string, number>()
      for (const tap of g.menuTaps ?? []) {
        const key = mode === 'junk' ? tap.key.startsWith('#') ? tap.key.slice(1) : '' : tap.key
        if (key.length === 1 && g.invAt(key) && !unique.has(key)) unique.set(key, tap.row)
      }
      for (const [key, row] of unique) {
        const item = g.invAt(key)!
        seen.push(item)
        last = { row, item }
      }
      if (g.menuPages?.next === null) break
      g.key('PageDown')
    }
    expect(seen).toEqual(expected)
    expect(g.p.inv).toEqual(before)
    expect(g.menuPages!.total).toBeGreaterThan(1)
    expect(last).toBeDefined()
    expect(text(term)).toContain(mode === 'sell' ? String(g.sellPrice(last!.item)) : `${g.sellPrice(last!.item)}g`)
    const gold = g.p.gold
    g.click(22, last!.row)
    if (mode === 'junk') {
      expect(g.invAt(g.packChoice!)).toBe(last!.item)
      g.packCommand(last!.item, 'drop')
    }
    expect(g.p.inv).not.toContain(last!.item)
    expect(g.p.inv).toHaveLength(before.length - 1)
    if (mode === 'sell') expect(g.p.gold).toBe(gold + g.sellPrice(last!.item))
    else expect(g.lv.items).toContain(last!.item)
    // Rendering and sorting never replace the pack itself or remap letters behind a row.
    expect(g.p.inv).toEqual(before.filter(it => it !== last!.item))
  })
})
