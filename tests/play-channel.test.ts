import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Term } from '../src/core/term'
import { PRIVACY_URL, titleFoot } from '../src/channel'
import { Game } from '../src/game/game'
import { TITLE_FOOT_LINKS, TITLE_LICENSE, TITLE_PRIVACY, TITLE_PROJECTS, drawGame, introPage, titleLinkRow, titleLinkX } from '../src/game/view'
import { historyWrap } from '../src/game/history'

const fresh = () => new Game({ deaths: 0, wins: 0, lastName: '' })
const rows = (g: Game, compact: boolean) => {
  const t = new Term()
  drawGame(t, g, 0, compact)
  return Array.from({ length: 30 }, (_, y) => t.row(y))
}
const links = { license: 'license', projects: 'projects', privacy: 'privacy' }

describe('the foot of the title, by build', () => {
  it('links the license and Other projects everywhere but a store build (Play, App Store), which leaves the downloads page out', () => {
    expect(titleFoot(links, false, '')).toEqual(['license', 'projects'])
    expect(titleFoot(links, true, '')).toEqual(['license'])
  })

  it('adds Privacy wherever the page has an address (every Naqbu build has one)', () => {
    expect(titleFoot(links, true, 'https://example.test/privacy')).toEqual(['license', 'privacy'])
    expect(titleFoot(links, false, 'https://example.test/privacy')).toEqual(['license', 'projects', 'privacy'])
  })

  it('lays each real link over its own words on the drawn line', () => {
    expect(TITLE_FOOT_LINKS).toEqual([TITLE_LICENSE, TITLE_PROJECTS, TITLE_PRIVACY])
    expect(TITLE_PRIVACY.href).toBe('https://naqbu.com/privacy.html')
    const g = fresh()
    for (const compact of [false, true]) {
      const screen = rows(g, compact)
      const row = screen.findIndex(line => line.includes(TITLE_LICENSE.text))
      expect(row).toBeGreaterThan(-1)
      for (const link of TITLE_FOOT_LINKS) expect([...screen[row]].slice(titleLinkX(link), titleLinkX(link) + [...link.text].length).join('')).toBe(link.text)
    }
  })

  it('keeps the links on a phone held sideways, under the buttons and over their own words', () => {
    const g = fresh()
    g.menuRows = 20
    const t = new Term()
    drawGame(t, g, 0, true)
    for (const link of TITLE_FOOT_LINKS) {
      const row = titleLinkRow(link, true, g.menuRows)
      expect(row, link.text).toBeGreaterThan(15)
      expect(row, link.text).toBeLessThan(g.menuRows)
      expect([...t.row(row)].slice(titleLinkX(link), titleLinkX(link) + [...link.text].length).join('')).toBe(link.text)
    }
    expect(titleLinkRow(TITLE_LICENSE, true, g.menuRows)).toBe(18)
    expect(t.row(19)).toMatch(/build /)
  })
})

