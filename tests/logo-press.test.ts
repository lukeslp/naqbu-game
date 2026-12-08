import { describe, expect, it } from 'vitest'
import { Term } from '../src/core/term'
import { LATIN_CELLS, PRESS_CYCLE, PRESS_SECONDS, SIGN_CELLS, pressCells, pressPhase } from '../src/game/logoPress'

describe('the title press into na-aq-bu', () => {
  it('waits, presses in, holds the signs, presses back, and repeats', () => {
    const { first, period, show } = PRESS_CYCLE
    expect(pressPhase(first - 0.1, false).kind).toBe('name')
    expect(pressPhase(first + 0.5, false)).toMatchObject({ kind: 'press', forward: true })
    expect(pressPhase(first + PRESS_SECONDS + show / 2, false).kind).toBe('signs')
    expect(pressPhase(first + PRESS_SECONDS + show + 0.5, false)).toMatchObject({ kind: 'press', forward: false })
    expect(pressPhase(first + 2 * PRESS_SECONDS + show + 1, false).kind).toBe('name')
    expect(pressPhase(first + period + 0.5, false)).toMatchObject({ kind: 'press', forward: true })
  })
  it('never presses in Calm or reduced motion', () => {
    for (let t = 0; t < 200; t += 0.7) expect(pressPhase(t, true).kind).toBe('name')
  })
  it('ends a press on exactly the target cells', () => {
    for (const [src, dst] of [[LATIN_CELLS, SIGN_CELLS], [SIGN_CELLS, LATIN_CELLS]]) {
      const term = new Term(); term.clear()
      pressCells(term, 10, 6, src, dst, 1, 0xf2c45c, 0x7a4e20)
      const faces = new Set(dst.map(c => `${10 + c.x},${6 + c.y}`))
      for (const c of dst) expect(term.glyph[(6 + c.y) * 80 + 10 + c.x]).not.toBe(term.glyph[0])
      for (const c of src) if (!faces.has(`${10 + c.x},${6 + c.y}`) && !dst.some(d => d.x + 1 === c.x && d.y === c.y)) expect(term.glyph[(6 + c.y) * 80 + 10 + c.x]).toBe(term.glyph[0])
    }
  })
})
