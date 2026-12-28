import { describe, expect, it } from 'vitest'
import { Term } from '../src/core/term'
import { Game, TITLE_CHOICE, TITLE_KEYS_ROW, titleKeys, type Mode } from '../src/game/game'
import { drawGame } from '../src/game/view'

const layouts = [
  { name: 'desktop', compact: false, rows: 30 },
  { name: 'portrait', compact: true, rows: 30 },
  { name: 'landscape', compact: true, rows: 20 },
]
function screen(g: Game, compact: boolean) { const t = new Term(); drawGame(t, g, 10, compact); return t }
function tap(g: Game, compact: boolean, key: string) {
  screen(g, compact)
  const hit = g.menuTaps?.find(t => t.key === key && t.label) ?? g.menuTaps?.find(t => t.key === key)
  expect(hit, `Missing terminal ${key} in ${g.mode}`).toBeDefined()
  g.click(Math.floor(((hit!.x0 ?? 20) + (hit!.x1 ?? 60) - 1) / 2), hit!.row)
}

it('bounds the desktop title choices after drawing, including the host-handled Ambient link', () => {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.savedSummary = 'Reader'
  const term = screen(g, false)
  const row = TITLE_CHOICE.row
  g.click(40, row)
  expect(g.events).toEqual([])
  g.click(term.row(row).indexOf('continue'), row)
  expect(g.events).toContainEqual({ t: 'load' })
  g.click(term.row(row).indexOf('new game'), row)
  expect(g.retireAsk).toBe(true)
  for (const span of titleKeys().spans) {
    g.mode = 'title'
    screen(g, false)
    expect(g.menuTaps).toContainEqual(expect.objectContaining({ ...span, row: TITLE_KEYS_ROW }))
    g.click(span.x0, TITLE_KEYS_ROW)
    expect(g.mode).toBe(({ S: 'settings', G: 'guide', A: 'title', V: 'saves' } as Record<string, string>)[span.key])
  }
  g.mode = 'title'
  g.savedSummary = null
  tap(g, false, 'Enter')
  expect(g.mode).toBe('name')
})