describe('the game keeps no score board', () => {
  it('has no setting about posting or hidden names, and no board among its screens', () => {
    const g = fresh()
    const labels = g.settingsLines().map(l => l.label)
    expect(labels).toEqual(['Heirs inherit bank gold', 'Heirs inherit experience', 'Reduced motion and effects', 'Event labels', 'Clean display', 'Gods and shrines', 'Export game and character', 'Load game and character', 'Tutorial hints', 'Refresh App', 'Privacy policy'])
    expect(g.settingsLines().map(l => l.key)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', 'R', 'P'])
    for (const text of [...labels, ...g.settingsLines().map(l => l.note)]) expect(text).not.toMatch(/score|King List|hidden name/i)
    // The keys that used to open the board open nothing, from the title or from a run.
    for (const k of ['K', 'L', 'H']) { g.mode = 'title'; g.savedSummary = 'A hero'; g.key(k); expect(g.mode).toBe('title') }
    expect(g.events).toEqual([])
  })

  it('ignores what an older build kept in the settings: a posting choice, hidden names, a testing flag in a store', () => {
    const g = fresh()
    // As the settings come back from storage, with fields this build no longer knows.
    g.prefs = { calm: false, cues: true, ...({ scores: true, hiddenNames: ['Rude Name'], hiddenPlayers: [{ who: 'abcd', name: 'x' }] } as object) }
    for (const [compact, menuRows] of [[false, 30], [true, 30], [true, 20]] as const) {
      g.touchHints = compact
      g.menuRows = menuRows
      g.mode = 'settings'
      const pages = Math.ceil(g.settingsLines().length / g.settingsPageSize)
      for (let page = 0; page < pages; page++) {
        g.settingsPage = page
        const shown = rows(g, compact).join('\n')
        expect(shown).not.toMatch(/Post high scores|Hidden names|Rude Name|King List/)
      }
    }
    // A hero falls and nothing asks, posts or waits: the tombstone takes the next key as it always did.
    g.touchHints = false
    g.menuRows = 30
    g.newGame('Gilgamesh')
    g.events.length = 0
    g.hurt(1e9, 'a gallû demon')
    expect(g.mode).toBe('dead')
    expect(g.events.map(e => e.t)).not.toContain('post')
    const stone = rows(g, false).join('\n')
    expect(stone).toContain('Gilgamesh')
    expect(stone).not.toMatch(/King List|Scores|Post this run|posted/)
    g.deathAt = 0
    g.key('Escape')
    expect(g.mode).toBe('title')
  })

  it('shows the run on the tombstone and the victory screen with no rank line and no gap where one was', () => {
    for (const compact of [false, true]) {
      const g = fresh()
      g.touchHints = compact
      g.newGame('Gilgamesh')
      g.hurt(1e9, 'a gallû demon')
      const stone = rows(g, compact)
      expect(stone.join('\n')).toContain('a gallû demon')
      expect(stone.join('\n')).toMatch(/0 turns · 0 kills/)
      // The footer offers the heir and the title, and nothing else.
      expect([...new Set(g.menuTaps!.map(t => t.key))].sort()).toEqual(['Enter', 'Escape'])
      g.mode = 'won'
      const won = rows(g, compact)
      expect(won.join('\n')).not.toMatch(/King List|Scores/)
      expect([...new Set(g.menuTaps!.map(t => t.key))].sort()).toEqual(['Escape', 'G'])
      if (!compact) {
        // The tally, the seed, then the Ganzir's line three rows on: the row a rank used to take is closed up.
        const seed = won.findIndex(r => r.includes('replay it with ?seed='))
        const ganzir = won.findIndex(r => r.includes('The Ganzir has opened in Eridu'))
        expect([seed, ganzir]).toEqual([16, 19])
      }
    }
  })

  it('names no board on the title: four destinations by key, and the same four on a phone', () => {
    const wide = rows(fresh(), false).join('\n')
    expect(wide).toContain('S settings  ·  G item guide  ·  A ambient  ·  V saves')
    expect(wide).not.toMatch(/high scores|King List/i)
    const g = fresh()
    g.touchHints = true
    const phone = rows(g, true).join('\n')
    for (const word of ['settings', 'item guide', 'ambient', 'saves']) expect(phone).toContain(word)
    expect(phone).not.toMatch(/high scores|King List/i)
    expect([...new Set(g.menuTaps!.map(t => t.key))].sort()).toEqual(['A', 'Enter', 'G', 'S', 'V'])
  })

  it('says nothing about a board on the naming page or in the story of what passes on', () => {
    for (const [compact, menuRows] of [[false, 30], [true, 30], [true, 20]] as const) {
      const g = fresh()
      g.touchHints = compact
      g.menuRows = menuRows
      g.startCreation()
      g.nameStep = g.nameSteps().indexOf('name')
      expect(rows(g, compact).join('\n')).not.toMatch(/post scores|King List|Public only/)
    }
    const heir = fresh()
    heir.newGame('Elder')
    heir.introKind = 'legacy'
    expect(introPage(heir).paras.map(p => p.text).join(' ')).not.toMatch(/King List/)
  })
})

describe('the privacy page is linked from the game', () => {
  it('in the title\'s foot and from Settings, opening outside the game', () => {
    expect(PRIVACY_URL).toBe('https://naqbu.com/privacy.html')
    expect(TITLE_PRIVACY.href).toBe(PRIVACY_URL)
    const g = fresh()
    g.key('s')
    g.events.length = 0
    g.key('p')
    expect(g.events[0]).toEqual({ t: 'link', href: PRIVACY_URL })
    g.settingsPage = 99
    expect(rows(g, false).join('\n')).toContain('P) Privacy policy')
  })
})

describe('a store build', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })
  const build = async (store: string) => {
    vi.resetModules()
    vi.stubEnv('VITE_NAQBU_STORE', store)
    const [{ Game: StoreGame }, view, channel] = await Promise.all([import('../src/game/game'), import('../src/game/view'), import('../src/channel')])
    return { StoreGame, view, channel }
  }

  it.each(['appstore', 'play'])('has no testing mode (%s): G and five taps on the Settings title do nothing, and a stored flag is ignored', async store => {
    const { StoreGame } = await build(store)
    const g = new StoreGame({ deaths: 0, wins: 0, lastName: '' })
    g.newGame('Tester')
    g.mode = 'settings'
    g.key('G')
    for (let i = 0; i < 5; i++) g.key('settings:title')
    for (let i = 0; i < 5; i++) g.click(40, g.settingsTitleRow)
    for (let i = 0; i < 5; i++) g.tapSettingsTitle()
    expect(g.prefs.god).toBeUndefined()
    expect(g.p.godMode).toBeUndefined()
    expect(g.events.some(e => e.t === 'cue')).toBe(false)
    g.prefs.god = true
    g.mode = 'play'
    g.hurt(1e9, 'a gallû demon')
    expect([g.mode, g.p.godMode]).toEqual(['dead', undefined])
  })

  it('keeps the testing mode in the web game', () => {
    const g = fresh()
    g.newGame('Tester')
    g.mode = 'settings'
    g.key('G')
    expect(g.prefs.god).toBe(true)
    g.mode = 'play'
    g.hurt(1e9, 'a gallû demon')
    expect([g.mode, g.p.godMode]).toEqual(['play', true])
  })

  it('keeps App Store title links within the game and its privacy page', async () => {
    const { view } = await build('appstore')
    expect(view.TITLE_FOOT_LINKS.map(l => l.text)).toEqual(['MIT License', 'Privacy'])
    expect(view.TITLE_FOOT_LINKS.map(l => l.href).join(' ')).not.toMatch(/download|lukesteuber/)
  })

  it('carries the page\'s handle for scripts only when a build is made for a check', async () => {
    const { channel } = await build('appstore')
    expect([channel.STORE_BUILD, channel.TEST_HANDLE]).toEqual([true, false])
    vi.stubEnv('VITE_NAQBU_HANDLE', '1')
    vi.resetModules()
    expect((await import('../src/channel')).TEST_HANDLE).toBe(true)
    // main.ts sets window.__umbral only outside a store build, or with that flag.
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
    expect(main).toContain('if (!STORE_BUILD || TEST_HANDLE) (window as unknown as { __umbral: unknown }).__umbral = {')
    expect(main.match(/__umbral/g)).toHaveLength(2)
  })

  it('a downloaded app shows the license as a page of the game with a way back; a browser keeps the link to the file', async () => {
    const license = readFileSync(new URL('../LICENSE', import.meta.url), 'utf8')
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
    // The title's link is a button there, pressing the game's own key, never an address to follow.
    expect(main).toContain("if (SHELL && !WOLF && line === TITLE_LICENSE) {")
    expect(main).toContain("button.addEventListener('click', () => press('title:license'))")
    // In a browser the key does nothing: the link opens the text file, as it always has.
    const web = fresh()
    web.key('title:license')
    expect(web.mode).toBe('title')
    vi.resetModules()
    vi.stubEnv('VITE_NAQBU_SHELL', '1')
    vi.stubEnv('VITE_NAQBU_STORE', 'appstore')
    const [{ Game: AppGame }, view, { Term: AppTerm }, reader] = await Promise.all([import('../src/game/game'), import('../src/game/view'), import('../src/core/term'), import('../src/screenReader')])
    for (const [compact, menuRows] of [[false, 30], [true, 30], [true, 20]] as const) {
      const g = new AppGame({ deaths: 0, wins: 0, lastName: '' })
      g.touchHints = compact
      g.menuRows = menuRows
      g.key('title:license')
      expect(g.mode).toBe('note')
      // Every page of it, turned as any reader turns: the whole license, in order.
      let read = ''
      for (let page = 0; page < 12; page++) {
        const t = new AppTerm()
        view.drawGame(t, g, 0, compact)
        const shown = Array.from({ length: 30 }, (_, y) => t.row(y))
        if (page === 0) expect(shown.join('\n')).toContain('MIT License')
        // The way back is drawn on every page.
        expect(g.menuTaps!.some(tap => tap.key === 'Escape'), `compact ${compact}, rows ${menuRows}, page ${page}`).toBe(true)
        // What the page shows, without its frame, its page count and its buttons.
        read += ` ${shown.map(row => row.replace(/[│┌┐└┘─]/g, ' ')).filter(row => !/Page \d+ of \d+|Prev|Next|Back|MIT License/.test(row)).join(' ')}`
        const before = g.menuScroll
        g.key('PageDown')
        if (g.menuScroll === before) break
      }
      for (const para of license.trim().split(/\n\s*\n/).slice(1)) expect(read.replace(/\s+/g, ' ')).toContain(para.replace(/\s+/g, ' '))
      // The semantic copy says the same and offers the same way back.
      const page = reader.screenReaderPage(g, compact)!
      expect([page.id, page.title, page.actions]).toEqual(['note', 'MIT License', [{ key: 'Escape', label: 'Back' }]])
      expect(page.paragraphs[0]).toMatch(/^Copyright \(c\) \d{4} Luke Steuber$/)
      g.key('Escape')
      expect(g.mode).toBe('title')
      expect(g.events).toEqual([])
    }
    // Only from the title: a run in progress has no such key.
    const g = new AppGame({ deaths: 0, wins: 0, lastName: '' })
    g.newGame('Tester')
    const mode = g.mode
    g.key('title:license')
    expect(g.mode).toBe(mode)
  })

  it('a downloaded app shows a seed without the address-bar instruction; a browser keeps it', async () => {
    const seeded = (G: typeof Game, drawn: typeof drawGame, T: typeof Term) => {
      const g = new G({ deaths: 0, wins: 0, lastName: '' })
      g.nextSeed = 'uruk'
      g.newGame('Gilgamesh')
      expect(g.seed).toBe('uruk')
      g.hurt(1e9, 'a gallû demon')
      const screens: string[] = []
      for (const mode of ['dead', 'won'] as const) {
        g.mode = mode
        const t = new T()
        drawn(t, g, 0, false)
        screens.push(Array.from({ length: 30 }, (_, y) => t.row(y)).join('\n'))
      }
      return screens
    }
    for (const screen of seeded(Game, drawGame, Term)) expect(screen).toContain('Seed uruk  ·  replay it with ?seed=uruk')
    vi.resetModules()
    vi.stubEnv('VITE_NAQBU_SHELL', '1')
    const [{ Game: AppGame }, view, { Term: AppTerm }] = await Promise.all([import('../src/game/game'), import('../src/game/view'), import('../src/core/term')])
    for (const screen of seeded(AppGame, view.drawGame, AppTerm)) {
      expect(screen).toContain('Seed uruk')
      expect(screen).not.toMatch(/\?seed=|replay it/)
    }
    expect(view.seedLine('uruk')).toBe('Seed uruk')
    // The end panel beside the terminal says the same words.
    expect(readFileSync(new URL('../src/titleMenu.ts', import.meta.url), 'utf8')).toContain('${esc(seedLine(String(game.seed)))}')
  })

  it('a store build\'s cannot-draw page sends no one to the web game; the direct downloads keep the line', () => {
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
    expect(main).toContain("${STORE_BUILD ? '' : ' The game also plays in a browser at naqbu.com.'}</p>")
    expect(main.match(/also plays in a browser/g)).toHaveLength(1)
  })

  it('a build inside another site or an app registers no service worker and never looks for a release', async () => {
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
    expect(main).toContain("if (import.meta.env.PROD && !EMBEDDED && 'serviceWorker' in navigator) {")
    expect(main).toContain('if (import.meta.env.PROD && !watching && !EMBEDDED) watchForUpdates({')
    vi.stubEnv('VITE_NAQBU_EMBED', '1')
    vi.resetModules()
    expect((await import('../src/channel')).EMBEDDED).toBe(true)
    vi.unstubAllEnvs()
    vi.stubEnv('VITE_NAQBU_SHELL', '1')
    vi.resetModules()
    expect((await import('../src/channel')).EMBEDDED).toBe(true)
    vi.unstubAllEnvs()
    vi.resetModules()
    expect((await import('../src/channel')).EMBEDDED).toBe(false)
  })
})

