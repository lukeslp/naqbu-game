import { describe, expect, it } from 'vitest'
import { Term } from '../src/core/term'
import { Game, HUNGRY } from '../src/game/game'
import { EXPLANATIONS, historyPage } from '../src/game/history'
import { isSaveData } from '../src/game/persist'
import { drawGame } from '../src/game/view'
import { screenReaderPage } from '../src/screenReader'

function game() {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Reader', 'read-the-log')
  g.msgs = []
  return g
}

describe('reading the log', () => {
  for (const compact of [false, true]) {
    it(`recovers every word and scrolls to both ends (${compact ? 'phone' : 'desktop'})`, () => {
      const g = game()
      const long = 'The road winds onward through the dust, past the ruined houses and the old trees, until the last stone of the city disappears behind you.'
      for (let i = 0; i < 45; i++) g.say(`Entry ${i}. ${long}`)
      g.openHistory()
      const t = new Term()
      drawGame(t, g, 0, compact)
      expect(historyPage(g.msgs, null, g.historyScroll, compact).lines.map(l => l.text).join(' ')).toContain('Entry 44.')
      expect(screenReaderPage(g, compact)?.list).toHaveLength(45)
      g.key('Home')
      const recovered: string[] = []
      do {
        const page = historyPage(g.msgs, null, g.historyScroll, compact)
        recovered.push(...page.lines.map(l => l.text))
        if (!page.later) break
        g.key('PageDown')
      } while (true)
      // Last-page overlap is allowed; no early long sentence is lost as it was in desktop history.
      const text = recovered.join(' ')
      for (let i = 0; i < 45; i++) expect(text).toContain(`Entry ${i}. ${long}`)
      g.key('ArrowDown')
      expect(g.mode).toBe('history')
      g.key('Escape')
      expect(g.mode).toBe('play')
    })

    it(`opens Explain and comes back to the same place without changing the run (${compact})`, () => {
      const g = game()
      for (let i = 0; i < 40; i++) g.say(`Older message ${i}`)
      g.p.food = HUNGRY
      g.key('R')
      const before = g.serialize()
      g.openHistory()
      const t = new Term()
      drawGame(t, g, 0, compact)
      const scroll = g.historyScroll
      const link = g.menuTaps!.find(row => row.key.startsWith('explain:'))!
      expect(link).toBeDefined()
      g.click(compact ? 22 : 2, link.row)
      expect(g.historyTopic).toBe('food')
      drawGame(t, g, 0, compact)
      expect(screenReaderPage(g, compact)?.paragraphs).toEqual(EXPLANATIONS.food.paragraphs)
      g.key('Escape')
      expect(g.mode).toBe('history')
      expect(g.historyTopic).toBeNull()
      expect(g.historyScroll).toBe(scroll)
      expect(screenReaderPage(g, compact)?.focusKey).toBe(link.key)
      g.key('Escape')
      const after = g.serialize()
      for (const key of ['runId', 'rng', 'p', 'lv', 'town', 'known'] as const) expect(after[key]).toEqual(before[key])
    })
  }

  it('attaches help to actual events and keeps unknown items private', () => {
    const g = game()
    g.p.inv = []
    g.fire()
    expect(g.msgs.at(-1)?.explain).toBe('ammo')
    g.say('You are too hungry to rest. Eat something first.')
    expect(g.msgs.at(-1)?.explain).toBeUndefined()
    g.known.delete('recall')
    const scroll = g.makeItem('recall')
    g.say(`You have ${g.itemName(scroll)}.`)
    expect(g.msgs.at(-1)?.explain).toBeUndefined()
    expect(g.msgs.at(-1)?.text).not.toContain('Recall')
    g.changeLevel(1, 'down')
    g.p.inv.push(scroll)
    g.useItem(scroll)
    expect(g.msgs.at(-1)?.explain).toBe('recall')
  })

  it('keeps old saves valid, carries Explain links and refuses unknown topic IDs', () => {
    const g = game()
    g.say('Plain old message')
    expect(isSaveData(g.serialize())).toBe(true)
    g.p.food = HUNGRY
    g.key('R')
    const data = JSON.parse(JSON.stringify(g.serialize()))
    expect(isSaveData(data)).toBe(true)
    const restored = game()
    restored.restore(data)
    expect(restored.msgs.some(m => m.explain === 'food')).toBe(true)
    data.msgs.at(-1).explain = '__proto__'
    expect(isSaveData(data)).toBe(false)
  })
})