describe.each(layouts)('$name terminal controls', ({ compact, rows }) => {
  it('pages Help forward and back through its rendered controls without closing or taking a turn', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.newGame('Reader', 'help-terminal'); g.mode = 'play'
    g.touchHints = compact; g.menuRows = rows; g.key('?')
    const turns = g.p.turns
    screen(g, compact)
    expect(g.menuPages!.next).not.toBeNull()
    tap(g, compact, 'PageDown'); screen(g, compact)
    expect(g.mode).toBe('help')
    expect(g.menuPages!.page).toBe(2)
    tap(g, compact, 'PageUp'); screen(g, compact)
    expect(g.menuPages!.page).toBe(1)
    expect(g.mode).toBe('help')
    tap(g, compact, 'Escape')
    expect(g.mode).toBe('play')
    expect(g.p.turns).toBe(turns)
  })

  it('chooses gear, goes forward and back in the story, and ignores blank space', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.touchHints = compact; g.menuRows = rows
    screen(g, compact)
    // A phone taps New game; a keyboard's title is plain text, and any key begins.
    if (compact) tap(g, compact, g.menuTaps!.some(t => t.key === 'n') ? 'n' : 'Enter')
    else g.key('Enter')
    expect([g.mode, g.nameStepId]).toEqual(['name', 'class'])
    tap(g, compact, 'Enter')
    expect(g.nameStepId).toBe('kit')
    tap(g, compact, 'name:kit:1')
    expect(g.kitChoice).toBe(1)
    tap(g, compact, 'Escape')
    expect(g.nameStepId).toBe('class')
    tap(g, compact, 'Enter')
    tap(g, compact, 'Enter')
    expect(g.nameStepId).toBe('god')
    tap(g, compact, 'name:god:none')
    tap(g, compact, 'Enter')
    expect(g.nameStepId).toBe('name')
    tap(g, compact, 'name:roll')
    expect(g.nameBuf).not.toBe('')
    g.nameBuf = 'Reader'
    tap(g, compact, 'Enter')
    expect(g.mode).toBe('intro')
    g.introAll = true
    const before = g.introStep
    screen(g, compact); g.click(0, 0)
    expect(g.introStep).toBe(before)
    tap(g, compact, 'Enter')
    expect(g.introStep).toBe(before + 1)
    tap(g, compact, 'ArrowLeft')
    expect(g.introStep).toBe(before)
    tap(g, compact, 'Tab')
    expect(g.mode).toBe('play')
    expect(g.p.name).toBe('Reader')
  })

  it('keeps More settings, patron help and long lessons reachable without spending turns', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '', gods: true })
    g.newGame('Reader', 'terminal-controls'); g.mode = 'play'
    g.touchHints = compact; g.menuRows = rows
    const turns = g.p.turns
    g.key('more:open')
    // More can span pages; follow only rendered targets to find the selected action.
    const find = (key: string) => {
      for (let n = 0; n < 20; n++) {
        screen(g, compact)
        if (g.menuTaps!.some(t => t.key === key)) { tap(g, compact, key); return }
        expect(g.menuPages?.next).not.toBeNull()
        tap(g, compact, 'PageDown')
      }
      throw new Error(`Unreachable ${key}`)
    }
    find('god:info')
    expect(g.mode).toBe('lesson')
    expect(g.lessonTopic).toBe('god')
    screen(g, compact)
    if (g.menuPages!.next !== null) {
      const current = g.menuPages!.page
      tap(g, compact, 'PageDown'); screen(g, compact)
      expect(g.menuPages!.page).toBe(current + 1)
    }
    tap(g, compact, 'Escape')
    expect(g.mode).toBe('more')
    find('more:settings')
    expect(g.mode).toBe('settings')
    tap(g, compact, 'Escape')
    expect(g.mode).toBe('more')
    tap(g, compact, 'Escape')
    expect(g.mode).toBe('play')
    expect(g.p.turns).toBe(turns)
  })

  it('reveals a keyboard-focused command on its terminal page', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.newGame('Reader', 'focus-terminal'); g.mode = 'play'
    g.touchHints = compact; g.menuRows = rows; g.key('more:open')
    screen(g, compact)
    g.menuFocus = 'more:save'
    screen(g, compact)
    expect(g.menuTaps!.some(t => t.key === 'more:save')).toBe(true)
    // Deliberately paging back must still work while that control retains focus.
    if (g.menuPages!.previous !== null) {
      tap(g, compact, 'PageUp'); screen(g, compact)
      expect(g.menuTaps!.some(t => t.key === 'more:save')).toBe(false)
    }
  })

  it('marks Settings focus by shape while retaining labels, values, targets and framing', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.touchHints = compact; g.menuRows = rows; g.key('S')
    const before = screen(g, compact)
    const taps = structuredClone(g.menuTaps), boxes = structuredClone(before.boxes)
    const label = g.settingsLines()[0]
    g.menuFocus = label.key
    const focused = screen(g, compact)
    expect(focused.glyph, 'focus needs a visible shape, independent of its color').not.toEqual(before.glyph)
    expect(focused.row(4)).toContain(`${label.key}) ${label.label}`)
    expect(focused.row(4)).toContain(label.value)
    expect(g.menuTaps).toEqual(taps)
    expect(focused.boxes).toEqual(boxes)
    // Moving to the footer changes its outline, without moving or relabelling the control.
    g.menuFocus = 'ArrowRight'
    const footer = screen(g, compact)
    expect(footer.glyph).not.toEqual(before.glyph)
    expect(footer.row(rows - 5)).toContain('Next')
    expect(g.menuTaps).toEqual(taps)
    expect(footer.boxes).toEqual(boxes)
    g.key('ArrowRight')
    expect(g.settingsPage).toBe(1)
    g.key('ArrowLeft')
    g.menuFocus = null
    expect(screen(g, compact).glyph).toEqual(before.glyph)
  })

  it('keeps every rendered target inside the screen, with no conflicting hit regions', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '', gods: true })
    g.newGame('Reader', 'terminal-targets'); g.touchHints = compact; g.menuRows = rows
    for (const mode of ['name', 'intro', 'inv', 'store', 'spells', 'help', 'history', 'guide', 'settings', 'more'] as Mode[]) {
      g.mode = mode; g.menuScroll = 0; g.storeN = 1
      screen(g, compact)
      const targets = g.menuTaps ?? []
      for (const target of targets) {
        expect(target.row, `${mode} ${target.key}`).toBeGreaterThanOrEqual(0)
        expect(target.row, `${mode} ${target.key}`).toBeLessThan(rows)
      }
      for (const a of targets) for (const b of targets) {
        if (a.key === b.key || a.row !== b.row) continue
        const overlap = Math.max(a.x0 ?? 0, b.x0 ?? 0) < Math.min(a.x1 ?? 80, b.x1 ?? 80)
        expect(overlap, `${mode} row ${a.row}: ${a.key} overlaps ${b.key}`).toBe(false)
      }
    }
  })
})
