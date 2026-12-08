import { describe, expect, it } from 'vitest'
import { CHARSET, COLS, Term, WEDGE_GLYPHS, glyphIndex } from '../src/core/term'
import { WEDGE_BANNER } from '../src/game/banner'
import { Game } from '../src/game/game'
import { BANNER_ROW, TITLE_NAME_X0, drawGame, replayTitle } from '../src/game/view'

function title(compact: boolean): { g: Game; t: Term } {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.mode = 'title'
  g.menuRows = compact ? 20 : 30
  g.touchHints = compact
  const t = new Term()
  replayTitle(0)
  drawGame(t, g, 0, compact)
  return { g, t }
}

describe("the title's wedge-lettered name", () => {
  it('is whole from the first frame, with no MORIA to decode from', () => {
    const { t } = title(false)
    const width = Math.max(...WEDGE_BANNER.map(r => [...r].length)) + 1
    const x0 = Math.floor((COLS - width) / 2)
    const full = (ch: string) => ({ '◢': WEDGE_GLYPHS.lowerRight, '◣': WEDGE_GLYPHS.lowerLeft, '◤': WEDGE_GLYPHS.upperLeft, '◥': WEDGE_GLYPHS.upperRight } as Record<string, string>)[ch] ?? ch
    WEDGE_BANNER.forEach((line, r) => [...line].forEach((ch, c) => {
      if (ch !== ' ') expect(t.glyph[(BANNER_ROW + r) * COLS + x0 + c]).toBe(glyphIndex(full(ch)))
    }))
    expect(t.row(BANNER_ROW + 3)).not.toMatch(/M.*O.*R/)
  })

  it('ends above the menu, and every glyph it uses is in the atlas', () => {
    expect(BANNER_ROW + WEDGE_BANNER.length).toBeLessThanOrEqual(13)
    for (const line of WEDGE_BANNER) for (const ch of line) expect(CHARSET).toContain(ch)
    for (const ch of Object.values(WEDGE_GLYPHS)) expect(CHARSET).toContain(ch)
  })

  it('lifts whole to row 1 on a short phone, above its menu', () => {
    const { t } = title(true)
    const width = Math.max(...WEDGE_BANNER.map(r => [...r].length)) + 1
    const x0 = Math.floor((COLS - width) / 2)
    // The first wedge head of the N sits at the banner's top-left, now on row 1.
    expect(t.glyph[1 * COLS + x0]).toBe(glyphIndex(WEDGE_GLYPHS.upperRight))
    expect(t.row(1 + WEDGE_BANNER.length - 1).trim().length).toBeGreaterThan(0)
  })

  it('keeps the build inside the portrait frame, and at the screen edge elsewhere', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.mode = 'title'
    g.touchHints = true
    const t = new Term()
    replayTitle(0)
    drawGame(t, g, 0, true)
    // The portrait frame runs from TITLE_NAME_X0 to its mirror; the build ends a column inside it.
    const row = t.row(29)
    expect(row.slice(0, COLS - TITLE_NAME_X0)).toMatch(/build \S+ $/)
    expect(row.slice(COLS - TITLE_NAME_X0).trim()).toBe('')
    const { t: desk } = title(false)
    expect(desk.row(29)).toMatch(/build \S+ $/)
    expect(desk.row(29).trimEnd().length).toBe(COLS - 1)
  })
})