describe('Settings shows what each setting does', () => {
  it('draws the note under its setting, wide and narrow, short window included', () => {
    for (const [compact, menuRows] of [[false, 30], [true, 30], [true, 20]] as const) {
      const g = fresh()
      g.touchHints = compact
      g.menuRows = menuRows
      g.key('s')
      expect(g.mode).toBe('settings')
      const lines = g.settingsLines()
      const privacy = lines.findIndex(l => l.label === 'Privacy policy')
      g.settingsPage = Math.floor(privacy / g.settingsPageSize)
      const screen = rows(g, compact)
      const at = screen.findIndex(line => line.includes('Privacy policy'))
      expect(at, `compact ${compact}, rows ${menuRows}`).toBeGreaterThan(-1)
      const under = screen.slice(at + 1, at + 3).join(' ').replace(/\s+/g, ' ')
      for (const word of lines[privacy].note.split(' ').slice(0, 5)) expect(under).toContain(word)
      // Every setting on the page keeps its own rows: no note runs into the next name.
      const shown = lines.slice(g.settingsPage * g.settingsPageSize, (g.settingsPage + 1) * g.settingsPageSize)
      for (const line of shown) expect(screen.filter(row => row.includes(`${line.key}) ${line.label}`)).length).toBe(1)
    }
  })

  it('fits every note in the lines it has: two of 33 letters on a phone, one of 67 on a wide screen', () => {
    const long = fresh().settingsLines().filter(line => !line.note || historyWrap(line.note, 33).length > 2 || historyWrap(line.note, 67).length > 1)
    expect(long.map(line => `${line.label}: ${line.note}`)).toEqual([])
  })
})
