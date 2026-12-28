import { describe, expect, it } from 'vitest'
import { Term } from '../src/core/term'
import { Game, SETTINGS_PAGE_SIZE } from '../src/game/game'
import { historyWrap } from '../src/game/history'
import { drawGame, introPage } from '../src/game/view'
import { screenReaderPage } from '../src/screenReader'

const makeGame = () => new Game({ deaths: 0, wins: 0, lastName: '' })

describe('the terminal screens as readable text and controls', () => {
  it('names every setting, its value and explanation, and runs each actual command', () => {
    const g = makeGame()
    g.key('S')
    const seen: string[] = []
    // Two pages: the settings, then the save file, hints, refresh and the privacy page.
    const pages = Math.ceil(g.settingsLines().length / SETTINGS_PAGE_SIZE)
    expect(pages).toBe(2)
    expect(g.settingsLines().map(l => l.key)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', 'R', 'P'])
    for (let number = 0; number < pages; number++) {
      const page = screenReaderPage(g)!
      expect(page.title).toBe('Settings')
      expect(page.status).toBe(`Page ${number + 1} of ${pages}`)
      const choices = page.actions.filter(a => /^[\dRP]$/.test(a.key))
      const count = Math.min(SETTINGS_PAGE_SIZE, g.settingsLines().length - number * SETTINGS_PAGE_SIZE)
      expect(choices).toHaveLength(count)
      expect(screenReaderPage(g, true)!.actions).toEqual(page.actions)
      const term = new Term()
      drawGame(term, g, 0, true)
      expect([...new Set(g.settingsTaps!.map(t => t.key))].filter(k => /^[\dRP]$/.test(k))).toEqual(choices.map(a => a.key))
      for (const action of choices) {
        const line = g.settingsLines().find(line => line.key === action.key)!
        seen.push(line.key)
        expect(action.label).toBe(line.value ? `${line.label}: ${line.value}` : line.label)
        expect(action.note).toBe(line.note)
        expect(action.note!.length).toBeGreaterThan(10)
        if (line.action) continue
        g.key(line.key)
        expect(screenReaderPage(g)!.actions.find(a => a.key === line.key)!.label).not.toBe(action.label)
        expect(g.mode).toBe('settings')
      }
      if (number === 0) expect(page.actions.find(a => a.key === '2')!.pressed).toBeUndefined()
      if (number < pages - 1) g.key(page.actions.find(a => a.key === 'ArrowRight')!.key)
    }
    expect(seen).toEqual(g.settingsLines().map(line => line.key))
    g.key('7')
    g.key('8')
    g.key('R')
    expect(g.events.filter(e => e.t === 'saves')).toEqual([{ t: 'saves', op: 'export' }, { t: 'saves', op: 'load' }])
    expect(g.events.filter(e => e.t === 'refresh')).toEqual([{ t: 'refresh' }])
    g.key(screenReaderPage(g)!.actions.find(a => a.label === 'Done')!.key)
    expect(g.mode).toBe('title')
    expect(screenReaderPage(g)).toBeNull()
  })

  it.each([{ compact: false, rows: 30 }, { compact: true, rows: 30 }, { compact: true, rows: 20 }])('keeps every setting on one line with a separate tap area (compact $compact, $rows rows)', ({ compact, rows }) => {
    const g = makeGame(), term = new Term()
    g.touchHints = compact
    g.menuRows = rows
    g.key('S')
    const size = g.settingsPageSize, pages = Math.ceil(g.settingsLines().length / size)
    const seen: string[] = []
    for (let page = 0; page < pages; page++) {
      drawGame(term, g, 0, compact)
      const lines = g.settingsLines().slice(page * size, (page + 1) * size)
      for (const line of lines) {
        seen.push(line.key)
        const targets = g.settingsTaps!.filter(t => t.key === line.key)
        expect(targets).toHaveLength(3)
        expect(targets.every(target => target.row < rows - 6), 'settings must end before the footer starts').toBe(true)
        const textRows = targets.map(t => term.row(t.row)).filter(row => row.includes(line.label))
        expect(textRows).toHaveLength(1)
        expect(textRows[0]).toContain(`${line.key}) ${line.label}`)
        if (line.value) expect(textRows[0]).toContain(line.value)
        // A blank row above or below the visible label remains part of the same target.
        const first = targets[0].row
        if (!line.action) {
          const before = g.settingsLines().find(l => l.key === line.key)!.value
          g.click(40, first)
          expect(g.settingsLines().find(l => l.key === line.key)!.value).not.toBe(before)
        }
      }
      const targetRows = g.settingsTaps!.map(t => t.row)
      expect(new Set(targetRows).size).toBe(targetRows.length)
      g.key('ArrowRight')
    }
    expect(seen).toEqual(g.settingsLines().map(line => line.key))
    expect(g.settingsPage).toBe(0)
  })

  it('keeps refresh progress and failure readable alongside the settings page number', () => {
    const g = makeGame(), term = new Term()
    g.key('S')
    g.key('ArrowRight')
    expect(screenReaderPage(g)!.actions.find(a => a.key === 'R')).toMatchObject({ label: 'Refresh App', pressed: undefined })
    for (const notice of ['Saving before refresh.', 'Could not refresh. Please try again.']) {
      g.refreshNotice = notice
      expect(screenReaderPage(g)!.status).toBe(`Page 2 of 2. ${notice}`)
      drawGame(term, g, 0, true)
      expect(term.row(1)).toContain('Settings · 2 of 2')
      expect(term.row(21)).toContain(notice)
    }
    g.key('Escape')
    g.key('S')
    expect(screenReaderPage(g)!.status).toBe('Page 1 of 2. Could not refresh. Please try again.')
  })

  it('exposes the effective calm value and the whole inheritance note', () => {
    const g = makeGame()
    g.meta.estate = { name: 'A long remembered name', gold: 500, xp: 1000, lvl: 5 }
    g.prefs.calm = false
    g.reducedMotion = true
    g.key('S')
    expect(screenReaderPage(g)!.actions.find(a => a.key === '3')).toMatchObject({ label: 'Reduced motion and effects: On', pressed: true })
    expect(screenReaderPage(g)!.paragraphs).toEqual(['A long remembered name left your next character 500 gold and 100 experience.'])
    const term = new Term()
    drawGame(term, g, 0, true)
    const visible = Array.from({ length: 25 }, (_, y) => term.row(y))
    for (const line of historyWrap(screenReaderPage(g)!.paragraphs[0], 36)) expect(visible.some(row => row.includes(line)), line).toBe(true)
  })

  it.each([false, true])('reads every current story paragraph and its page number (worship %s)', worship => {
    const g = makeGame()
    g.meta.gods = worship
    g.key('Enter')
    while (g.mode === 'name') g.key('Enter')
    expect(g.mode).toBe('intro')
    const story = introPage(g)
    expect(story.paras).toHaveLength(worship ? 5 : 4)
    const first = screenReaderPage(g)!
    expect(first.actions.find(a => a.key === 'Enter')!.label).toBe('Show the whole paragraph')
    g.key('Enter')
    expect(g.introStep).toBe(0)
    for (let i = 0; i < story.paras.length; i++) {
      const page = screenReaderPage(g)!
      expect(page.title).toBe('The descent')
      expect(page.status).toBe(`Page ${i + 1} of ${story.paras.length}`)
      expect(page.paragraphs).toEqual([story.paras[i].text])
      expect(page.paragraphs[0].length).toBeGreaterThan(40)
      expect(screenReaderPage(g, true)!.actions).toEqual(page.actions)
      g.key(page.actions.find(a => a.key === 'Enter')!.key)
    }
    expect(g.mode).toBe('play')
    expect(screenReaderPage(g)).toBeNull()
  })

  it('reads the legacy story without truncating the family or banking detail', () => {
    const g = makeGame()
    g.newGame('Ancestor', 'legacy-text')
    g.introKind = 'legacy'
    g.mode = 'intro'
    const story = introPage(g)
    for (let step = 0; step < story.paras.length; step++) {
      g.introStep = step
      const page = screenReaderPage(g)!
      expect(page.title).toBe('The house stands')
      expect(page.paragraphs).toEqual([story.paras[step].text])
      expect(page.status).toBe(`Page ${step + 1} of 5`)
    }
  })

  it('names desktop item and shop choices, prices, spells and reading pages in the terminal menu', () => {
    const g = makeGame(), term = new Term()
    g.classChoice = 'asipu'
    g.newGame('Reader', 'desktop-menus')
    g.p.inv = [g.makeItem('ration')]
    g.openInv('view')
    g.invTab = 'consumables'
    drawGame(term, g, 0)
    expect(g.menuSay).toContainEqual(expect.objectContaining({ key: 'a', text: expect.stringContaining(g.itemName(g.p.inv[0])) }))
    g.key('?'); g.key('a')
    drawGame(term, g, 0)
    expect(g.menuTitle).toBe(g.itemName(g.p.inv[0]))
    expect(g.menuSay.length).toBeGreaterThan(0)
    expect(g.menuTaps!.some(t => t.key === 'Escape' && t.label === 'Back')).toBe(true)
    g.mode = 'store'; g.storeN = 1; g.storeSell = true
    drawGame(term, g, 0)
    expect(g.menuSay.some(line => line.text.includes('Sell selected'))).toBe(true)
    expect(g.menuTaps!.find(t => t.key === 'a')!.label).toContain(`${g.sellPrice(g.p.inv[0])} gold`)
    g.mode = 'spells'
    drawGame(term, g, 0)
    const spell = g.knownSpells()[0]
    expect(g.menuTaps!.find(t => t.key === 'a')!.label).toBe(`${spell.name}, ${spell.cost} SP`)
    for (const mode of ['help', 'guide'] as const) {
      g.mode = mode
      drawGame(term, g, 0)
      expect(g.menuSay.length).toBeGreaterThan(1)
      expect(g.menuTaps!.some(t => t.key === 'Escape')).toBe(true)
    }
  })

  it('keeps ordinary play and the terminal menus out of this second projection', () => {
    const g = makeGame()
    g.newGame('Reader', 'reader-play')
    for (const mode of ['play', 'inv', 'spells', 'store', 'help', 'guide'] as const) {
      g.mode = mode
      expect(screenReaderPage(g, true)).toBeNull()
      expect(screenReaderPage(g, false)).toBeNull()
    }
  })

})
