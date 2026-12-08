import { describe, expect, it } from 'vitest'
import { MSG_ROWS, Term } from '../src/core/term'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { Game, type Meta } from '../src/game/game'
import { drawGame, helpTitle } from '../src/game/view'

// Fixes from a three-run play-test on the web game (November 14).
const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })
function hero(): Game {
  const g = new Game(meta())
  g.classChoice = 'warrior'
  g.newGame('Tester', 'playtest-fixes', { inherit: false })
  g.events.length = 0
  return g
}
const draw = (g: Game, compact = false) => {
  const term = new Term()
  drawGame(term, g, 0, compact)
  return term
}

describe('play-test fixes', () => {
  it('shows a purchase in a shop whole, on the row under the box', () => {
    const g = hero()
    g.p.gold = 500
    g.storeN = 1
    g.storeSell = false
    g.mode = 'store'
    g.key('1')
    const bought = g.msgs[g.msgs.length - 1].text
    expect(bought).toMatch(/^You bought .+ for \d+ gold\.$/)
    const term = draw(g)
    expect(term.row(MSG_ROWS[1])).toContain(bought)
    // The box's foot keeps its key hints, and no torn half of the message sits beside it.
    expect(term.row(MSG_ROWS[0])).toContain('ESC leave')
    expect(term.row(MSG_ROWS[0])).not.toContain('You bought')
  })

  it('writes a long killer on the stone in full, over two lines', () => {
    const g = hero()
    g.p.killedBy = 'Humbaba, Guardian of the Cedars'
    g.mode = 'dead'
    const term = draw(g)
    const stone = Array.from({ length: 9 }, (_, i) => term.row(7 + i)).join(' ').replace(/\s+/g, ' ')
    expect(stone).toContain('by Humbaba, Guardian of the')
    expect(stone).toContain('Cedars.')
  })

  it('names the help page instead of counting it; Sections still turns to the other', () => {
    const g = hero()
    g.mode = 'help'
    g.helpPage = 1
    for (const compact of [false, true]) {
      const term = draw(g, compact)
      const screen = Array.from({ length: 30 }, (_, y) => term.row(y)).join('\n')
      expect(screen).toContain(helpTitle(g))
      expect(screen).not.toMatch(/Commands · \d of \d/)
      expect(g.menuTaps?.some(t => t.key === 'Tab')).toBe(true)
    }
    g.key('Tab')
    expect(g.helpPage).toBe(0)
    expect(g.mode).toBe('help')
  })

  it('has the wretch beg in a sentence that reads', () => {
    const verb = MONSTER_BY_ID.get('wretch')!.blows[0].verb
    expect(`The pitiful looking wretch ${verb} you.`).toBe('The pitiful looking wretch begs you.')
  })
})
