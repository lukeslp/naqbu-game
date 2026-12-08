import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COLS, MSG_ROWS, Term } from '../src/core/term'
import { Game, type Mode } from '../src/game/game'
import { DEPTH_STYLES } from '../src/game/style'
import { drawGame } from '../src/game/view'
import { morphWindow } from '../src/render/morph'
import { FRAME_MORPH, isTablet, MENU_MORPH, SPLIT_FLAP, menuPresentation, menuSnapshot, menuTransition } from '../src/menuTransitions'

function game(): Game {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Reader', 'menu-transitions', { inherit: false })
  g.mode = 'play'
  return g
}

const tablets: Mode[] = ['store', 'inv', 'info', 'spells', 'guide', 'history', 'lesson', 'help', 'settings', 'lookinfo', 'journal', 'encounter', 'more', 'name', 'note']
const picture = (mode: Mode, page = '[]') => ({ mode, page })

describe('reading and choosing on a tablet', () => {
  it("fades every menu and reader in place, using a box's edges when it stands over the map", () => {
    const box = { x0: 26, y0: 2, x1: 80, y1: 20 }
    // Frequent popups are quicker than full readers, including on phones.
    const popups: Mode[] = ['store', 'inv', 'info', 'spells', 'help', 'more']
    for (const mode of tablets) {
      expect(isTablet(mode), mode).toBe(true)
      const popup = popups.includes(mode)
      expect(menuTransition(picture('play'), picture(mode)), mode).toMatchObject(popup ? MENU_MORPH.open : MENU_MORPH.screen)
      expect(menuTransition(picture('play'), picture(mode))?.rect, mode).toBeNull()
      expect(menuTransition(picture('play'), { mode, page: '[]', box, overMap: true })).toMatchObject(MENU_MORPH.open)
      if (mode === 'name') expect(menuTransition(picture(mode), picture('play'))).toBeNull()
      else {
        expect(menuTransition(picture(mode), picture('play')), mode).toMatchObject(popup ? MENU_MORPH.close : MENU_MORPH.screen)
        expect(menuTransition({ mode, page: '[]', box, overMap: true }, picture('play'))).toMatchObject(MENU_MORPH.close)
      }
    }
    // A phone's pack: the whole frame changes, since the map was cleared for it, but about the menu's own middle.
    const narrow = { x0: 20, y0: 1, x1: 60, y1: 28 }
    expect(menuTransition(picture('play'), { mode: 'inv', page: '[]', box: narrow, overMap: false })).toMatchObject({ style: MENU_MORPH.open.style, rect: null, cells: null, center: [39.5, 14] })
    expect(menuTransition({ mode: 'inv', page: '[]', box: narrow, overMap: false }, picture('play'))).toMatchObject({ style: MENU_MORPH.close.style, rect: null, center: [39.5, 14] })
    expect(MENU_MORPH.open.seconds).toBeLessThan(MENU_MORPH.screen.seconds)
    expect(menuTransition(picture('title'), picture('settings'))?.seconds).toBe(MENU_MORPH.screen.seconds)
    expect(menuTransition(picture('guide'), picture('title'))?.seconds).toBe(MENU_MORPH.screen.seconds)
  })

  it('fades between tablets and pages without moving their letters', () => {
    const box = { x0: 26, y0: 2, x1: 80, y1: 20 }
    expect(menuTransition({ mode: 'inv', page: '["gear"]', box, overMap: true }, { mode: 'info', page: '[123]', box, overMap: true })).toMatchObject(MENU_MORPH.swap)
    // A reader takes a slightly longer fade than a frequently opened popup.
    expect(menuTransition(picture('inv', '["gear"]'), picture('info', '[123]'))).toMatchObject(MENU_MORPH.swap)
    expect(menuTransition(picture('more'), picture('history'))).toMatchObject(MENU_MORPH.screen)
    expect(menuTransition(picture('history'), picture('guide'))).toMatchObject(MENU_MORPH.screen)
    expect(menuTransition(picture('store', '[false,0]'), picture('store', '[true,4]'))).toMatchObject(MENU_MORPH.page)
    expect(MENU_MORPH.page.style).toBe('crossfade')
    expect(menuTransition(picture('inv'), picture('inv', '[1]'))?.kind).toBe('page')
    expect(menuTransition(picture('store', '[false,0]'), picture('store', '[false,0]'))).toBeNull()
  })

  it('never sweeps a wipe across the screen: menus, frames, pages, arrivals or the story', () => {
    const styles = [...Object.values(MENU_MORPH), ...Object.values(FRAME_MORPH), SPLIT_FLAP].map(m => m.style)
    for (const d of Object.keys(DEPTH_STYLES)) styles.push(DEPTH_STYLES[Number(d)].arrive ?? 'fall')
    expect(styles).not.toContain('wipe')
    expect(readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')).not.toContain("'wipe'")
  })

  it('keeps routine fades short and stationary while giving rare reward frames room', () => {
    for (const m of Object.values(MENU_MORPH)) {
      expect(m.style).toBe('crossfade')
      expect(m.seconds).toBeGreaterThanOrEqual(0.12)
      expect(m.seconds).toBeLessThanOrEqual(0.25)
    }
    expect(MENU_MORPH.page.seconds).toBeLessThan(MENU_MORPH.open.seconds)
    expect(SPLIT_FLAP.seconds).toBeLessThanOrEqual(0.35)
    for (const m of Object.values(FRAME_MORPH)) {
      const { dur } = morphWindow(m.style, 40, 15, [40, 15], 80, 30)
      expect(m.seconds * dur / 2 * 60, m.style).toBeGreaterThanOrEqual(6)
    }
  })

  it('limits a popup to its box and buttons while allowing changed cells across a reader', () => {
    const box = { x0: 26, y0: 2, x1: 80, y1: 20 }
    const pack = { mode: 'inv' as Mode, page: '[]', box, overMap: true }
    const about = { mode: 'info' as Mode, page: '[]', box: { x0: 26, y0: 2, x1: 80, y1: 26 }, overMap: true }
    const map = { mode: 'play' as Mode, page: '[]', box: null, overMap: false }
    expect(menuTransition(map, pack)).toMatchObject({ rect: box, center: [52.5, 10.5] })
    expect(menuTransition(pack, map)).toMatchObject({ rect: box })
    expect(menuTransition(pack, about)?.rect).toEqual({ x0: 26, y0: 2, x1: 80, y1: 26 })
    // Its own buttons (a Close button by the message line) come and go with it; nothing else.
    const close = { x0: 1, y0: 25, x1: 16, y1: 28 }
    expect(menuTransition(map, { ...pack, parts: [box, close] })?.cells).toEqual([box, close])
    expect(menuTransition({ ...pack, parts: [box, close] }, map)?.cells).toEqual([box, close])
    expect(menuTransition(map, pack)?.cells).toEqual([box])
    expect(menuTransition(map, { mode: 'guide', page: '[]', box: null, overMap: false })?.cells).toBeNull()
    // Reader bounds retain their centre for alternative effects in the lab.
    const guide = { mode: 'guide' as Mode, page: '[]', box: { x0: 10, y0: 1, x1: 70, y1: 29 }, overMap: false }
    expect(menuTransition(map, guide)).toMatchObject({ rect: null, center: [39.5, 14.5] })
    expect(menuTransition(guide, map)).toMatchObject({ rect: null, center: null })
    expect(menuTransition(pack, guide)?.rect).toBeNull()
  })

  it('records which screens stand over the live map as they are drawn', () => {
    const g = game()
    const term = new Term()
    g.key('i')
    drawGame(term, g, 0, false)
    expect(g.mode).toBe('inv')
    expect(g.menuOverMap).toBe(true)
    expect(g.menuBox!.x1).toBe(COLS)
    expect(g.menuBox!.y1).toBeLessThan(MSG_ROWS[0])
    // The box and its Close button, which stands apart from it.
    expect(g.menuParts.length).toBeGreaterThan(1)
    expect(g.menuParts[0]).toEqual(g.menuBox)
    g.key('Escape')
    drawGame(term, g, 0, false)
    expect(g.menuOverMap).toBe(false)
    expect(g.menuBox).toBeNull()
    g.mode = 'settings'
    drawGame(term, g, 0, false)
    expect(g.menuOverMap).toBe(false)
    expect(g.menuBox).not.toBeNull()
    // A screen with no box of its own opens from the middle of the screen.
    expect(menuTransition({ mode: 'play', page: '[]' }, { mode: 'guide', page: '[]', box: null })?.center).toEqual([39.5, 14.5])
    // A phone's narrow menus clear the map, so they change whole.
    g.mode = 'inv'
    drawGame(term, g, 0, true)
    expect(g.menuOverMap).toBe(false)
  })

  it('leaves the story, death, arrivals, victory and ordinary map movement to their own transitions', () => {
    for (const [from, to] of [['play', 'dead'], ['name', 'intro'], ['intro', 'play'], ['dead', 'play'], ['play', 'won'], ['stairs', 'play'], ['play', 'dir']] as const) {
      expect(menuTransition(picture(from), picture(to)), `${from} to ${to}`).toBeNull()
    }
    expect(menuTransition(picture('intro', '[0]'), picture('intro', '[1]'))).toBeNull()
  })

  it('cuts every menu change when reduced motion or Clean display makes the host quiet', () => {
    for (const mode of tablets) {
      expect(menuTransition(picture('play'), picture(mode), true)).toBeNull()
      expect(menuTransition(picture(mode, '[0]'), picture(mode, '[1]'), true)).toBeNull()
      expect(menuTransition(picture(mode), picture('play'), true)).toBeNull()
    }
  })

  it('recognizes deliberate section, page and explanation navigation in either layout', () => {
    const changes: [Mode, (g: Game) => void][] = [
      ['store', g => { g.storeSell = !g.storeSell }],
      ['store', g => { g.menuScroll += 4 }],
      ['inv', g => { g.invTab = 'gear' }],
      ['inv', g => { g.invPurpose = 'drop' }],
      ['inv', g => { g.menuScroll += 4 }],
      ['info', g => { g.infoItem = g.makeItem('dagger') }],
      ['spells', g => { g.menuScroll += 4 }],
      ['guide', g => { g.guideTab++ }],
      ['guide', g => { g.guideScroll++ }],
      ['guide', g => { g.menuScroll += 4 }],
      ['history', g => { g.historyTopic = 'food' }],
      ['history', g => { g.historyScroll = 12 }],
      ['history', g => { g.menuScroll += 4 }],
      ['lesson', g => { g.lessonTopic = 'backup' }],
      ['lesson', g => { g.lessonStep++ }],
      ['lesson', g => { g.menuScroll += 4 }],
      ['more', g => { g.menuScroll += 4 }],
      ['journal', g => { g.menuScroll += 4 }],
      ['encounter', g => { g.menuScroll += 4 }],
      ['dead', g => { g.menuScroll += 4 }],
      ['won', g => { g.menuScroll += 4 }],
      ['help', g => { g.helpPage++ }],
      ['settings', g => { g.settingsPage++ }],
    ]
    for (const [mode, change] of changes) {
      const g = game()
      g.mode = mode
      // Start from a different pack section so this case really turns a page.
      if (mode === 'inv') g.invTab = 'consumables'
      const before = menuSnapshot(g)
      change(g)
      expect(menuTransition(before, menuSnapshot(g))?.seconds, mode).toBe(MENU_MORPH.page.seconds)
    }
  })

  it('does not morph for buying, stat notices, choices, settings toggles or reader scroll', () => {
    const g = game()
    g.infoItem = g.p.weapon
    for (const mode of tablets) {
      g.mode = mode
      const before = menuSnapshot(g)
      g.p.gold++
      g.p.hp--
      g.packChoice = 'a'
      g.lessonNotice = 'Backup exported.'
      g.nameBuf = 'Another name'
      g.prefs.cues = !g.prefs.cues
      g.say('The shopkeeper nods.')
      if (g.infoItem) g.infoItem.qty++
      expect(menuTransition(before, menuSnapshot(g)), mode).toBeNull()
    }
  })

  it('captures normalized phone pages after drawing without inventing a second page turn', () => {
    const g = game()
    g.openGuide('play', 0)
    const term = new Term()
    drawGame(term, g, 0, true)
    const first = menuSnapshot(g)
    expect(g.menuPages!.total).toBeGreaterThan(1)
    g.key('PageDown')
    expect(menuTransition(first, menuSnapshot(g))?.seconds).toBe(MENU_MORPH.page.seconds)
    drawGame(term, g, 0, true)
    const shown = menuSnapshot(g)
    drawGame(term, g, 1, true)
    expect(menuTransition(shown, menuSnapshot(g))).toBeNull()
  })

  it("keeps the depth's look behind menus but starts nothing new, without changing the map, turns or RNG", () => {
    const g = game()
    g.changeLevel(7, 'down')
    g.mode = 'play'
    const before = g.serialize()
    const map = g.presentation()
    for (const mode of tablets) {
      const menu = menuPresentation(mode, map)
      expect(menu.depth).toBe(7)
      expect(menu.player).toEqual(map.player)
      expect(menu.boss).toBe(map.boss)
      expect(menu.attractors).toBe(map.attractors)
      expect(menu.loot).toEqual([])
      expect(menu.embers).toEqual([])
      expect(menu.eyes).toEqual([])
    }
    expect(menuPresentation('play', map)).toBe(map)
    expect(map.depth).toBe(7)
    const after = g.serialize()
    expect(after.p).toEqual(before.p)
    expect(after.rng).toEqual(before.rng)
  })
})
