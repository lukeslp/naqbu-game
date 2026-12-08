import { describe, expect, it } from 'vitest'
import { Game } from '../src/game/game'
import { MENU_LINE_MAX, MENU_SUB_MAX, buildingMenu } from '../src/game/town'

describe('building menus fit the desktop shop box', () => {
  it('no plain line or subtitle is cut, with long names and every record filled in', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.newGame('Gilgamesh')
    g.p.gold = 99999
    const long = 'Ninšubur-of-the-Great-Heaven-and-the-Earth'
    g.town.victors = [{ name: long, cls: 'asipu', lvl: 50, turns: 123456, telling: 5 }, { name: 'Ea', cls: 'warrior', lvl: 22, turns: 9000, telling: 1 }]
    g.town.deepestBelow = 125
    g.town.deepestBrutal = 110
    g.town.obelisk = true
    g.p.returnDepth = 9
    g.p.attuned = true
    const over: string[] = []
    for (const special of ['market', 'enchanter', 'sage'] as const) for (let n = 1; n <= 15; n++) {
      g.town.special = special
      for (const sell of [false, true]) {
        g.storeN = n
        g.mode = 'store'
        g.storeSell = sell
        const m = buildingMenu(g)
        if (m.sub.length > MENU_SUB_MAX) over.push(`${n} sub: ${m.sub}`)
        for (const l of m.lines) if (!l.glyph && l.text.length > MENU_LINE_MAX) over.push(`${n}: ${l.text}`)
      }
    }
    expect(over).toEqual([])
  })
})
