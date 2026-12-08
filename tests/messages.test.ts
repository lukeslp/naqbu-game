import { describe, expect, it } from 'vitest'
import { CHARSET, MSG_ROWS, Term } from '../src/core/term'
import { Game, type Meta } from '../src/game/game'
import { drawGame } from '../src/game/view'

const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })
const line = (t: Term, y: number) => Array.from({ length: 80 }, (_, x) => CHARSET[t.glyph[y * 80 + x]] ?? ' ').join('').trimEnd()

describe('the messages at the foot', () => {
  it('keeps every word whole when earlier text is pushed off behind ".."', () => {
    const g = new Game(meta())
    g.key('Enter')
    for (const c of 'Tester') g.key(c)
    g.key('Enter')
    g.key('Tab') // skip the story -> Eridu
    g.msgMark = g.msgs.length
    // Long enough to run past two rows, worded so a cut word would not be a word of the text.
    const text = 'Here by the river the world is drawn thick, and at the edge of your sight it thins, and the reeds lean toward the water. A band of black gallû marches out of the dark, and behind them the gate closes.'
    g.say(text)
    const t = new Term()
    drawGame(t, g, 0)
    const top = line(t, MSG_ROWS[0])
    const foot = line(t, MSG_ROWS[1])
    expect(top.startsWith('.. ')).toBe(true)
    const words = new Set(text.split(' '))
    for (const w of [...top.slice(3).split(' '), ...foot.split(' ')].filter(Boolean)) expect(words).toContain(w)
    expect(text.endsWith(`${top.slice(3)} ${foot}`)).toBe(true)
  })
})
