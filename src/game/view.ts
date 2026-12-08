import { CHARSET, COLS, F, HINT_ROW, MSG_ROWS, STATUS_ROW, type Term } from '../core/term'
import { WOLF } from './pack'
import { encounterDef } from './encounters'
import { wolfStreetCell } from './packs/wolf/neighborhood'
import { moodText } from './moodtext'
import { MOOD_COLORS } from './packs/wolf/rules'
import { WOLF_ENDINGS, WOLF_EPITAPHS, WOLF_TEXT } from './packs/wolf/world'
import { ITEM_BY_ID } from './data/items'
import { MONSTER_BY_ID } from './data/monsters'
import { themeFor } from './data/levels'
import { C, FOOD_MAX, HUNGRY, MEAL, INV_TABS, heirName, INV_TOP, INV_X, titleKeys, TITLE_CHOICE, TITLE_KEYS_ROW, RARITY_COLOR, XP_TABLE, packVerbs, slotOf, stairsPrompt, type Game, type InvPurpose } from './game'
import { CLASSES, SPELLS, type ClassDef, type KitDef } from './data/classes'
import { PERSONAL_GODS, WORSHIP_KEY } from './data/gods'
import { kigalFeet, GANZIR, MENU_BOX, MENU_LINE_MAX, MENU_SUB_MAX, MENU_LINES_TOP, MENU_MAX_LINES, MENU_TABS_ROW, OBELISK, STELE, buildingMenu, describeItem } from './town'
import { MAP_H, MAP_W, MAP_X, MAP_Y, idx } from './mapgen'
import { BANNER, BANNER_FROM, WEDGE_BANNER } from './banner'
import { LATIN_CELLS, LOGO_ROWS, LOGO_WIDTH, SIGN_CELLS, drawnWedge, pressCells, pressPhase } from './logoPress'
import { HOLD, SHAPES, drawFrame, pose, rasterMemory, rasterize, shapePoints, writeRaster, type RasterMemory } from '../anim/shapes'
import { itemShape } from '../anim/item-shapes'
import { T, type Item, type Level, type Message } from './types'
import { GUIDE_TABS, GUIDE_TABS_ROW, guideEntries, guideTabSpans } from './itemGuide'
import { HISTORY_PAGE_ROWS, historyPage, historyWrap } from './history'
import { lessonScreen, TIP_LABELS } from './tutorials'
import { describeSpot } from './look'
import { PRIVACY_URL, SAVED_HERE, SHELL, STORE_BUILD, titleFoot } from '../channel'
import { LICENSE_PAGE } from '../license'

const PLAY_HINT = WOLF ? '? help  i pack  > onward  J journal  M messages  ; look' : '? help  i pack  g get  > down  R rest  M messages  0 whole'
export const MESSAGE_HINT = { x: PLAY_HINT.indexOf('M messages'), row: HINT_ROW, text: 'M messages' }

/** The title page's faint field of script. */
const SHEET_CHARS = [...'ABDEGHIKLMNPQRSTUZabdeghiklmnpqrstuzŠšḫṭĀāīū▼◀▲▶◢◣◤◥∴∵⁘·:;']

function scale(c: number, k: number): number {
  const r = Math.min(255, ((c >> 16) & 255) * k)
  const g = Math.min(255, ((c >> 8) & 255) * k)
  const b = Math.min(255, (c & 255) * k)
  return (r << 16) | (g << 8) | b
}

function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round((((a >> s) & 255) * (1 - t)) + (((b >> s) & 255) * t))
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

function center(term: Term, y: number, s: string, color: number, flags: number = F.UI): void {
  term.text(Math.max(0, Math.floor((COLS - s.length) / 2)), y, s, color, flags)
}

interface TerminalAction { key: string; label: string; selected?: boolean; disabled?: boolean }
const menuRows = (g: Game, compact: boolean): number => compact ? g.menuRows : 30
/**
 * The footer's buttons: three rows, then a clear row, then the container's bottom border (boxes
 * end two rows above the screen's last), so a button never sits on or cuts into its frame.
 */
const footerTop = (g: Game, compact: boolean): number => menuRows(g, compact) - 6

/** A drawn control and its hit rectangle are always laid out together. */
function terminalButton(term: Term, g: Game, x: number, y: number, w: number, h: number, action: TerminalAction): void {
  const focused = g.menuFocus === action.key
  const color = action.disabled ? C.dim : focused || action.selected ? C.gold : C.ui
  term.fill(x, y, w, h)
  term.box(x, y, w, h, color)
  const lines = buttonLines(action.label, w - 2).slice(0, h - 2)
  lines.forEach((line, i) => term.text(x + Math.floor((w - line.length) / 2), y + 1 + i, line, action.disabled ? C.dim : focused || action.selected ? C.gold : 0xffffff))
  if (!action.disabled) {
    g.menuTaps ??= []
    for (let row = y; row < y + h; row++) g.menuTaps.push({ row, x0: x, x1: x + w, key: action.key, label: row === y + 1 ? action.label : '' })
  }
}

function terminalRow(term: Term, g: Game, compact: boolean, y: number, actions: TerminalAction[], h = 3, bounds?: { x: number; width: number }): void {
  if (!actions.length) return
  const x = bounds?.x ?? (compact ? 21 : 4), width = bounds?.width ?? (compact ? 38 : 72)
  const gap = 1, w = Math.floor((width - gap * (actions.length - 1)) / actions.length)
  actions.forEach((action, i) => terminalButton(term, g, x + i * (w + gap), y, i === actions.length - 1 ? width - i * (w + gap) : w, h, action))
}

const readerPages = new WeakMap<Game, string>()
const readerFocus = new WeakMap<Game, string | null>()

/** The same terminal reader serves observations, conversations and the command list. */
/** The frame the footer's buttons sit inside this frame, when a screen's box is narrower than the default row. */
let footerBounds: { x: number; width: number } | null = null

function drawReader(term: Term, g: Game, compact: boolean, page: { title: string; status: string; paragraphs: string[]; actions: TerminalAction[] }, columns = 1): void {
  const x = compact ? 20 : 6, width = compact ? 40 : 68
  const bottom = footerTop(g, compact) - 1
  term.box(x, 1, width, menuRows(g, compact) - 2, C.ui, page.title)
  footerBounds = { x: x + 1, width: width - 2 }
  g.menuTitle = page.title
  g.menuSay = [{ text: page.title }, ...page.paragraphs.map(text => ({ text }))]
  const id = JSON.stringify([g.mode, page.title, page.paragraphs, page.actions.map(a => a.key), compact, menuRows(g, compact)])
  if (readerPages.get(g) !== id) { readerPages.set(g, id); g.menuScroll = 0 }
  const actions = page.actions.filter(a => a.key !== 'Escape')
  const actionWidth = Math.floor((width - 2 - (columns - 1)) / columns)
  const choices = []
  for (let i = 0; i < actions.length; i += columns) {
    const row = actions.slice(i, i + columns)
    choices.push({ lines: [] as string[], height: Math.max(3, ...row.map(action => buttonLines(action.label, actionWidth - 2).length + 2)), actions: row })
  }
  const blocks = [
    ...page.paragraphs.flatMap(text => [...historyWrap(text, width - 4).map(line => ({ lines: [line], height: 1, actions: [] as TerminalAction[] })), { lines: [''], height: 1, actions: [] as TerminalAction[] }]),
    ...choices,
  ]
  const top = page.status ? 5 : 3
  if (page.status) historyWrap(page.status, width - 4).slice(0, 2).forEach((line, i) => term.text(x + 2, 3 + i, line, C.dim))
  const pages: { start: number; end: number }[] = []
  for (let start = 0; start < blocks.length;) {
    let end = start, used = 0
    while (end < blocks.length && used + blocks[end].height <= bottom - top) used += blocks[end++].height
    if (end === start) end++
    pages.push({ start, end }); start = end
  }
  if (!pages.length) pages.push({ start: 0, end: 0 })
  let index = 0
  for (let i = 1; i < pages.length && pages[i].start <= g.menuScroll; i++) index = i
  // Tabbing to a command reveals its page; paging by hand still stays where the player put it.
  if (readerFocus.get(g) !== g.menuFocus) {
    readerFocus.set(g, g.menuFocus)
    const focused = blocks.findIndex(block => block.actions.some(action => action.key === g.menuFocus))
    const visible = pages.findIndex(page => focused >= page.start && focused < page.end)
    if (visible >= 0) index = visible
  }
  const current = pages[index]
  g.menuScroll = current.start
  g.menuPages = { previous: pages[index - 1]?.start ?? null, next: pages[index + 1]?.start ?? null, page: index + 1, total: pages.length }
  let y = top
  for (const block of blocks.slice(current.start, current.end)) {
    if (block.actions.length) terminalRow(term, g, compact, y, block.actions, block.height, { x: x + 1, width: width - 2 })
    else block.lines.forEach((line, i) => term.text(x + 2, y + i, line, C.text))
    y += block.height
  }
  if (pages.length > 1) term.text(x + 2, bottom, `Page ${index + 1} of ${pages.length}`, C.dim)
}

/** Compact layouts frame the terminal's own menus; only the gameplay controls surround it. */
/** Modes that show the map itself, with no menu up. */
const ON_MAP = new Set(['play', 'dir', 'stairs', 'look'])

/** The smallest rectangle around a screen's boxes. */
function boundsOf(boxes: readonly { x0: number; y0: number; x1: number; y1: number }[]): Game['menuBox'] {
  if (!boxes.length) return null
  return { x0: Math.min(...boxes.map(b => b.x0)), y0: Math.min(...boxes.map(b => b.y0)), x1: Math.max(...boxes.map(b => b.x1)), y1: Math.max(...boxes.map(b => b.y1)) }
}

export function drawGame(term: Term, g: Game, now: number, compact = false): void {
  g.menuTaps = []
  g.menuSay = []
  g.menuBox = null
  g.menuOverMap = false
  g.menuParts = []
  footerBounds = null
  drawGameContent(term, g, now, compact)
  // A screen of its own: its box is everything it drew. (A box over the map was noted as it went up.)
  if (!g.menuOverMap) g.menuBox = ON_MAP.has(g.mode) ? null : boundsOf(term.boxes)
  const navBoxes = term.boxes.length
  drawMenuNavigation(term, g, compact)
  // A menu over the map owns its navigation buttons too, so they come and go with it.
  if (g.menuOverMap) g.menuParts.push(...term.boxes.slice(navBoxes))
  drawTutorialInvitation(term, g, compact)
  // Hidden semantic controls share the terminal's visible keyboard-focus indication.
  if (g.menuFocus) for (const hit of g.menuTaps ?? []) {
    if (hit.key !== g.menuFocus) continue
    for (let x = hit.x0 ?? 0; x < (hit.x1 ?? COLS); x++) {
      const i = (hit.row * COLS + x) * 3
      term.color[i] = ((C.gold >> 16) & 255) / 255
      term.color[i + 1] = ((C.gold >> 8) & 255) / 255
      term.color[i + 2] = (C.gold & 255) / 255
    }
  }
  // Keep focus recognizable without color. Reuse a control's existing corners, or its blank
  // text gutter; neither the label/value nor the drawn/tappable bounds change.
  const focused = g.menuTaps?.filter(hit => hit.key === g.menuFocus) ?? []
  if (focused.length) {
    const x0 = Math.min(...focused.map(hit => hit.x0 ?? 0)), x1 = Math.max(...focused.map(hit => hit.x1 ?? COLS))
    const y0 = Math.min(...focused.map(hit => hit.row)), y1 = Math.max(...focused.map(hit => hit.row)) + 1
    const box = term.boxes.find(box => box.x0 === x0 && box.x1 === x1 && box.y0 === y0 && box.y1 === y1)
    if (box) {
      term.put(x0, y0, '╔', C.gold, 0, F.UI); term.put(x1 - 1, y0, '╗', C.gold, 0, F.UI)
      term.put(x0, y1 - 1, '╚', C.gold, 0, F.UI); term.put(x1 - 1, y1 - 1, '╝', C.gold, 0, F.UI)
    } else {
      const text = focused.find(hit => hit.label && term.row(hit.row).includes(hit.label))
      const x = (text?.x0 ?? 0) + 1
      if (text && x < (text.x1 ?? COLS) && CHARSET[term.glyph[text.row * COLS + x]] === ' ') term.put(x, text.row, '▶', C.gold, 0, F.UI)
    }
  }
}

/** A quiet invitation belongs to the game grid, with the same Read and Skip targets on every device. */
function drawTutorialInvitation(term: Term, g: Game, compact: boolean): void {
  if (!g.tutorialVisible || !g.pendingTip || g.mode !== 'play' && (compact || g.mode !== 'store')) return
  const label = `Tip: ${TIP_LABELS[g.pendingTip]}`
  if (!compact && g.mode === 'play') {
    term.fill(0, MSG_ROWS[0], COLS, 2)
    term.text(1, MSG_ROWS[0], label, C.gold)
    term.text(1, MSG_ROWS[1], '[ Read ]   [ Skip ]', C.ui)
    g.menuTaps ??= []
    g.menuTaps.push({ row: MSG_ROWS[1], x0: 1, x1: 9, key: 'tip:read', label: 'Read' }, { row: MSG_ROWS[1], x0: 12, x1: 20, key: 'tip:skip', label: 'Skip' })
  } else {
    const px = compact ? g.cellX(g.p.x) : 12, py = compact ? g.cellY(g.p.y) : 18
    const x = compact ? Math.max(MAP_X, Math.min(COLS - 20, px - 10)) : 2
    const y = compact ? py + 6 < MAP_Y + MAP_H ? py + 2 : Math.max(MAP_Y, py - 5) : 20
    // Beside a desktop shop the tip covers the side panel from its first column, so none of it shows through.
    if (compact) term.fill(x, y, 20, 4)
    else term.fill(0, y, x + 20, 4)
    term.text(x, y, `Tip: ${{ backup: 'Back up this run', home: 'Expand your home', obelisk: 'Return quickly', ganzir: 'Go below' }[g.pendingTip]}`, C.gold)
    terminalRow(term, g, compact, y + 1, [{ key: 'tip:read', label: 'Read' }, { key: 'tip:skip', label: 'Skip' }], 3, { x, width: 20 })
  }
}

function drawGameContent(term: Term, g: Game, now: number, compact: boolean): void {
  term.clear()
  g.menuPages = null
  // A closed or hidden About object begins a fresh turn when it is shown again.
  if (g.mode !== 'info' || compact || infoAnimation.get(g)?.it !== g.infoItem) infoAnimation.delete(g)
  switch (g.mode) {
    case 'title':
      return drawTitle(term, g, now, compact)
    case 'name':
      return drawName(term, g, compact)
    case 'intro':
      return drawIntro(term, g, now, compact)
    case 'dead':
      return drawTomb(term, g, compact)
    case 'won':
      return drawWon(term, g, compact)
    case 'settings':
      return drawSettings(term, g, compact)
    case 'saves':
      return drawSaves(term, g, compact)
    case 'encounter':
      return drawReader(term, g, compact, g.encounterPage())
    case 'journal':
      {
        const page = journalPage(g)
        return drawReader(term, g, compact, { title: page.title, status: `${page.entries.length} ${page.entries.length === 1 ? 'entry' : 'entries'}`, paragraphs: [page.intro, ...(page.entries.length ? page.entries.map(line => `• ${line}`) : [page.empty])], actions: [] })
      }
    case 'more':
      return drawReader(term, g, compact, { title: 'More', status: '', paragraphs: g.refreshNotice ? [g.refreshNotice] : [], actions: g.moreActions() }, 2)
    case 'note':
      if (!WOLF) return drawReader(term, g, compact, { ...LICENSE_PAGE, status: '', actions: [] })
      return drawReader(term, g, compact, { title: 'Before you begin', status: '', paragraphs: [WOLF_TEXT.contentNote], actions: [{ key: 'note:calm', label: `Reduced motion and effects: ${g.prefs.calm ? 'On' : 'Off'}` }] })
    case 'guide':
      return drawGuide(term, g, compact)
    case 'lesson':
      return drawLesson(term, g, compact)
    case 'history':
      return drawHistory(term, g, compact)
    case 'lookinfo':
      {
        const spot = describeSpot(g, g.lookX, g.lookY)
        return drawReader(term, g, compact, { title: spot.title, status: '', paragraphs: spot.paragraphs.length ? spot.paragraphs : ['There is nothing more to describe.'], actions: [] })
      }
  }
  drawMap(term, g, now)
  // A phone draws the menus as narrow text boxes, framed by the camera (NARROW_MODES).
  if (compact && NARROW_MODES.has(g.mode)) return drawNarrowMenu(term, g)
  g.menuTaps = null
  if (compact) return
  drawSidebar(term, g)
  drawMessages(term, g)
  drawStatus(term, g)
  if (g.mode === 'look') {
    const spot = describeSpot(g, g.lookX, g.lookY)
    term.fill(0, MSG_ROWS[0], COLS, 2)
    term.text(0, MSG_ROWS[0], spot.title, C.gold)
    term.text(0, MSG_ROWS[1], 'Look: arrows move cursor · TAB next · Enter details · ESC close', C.ui)
  }
  const mapBoxes = term.boxes.length
  if (g.mode === 'inv') drawInventory(term, g)
  if (g.mode === 'info') drawInfo(term, g, now)
  if (g.mode === 'spells') drawSpells(term, g)
  if (g.mode === 'store') drawStore(term, g)
  if (g.mode === 'help') drawHelp(term, g)
  // These menus stand over the live map, which keeps showing around them.
  if (term.boxes.length > mapBoxes) {
    g.menuParts = term.boxes.slice(mapBoxes)
    g.menuBox = boundsOf(g.menuParts)
    g.menuOverMap = true
  }
  // Prompts take the message line, at the foot of the screen.
  const [m0] = MSG_ROWS
  if (g.mode === 'dir') {
    term.fill(0, m0, COLS, 2)
    // The nearest target is offered only when a straight shot would reach it.
    term.text(0, m0, g.nearestTarget() ? "Direction? (arrows/hjkl, ' for nearest target, ESC to cancel)" : 'Direction? (arrows/hjkl, ESC to cancel)', 0xffffff, F.UI | F.GLOW)
  }
  if (g.mode === 'stairs') {
    const prompt = stairsPrompt(g)
    term.fill(0, m0, COLS, 2)
    term.text(0, m0, prompt.text, 0xffffff)
    term.text(prompt.yes[0], m0, prompt.text.slice(prompt.yes[0], prompt.yes[1]), C.gold, F.UI | F.GLOW)
  }
}

/** Navigation is part of the terminal, including on a phone. */
function drawMenuNavigation(term: Term, g: Game, compact: boolean): void {
  const mode = g.mode
  const foot = footerTop(g, compact)
  if (['play', 'dir', 'stairs', 'title', 'name'].includes(mode)) return
  g.menuTaps ??= []
  const tap = (row: number, key: string, label: string, x0 = 0, x1 = COLS) => g.menuTaps!.push({ row, key, label, x0, x1 })
  let actions: TerminalAction[] = []
  const pages = g.menuPages
  if (pages && pages.total > 1) actions.push({ key: 'PageUp', label: 'Prev', disabled: pages.previous === null }, { key: 'PageDown', label: 'Next', disabled: pages.next === null })
  if (!compact) {
    if (mode === 'inv') {
      const lay = g.invLayout()
      lay.items.forEach((it, i) => tap(lay.first + i, g.invLetter(it), g.itemName(it), INV_X, COLS))
      lay.actions.forEach((a, i) => tap(lay.first + Math.max(lay.items.length, 1) + i, a.key, a.label, INV_X, COLS))
      if (lay.tabs) g.invTabStrip().forEach(({ label, x }, i) => tap(INV_TOP, String(i + 1), label, x - 1, x + label.length + 1))
    }
    if (mode === 'info') for (const a of g.infoTaps) tap(a.row, a.key, a.key, a.x0, a.x1)
    if (mode === 'store') {
      const menu = buildingMenu(g)
      menu.lines.forEach((line, i) => { if (line.key) tap(MENU_LINES_TOP + i, line.key, line.text, MENU_BOX.x, COLS) })
      if (menu.tabs) tap(MENU_TABS_ROW, 'Tab', 'Buy / Sell', MENU_BOX.x, COLS)
    }
    if (mode === 'spells') g.knownSpells().forEach((spell, i) => tap(SPELLS_TOP + SPELLS.indexOf(spell), String.fromCharCode(97 + i), spell.name, INV_X - 6, COLS))
    if (mode === 'spells' && g.againSpell()) tap(SPELLS_TOP + SPELLS.length + 1, 'Enter', `Again: ${g.againSpell()!.name}`, INV_X - 6, COLS)
    if (mode === 'guide') for (const span of guideTabSpans()) tap(GUIDE_TABS_ROW, String(span.tab + 1), GUIDE_TABS[span.tab].label, span.x0, span.x1)
  }
  if (!compact && mode === 'info' && g.infoItem) {
    const row = aboutLayout(g, g.infoItem).actionsRow + 1
    tap(row, 'Escape', 'Back', INV_X, COLS)
    if (g.canTeach && !g.meta.lessons?.includes('recall') && g.infoItem.id === 'recall' && g.known.has('recall')) tap(row - 2, 'learn:recall', 'Recall help', INV_X, COLS)
    return
  }
  if (mode === 'settings') {
    for (const hit of g.settingsTaps ?? []) if (hit.row < foot) tap(hit.row, hit.key, g.settingsLines().find(l => l.key === hit.key)?.label ?? hit.key, compact ? 20 : 3, compact ? 60 : 77)
    tap(g.settingsTitleRow, 'settings:title', 'Settings', compact ? 20 : 3, compact ? 60 : 77)
    actions = [{ key: 'ArrowLeft', label: 'Prev' }, { key: 'ArrowRight', label: 'Next' }, { key: 'Escape', label: 'Done' }]
  } else if (mode === 'intro') {
    const last = g.introStep >= g.introPages() - 1
    actions = [{ key: g.introStep ? 'ArrowLeft' : 'Escape', label: 'Back' }, ...(!last ? [{ key: 'Tab', label: 'Skip' }] : []), { key: 'Enter', label: last ? 'Begin' : 'Next' }]
  } else if (mode === 'dead' || mode === 'won') {
    actions = [...actions, ...(mode === 'won' && !WOLF ? [{ key: 'G', label: 'Go on' }] : []), ...(g.heirWaiting ? [{ key: 'Enter', label: 'Continue' }] : []), ...(WOLF && (!pages || pages.total === 1) ? [{ key: 'K', label: 'Journal' }] : []), { key: 'Escape', label: 'Title' }]
  } else if (mode === 'history') {
    const page = historyPage(g.msgs, g.historyTopic, g.historyScroll, compact, compact ? g.menuRows - 10 : HISTORY_PAGE_ROWS)
    actions = [...(g.historyTopic ? actions : [...(page.earlier ? [{ key: 'PageUp', label: 'Earlier' }] : []), ...(page.later ? [{ key: 'PageDown', label: 'Later' }] : [])]), { key: 'Escape', label: g.historyTopic ? 'Back' : 'Close' }]
  } else if (mode === 'lesson') {
    actions.push({ key: 'Escape', label: g.lessonManual && g.lessonTopic ? 'Guide' : 'Close' })
  } else if (mode === 'help') {
    actions = [...actions, { key: 'Tab', label: 'Sections' }, { key: 'Escape', label: 'Close' }]
  } else if (mode === 'guide' && !compact) {
    actions = [{ key: 'PageUp', label: 'Prev', disabled: g.guideScroll === 0 }, { key: 'PageDown', label: 'Next', disabled: g.guideScroll + 15 >= guideRows(g.guideTab).length }, { key: 'Escape', label: 'Close' }]
  } else if (mode === 'look') {
    const cx = Math.max(MAP_X + 20, Math.min(60, g.cellX(g.lookX)))
    const bounds = compact ? { x: cx - 19, width: 38 } : { x: 4, width: 72 }
    const spot = describeSpot(g, g.lookX, g.lookY)
    term.fill(bounds.x, 0, bounds.width, 2)
    term.text(bounds.x, 0, `Look: ${spot.title}`.slice(0, bounds.width), C.gold)
    terminalRow(term, g, compact, 25, [{ key: 'look:previous', label: 'Prev' }, { key: 'look:next', label: 'Next' }, { key: 'look:details', label: 'Details' }, { key: 'Escape', label: 'Close' }], 4, bounds)
    return
  } else if (mode === 'note' && WOLF) actions.push({ key: 'Enter', label: 'Begin' })
  else actions.push({ key: 'Escape', label: mode === 'saves' && g.retireAsk ? 'No' : mode === 'lookinfo' || mode === 'info' || mode === 'note' || mode === 'saves' && g.slotOpen ? 'Back' : mode === 'encounter' ? 'Leave' : 'Close' })
  if (mode === 'store' && !WOLF && actions.length < 4) actions.unshift({ key: '/', label: 'Guide' })
  if (mode === 'spells' && g.canTeach && g.tutorial.newSpells.length && actions.length < 4) actions.unshift({ key: 'learn:spells', label: 'Spell help' })
  if (mode === 'info' && g.canTeach && !g.meta.lessons?.includes('recall') && g.infoItem?.id === 'recall' && g.known.has('recall') && actions.length < 4) actions.unshift({ key: 'learn:recall', label: 'Recall help' })
  const item = mode === 'info' ? g.infoItem : mode === 'inv' && g.packChoice ? g.invAt(g.packChoice) : null
  if (compact && item) {
    const verbs = g.p.inv.includes(item) ? packVerbs(item) : []
    const choices = [...verbs.map(v => ({ key: `verb:${v.verb}`, label: v.label })), ...(mode === 'inv' ? [{ key: 'about', label: 'About' }] : [])]
    if (choices.length) terminalRow(term, g, compact, foot - 4, choices, 3)
  }
  // Clear only the old footer, retaining the content, its frame and its existing transition: the
  // buttons' own width, so a container's side borders stay whole.
  const bounds = !compact && mode === 'inv' ? { x: 1, width: 23 } : !compact && mode === 'store' ? { x: MENU_BOX.x + 2, width: COLS - MENU_BOX.x - 4 } : footerBounds ?? undefined
  term.fill(bounds?.x ?? (compact ? 21 : 4), foot, bounds?.width ?? (compact ? 38 : 72), 3)
  g.menuTaps = g.menuTaps.filter(hit => hit.row < foot)
  terminalRow(term, g, compact, foot, actions.slice(0, 4), 3, bounds)
  if (g.menuSay.length === 0) g.menuSay = [{ text: g.menuTitle || mode }]
}

// ── Map ───────────────────────────────────────────────────────────────────────────────
function drawMap(term: Term, g: Game, now: number): void {
  const lv = g.lv
  const theme = themeFor(lv.depth)
  const town = lv.depth === 0
  // Only the window onto the level that fits the map area (levels can be bigger than it).
  const x0 = g.viewX
  const y0 = g.viewY
  const inView = (x: number, y: number) => x >= x0 && y >= y0 && x < x0 + MAP_W && y < y0 + MAP_H
  for (let y = y0; y < Math.min(lv.h, y0 + MAP_H); y++) {
    for (let x = x0; x < Math.min(lv.w, x0 + MAP_W); x++) {
      const i = idx(lv, x, y)
      if (!lv.seen[i]) continue
      const vis = g.visible[i] === 1
      const t = lv.tiles[i] as T
      let ch = '.'
      let col = town ? 0x5a6e58 : 0x6d7b70
      let layer = 0
      let flags: number = F.MAP
      if (t === T.WALL || t === T.PERM || t === T.SECRET) {
        ch = '#'
        col = town && t === T.PERM ? (y === 0 || y === lv.h - 1 || x === 0 || x === lv.w - 1 ? 0x8a9488 : 0xb89c7a) : theme.wall
        layer = 1
      } else if (t === T.DOOR) {
        ch = '+'
        col = 0xc8904a
        layer = 0.8
      } else if (t === T.OPEN) {
        ch = "'"
        col = 0xc8904a
        layer = 0.4
      } else if (t === T.DOWN || t === T.UP) {
        ch = t === T.DOWN ? '>' : '<'
        col = 0xffffff
        layer = 0.6
        flags |= F.GLOW
      } else if (t === T.SHRINE) {
        const used = lv.shrines?.find(s => s.x === x && s.y === y)?.used
        ch = '_'
        col = used ? 0x6b5a3a : 0xffd27a
        layer = 0.6
        if (!used) flags |= F.GLOW
      } else if (t === T.LAVA) {
        ch = '~'
        col = WOLF ? 0x4c7585 : Math.sin(now / 300 + x * 1.7 + y) > 0 ? 0xff7a30 : 0xffb040
        layer = 0.3
        flags |= F.GLOW
      } else if (t === T.SHOP + GANZIR.n) {
        // The Ganzir: a gate going down, dark violet with the Kigal's light.
        ch = '▼'
        col = 0xb08cff
        layer = 1
        flags |= F.GLOW
      } else if (t === T.SHOP + STELE.n) {
        // The house's stele: a standing stone, gold where the names are cut.
        ch = '◆'
        col = 0xffd27a
        layer = 1
        flags |= F.GLOW
      } else if (t === T.SHOP + OBELISK.n) {
        // The home's obelisk: black stone that glows faintly with the way back down.
        ch = '▲'
        col = 0x9fd8ff
        layer = 1
        flags |= F.GLOW
      } else if (t >= T.SHOP) {
        ch = String(t - T.SHOP)
        col = C.gold
        layer = 1.2
        flags |= F.GLOW
      }
      if (WOLF && town && t === T.FLOOR && lv.layout === 'alder-1') {
        const paving = wolfStreetCell(x, y)
        ch = paving.glyph
        col = paving.color
      }
      term.put(g.cellX(x), g.cellY(y), ch, vis ? col : scale(col, 0.45), layer, flags)
    }
  }
  for (const lab of lv.labels ?? []) {
    // The temple's sign breathes a little warmer once you are level 14.
    const warm = lab.text === 'TEMPLE' && g.p.lvl >= TOWN_TOUCH.temple && !g.calm ? 0.3 * (0.5 + 0.5 * Math.sin(now / 1400)) : 0
    for (let j = 0; j < lab.text.length; j++) {
      const i = idx(lv, lab.x + j, lab.y)
      if (!lv.seen[i] || !inView(lab.x + j, lab.y)) continue
      const base = warm ? mix(0xf0dca8, 0xffc860, warm) : 0xf0dca8
      const col = g.visible[i] ? base : scale(base, 0.5)
      term.put(g.cellX(lab.x + j), g.cellY(lab.y), lab.text[j], col, 1.1, F.MAP)
    }
  }
  if (town && !WOLF) drawTownTouches(term, g, now, inView)
  for (const it of lv.items) {
    const i = idx(lv, it.x, it.y)
    if (!lv.seen[i] || !inView(it.x, it.y)) continue
    const vis = g.visible[i] === 1
    const glyph = it.kind === 'gold' ? '$' : ITEM_BY_ID.get(it.id)!.glyph
    const col = g.itemColor(it)
    // An upgrade for you wears the rare sheen whatever its own tier, so it stands out on the floor.
    const flags = rarityFlags(g.rarity(it)) | (it.kind !== 'gold' && g.wouldUpgrade(it) ? F.GLOW | F.SHIMMER : 0)
    term.put(g.cellX(it.x), g.cellY(it.y), glyph, vis ? col : scale(col, 0.35), 1.5, F.MAP | (vis ? F.GLOW | flags : 0))
  }
  for (const spot of lv.interactions ?? []) {
    const def = encounterDef(spot.id)
    if (!def || !lv.seen[idx(lv, spot.x, spot.y)] || !inView(spot.x, spot.y)) continue
    const visible = g.canSee(spot.x, spot.y)
    term.put(g.cellX(spot.x), g.cellY(spot.y), def.glyph, visible ? def.color : scale(def.color, 0.45), 2, F.MAP | (visible ? F.GLOW : 0))
  }
  for (const m of lv.monsters) {
    if (m.hp <= 0 || !g.monsterVisible(m) || !inView(m.x, m.y)) continue
    let flags: number = F.MAP | F.GLOW
    if (m.def.flags?.includes('blink')) flags |= F.BLINK
    if (m.def.fx === 'static') flags |= F.STATIC
    const asleep = !m.awake && g.depth > 0
    term.put(g.cellX(m.x), g.cellY(m.y), g.monsterGlyph(m), asleep ? scale(m.def.color, 0.75) : m.def.color, 2.5, flags)
  }
  const p = g.p
  const low = p.hp < p.mhp * 0.3
  term.put(g.cellX(p.x), g.cellY(p.y), '@', low ? mix(0xffffff, 0xff4040, 0.5 + 0.5 * Math.sin(now / 160)) : 0xffffff, 3, F.MAP | F.GLOW)
}

// ── Town touches ──────────────────────────────────────────────────────────────────────
/**
 * Small signs of life on the town's buildings, faint and few, that grow as you do: wisps rise off
 * the magic shop's roof (one more every six levels), the alchemist's lets off a bubble from level
 * 8, the temple's sign breathes warmer from 14 and the bank's sign glints from 20. They only
 * replace bare ground, never a door, an item or anyone standing there, and calm mode stills them.
 */
export const TOWN_TOUCH = { alchemy: 8, temple: 14, bank: 20 }

interface Rect { x1: number; y1: number; x2: number; y2: number }
const townRects = new WeakMap<object, Map<string, Rect>>()

/** Each building's outline, found from its sign (the sign sits inside the building's wall block). */
function buildingRects(lv: Level): Map<string, Rect> {
  let m = townRects.get(lv)
  if (m) return m
  m = new Map()
  const solid = (x: number, y: number) => x > 0 && y > 0 && x < lv.w - 1 && y < lv.h - 1 && lv.tiles[idx(lv, x, y)] !== T.FLOOR && lv.tiles[idx(lv, x, y)] !== T.DOWN
  for (const lab of lv.labels ?? []) {
    let { x: x1, y: y1 } = lab
    let x2 = lab.x + lab.text.length - 1
    let y2 = lab.y
    while (solid(x1 - 1, lab.y)) x1--
    while (solid(x2 + 1, lab.y)) x2++
    while (solid(lab.x, y1 - 1)) y1--
    while (solid(lab.x, y2 + 1)) y2++
    m.set(lab.text, { x1, y1, x2, y2 })
  }
  townRects.set(lv, m)
  return m
}

/** A repeatable 0..1 from two integers. */
const hash2 = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

function drawTownTouches(term: Term, g: Game, now: number, inView: (x: number, y: number) => boolean): void {
  if (g.calm) return
  const lv = g.lv
  const rects = buildingRects(lv)
  const sec = now / 1000
  // The wisps and the bubble rise as particles over the roofs (townSparks, played by the host),
  // so the floor letters are never replaced.
  const lvl = g.p.lvl
  const bank = rects.get('BANK')
  const sign = (lv.labels ?? []).find(l => l.text === 'BANK')
  if (bank && sign && lvl >= TOWN_TOUCH.bank) {
    // A glint at the end of the sign, now and then.
    const t = (sec % 6.5) / 0.5
    if (t < 1) {
      const x = sign.x + sign.text.length
      const i = idx(lv, x, sign.y)
      if (inView(x, sign.y) && g.visible[i]) term.put(g.cellX(x), g.cellY(sign.y), '✧', 0xffe08a, 1.1, F.MAP | F.GLOW, Math.sin(t * Math.PI))
    }
  }
}

/**
 * Where the town's particles start, in terminal cells: the magic shop's roof (one wisp, and one
 * more every six levels, up to four) and, from level 8, the alchemist's. Empty in calm, off town,
 * or when the roof is out of view.
 */
export function townSparks(g: Game): { x: number; y: number; w: number; glyph: string; color: number; rate: number }[] {
  if (g.calm || !g.lv || g.depth !== 0) return []
  const rects = buildingRects(g.lv)
  const out: { x: number; y: number; w: number; glyph: string; color: number; rate: number }[] = []
  const roof = (r: Rect | undefined, glyph: string, color: number, rate: number) => {
    if (!r) return
    const y = g.cellY(r.y1) - 1
    const x = g.cellX(r.x1)
    if (y < 2 || x < 14 || x >= COLS) return
    out.push({ x, y, w: r.x2 - r.x1 + 1, glyph, color, rate })
  }
  roof(rects.get('MAGIC'), '∿', 0xb08cff, 0.35 * Math.min(4, 1 + Math.floor(g.p.lvl / 6)))
  if (g.p.lvl >= TOWN_TOUCH.alchemy) roof(rects.get('ALCHEMY'), '·', 0x7fe0a0, 0.4)
  return out
}

// ── Sidebar ───────────────────────────────────────────────────────────────────────────
function stat(term: Term, y: number, label: string, value: string | number, color: number = C.ui): void {
  term.text(0, y, label, C.dim)
  const v = String(value)
  term.text(13 - v.length, y, v, color)
}

/** The sidebar's width: every bar spans it. */
const BAR_W = 13

/**
 * A bar across the sidebar, `frac` full. Each measure has its own texture so they read apart at a
 * glance: health is solid block (in half cells), spell points are pips, food is a shaded fill and
 * progress to the next level is a thin double rule.
 */
function bar(term: Term, y: number, frac: number, style: 'block' | 'pips' | 'shade' | 'rule', color: number, pips = BAR_W): void {
  const f = Math.max(0, Math.min(1, frac))
  if (style === 'block') {
    const halves = Math.round(f * BAR_W * 2)
    for (let i = 0; i < BAR_W; i++) {
      const lit = halves - i * 2
      term.put(i, y, lit >= 2 ? '█' : lit === 1 ? '▌' : '·', lit > 0 ? scale(color, 0.8) : 0x2a3a30, 0, F.UI)
    }
    return
  }
  if (style === 'pips') {
    // One pip per point when they fit; otherwise each pip stands for a share.
    const n = Math.min(BAR_W, pips)
    const lit = Math.round(f * n)
    for (let i = 0; i < n; i++) term.put(i, y, i < lit ? '◆' : '◇', i < lit ? color : scale(color, 0.3), 0, F.UI)
    return
  }
  const lit = Math.round(f * BAR_W)
  const [on, off] = style === 'shade' ? ['▓', '░'] : ['═', '─']
  for (let i = 0; i < BAR_W; i++) term.put(i, y, i < lit ? on : off, i < lit ? color : style === 'shade' ? 0x1e2a22 : 0x2a3a30, 0, F.UI)
}

/** How fed the player is, in a word, and its color; the thresholds match the hunger messages. */
export function hungerState(food: number): [string, number] {
  // Selfawarewolf: the clock is your medication.
  if (WOLF) {
    const m = WOLF_TEXT.meds
    if (food <= 0) return [m.out, C.bad]
    if (food <= 300) return [m.missed, C.bad]
    if (food <= HUNGRY) return [m.due, C.warn]
    if (food >= FOOD_MAX - 200) return [m.full, C.good]
    return [m.taken, C.ui]
  }
  if (food <= 0) return ['Starving', C.bad]
  if (food <= 300) return ['Weak', C.bad]
  if (food <= HUNGRY) return ['Hungry', C.warn]
  if (food >= FOOD_MAX - 200) return ['Full', C.good]
  return ['Fed', C.ui]
}

/**
 * Selfawarewolf's mood on two rows of the side panel: its name in its color, and a track from low
 * to high with a marker where you are (it moves between the points, not only on them).
 */
function drawMood(term: Term, g: Game, y: number): void {
  if (!WOLF) return
  const lv = g.moodLv()
  const col = MOOD_COLORS[lv - 1]
  term.text(0, y, 'MOOD', C.dim)
  const name = WOLF_TEXT.moods[lv - 1]
  term.text(13 - name.length, y, name, col, F.UI | F.GLOW)
  const at = Math.round(((g.p.mood?.mood ?? 3) - 1) * 3)
  for (let x = 0; x < 13; x++) term.put(x, y + 1, x % 3 === 0 ? '·' : '─', scale(MOOD_COLORS[Math.min(4, Math.floor(x / 3))], 0.45), 0, F.UI)
  term.put(Math.max(0, Math.min(12, at)), y + 1, '●', col, 0, F.UI | F.GLOW)
}

function drawSidebar(term: Term, g: Game): void {
  const p = g.p
  // The name, then the rank Moria gives you at your level ("the Swordsman"), then race and class:
  // the rank reads as a title, not a second class.
  term.text(0, 2, p.name ? p.name.slice(0, 13) : '(nobody)', p.name ? 0xffffff : C.eldritch)
  term.text(0, 3, `the ${g.classTitle()}`.slice(0, 13), 0xb8a27a)
  if (WOLF) drawMood(term, g, 4)
  else term.text(0, 4, `Human ${g.classDef.name}`.slice(0, 13), C.ui)
  // The level and its progress to the next (no experience count: the rule says how far along).
  stat(term, 6, 'LEV', p.lvl)
  const from = XP_TABLE[p.lvl] ?? 0
  const need = XP_TABLE[p.lvl + 1]
  bar(term, 7, need ? (p.xp - from) / (need - from) : 1, 'rule', scale(C.gold, 0.75))
  const ratio = Math.max(0, p.hp / p.mhp)
  const hpCol = ratio < 0.3 ? C.bad : ratio < 0.6 ? C.warn : C.good
  stat(term, 9, 'HP', `${p.hp}/${p.mhp}`, hpCol)
  bar(term, 10, ratio, 'block', hpCol)
  let y = 11
  if (p.cls === 'asipu') {
    const sp = p.sp ?? 0
    const msp = p.msp ?? 0
    stat(term, y, 'SP', `${sp}/${msp}`, sp < msp * 0.3 ? C.warn : 0x9fc8ff)
    bar(term, y + 1, msp ? sp / msp : 0, 'pips', 0x9fc8ff, msp)
    y += 2
  }
  const [fed, fedCol] = hungerState(p.food)
  stat(term, y, WOLF ? 'MEDS' : 'FOOD', fed, fedCol)
  if (WOLF) bar(term, y + 1, p.food / FOOD_MAX, 'shade', scale(fedCol === C.ui ? 0xc8a070 : fedCol, 0.8))
  else {
    // Food in meals: a diamond for each meal you can hold (full, partly eaten, gone), then how many.
    const meals = Math.max(0, p.food) / MEAL
    const col = scale(fedCol === C.ui ? 0xc8a070 : fedCol, 0.85)
    for (let i = 0; i < FOOD_MAX / MEAL; i++) {
      const left = meals - i
      term.put(i, y + 1, left >= 0.75 ? '◆' : left >= 0.25 ? '◈' : '◇', left >= 0.25 ? col : 0x2a3a30, 0, F.UI)
    }
    const n = (Math.floor(meals * 10) / 10).toFixed(1)
    const say = `${n} meal${n === '1.0' ? '' : 's'}`
    term.text(13 - say.length, y + 1, say, col)
  }
  // The loadout: what you wield, wear, carry for light and fire, each with what it gives you. A
  // click on any of these lines opens the pack on its Gear tab.
  const side = g.sidePanel()
  y = side.gearAt
  const w = p.weapon
  const bonus = (w?.dmg ?? 0) + g.strengthBonus()
  // The weapon's damage in the longest form that leaves its name whole: blows and dice, then the
  // dice alone (the blows are the hero's, and the character sheet has them), then "d4" for "1d4".
  const dice = g.weaponDice()
  const plus = bonus ? '+' + bonus : ''
  const blows = g.blows() > 1 ? g.blows() + 'x' : ''
  gearRow(term, g, y, w, '|', [`${blows}${dice}${plus}`, `${dice}${plus}`, `${dice.replace(/^1d/, 'd')}${plus}`])
  gearRow(term, g, y + 1, p.armor, '[', `AC ${g.playerAC()}`)
  gearRow(term, g, y + 2, p.light, '~', '')
  const r = p.ranged
  const ammo = r && r.kind !== 'wand' ? g.ammoFor(r) : null
  gearRow(term, g, y + 3, r, '}', !r ? '' : r.kind === 'wand' ? `${r.charges}` : `x${ITEM_BY_ID.get(r.id)!.mult} ${ammo?.qty ?? 0}`, r && (r.kind === 'wand' ? r.charges > 0 : !!ammo) ? C.text : C.dim)
  stat(term, y + 4, WOLF ? 'CASH' : 'GOLD', p.gold, C.gold)
  y = side.seenAt
  const seen = side.seen
  if (seen.length) {
    term.text(0, y, 'IN VIEW', C.dim)
    seen.forEach((m, i) => {
      term.put(0, y + 1 + i, g.monsterGlyph(m), m.def.color, 0, F.UI | F.GLOW)
      // The name is its health bar: the letters still lit are the share of health left, and the
      // dots after a short name carry the bar to full width.
      const hp = Math.max(0, m.hp / m.mhp)
      const col = hp < 0.35 ? C.bad : hp < 0.7 ? C.warn : C.text
      // Enki's images pass for Enki here too; only a blow tells them apart.
      const shown = m.def.flags?.includes('illusion') ? (WOLF ? SEEN_NAME.enki ?? MONSTER_BY_ID.get('enki')?.name ?? '' : 'Enki') : SEEN_NAME[m.def.id] ?? m.def.name
      const name = g.fmt(shown).replace(/,.*$/, '').slice(0, 11).padEnd(11, '·')
      const lit = Math.max(1, Math.round(hp * 11))
      for (let k = 0; k < 11; k++) term.put(2 + k, y + 1 + i, name[k], k < lit ? col : scale(col, 0.3), 0, F.UI)
    })
  }
  // The quick list: consumables in the rows left over, each one a click away from use.
  if (side.pack.length) {
    term.text(0, side.packAt, 'PACK', C.dim)
    side.pack.forEach((it, i) => {
      const row = side.packAt + 1 + i
      const d = ITEM_BY_ID.get(it.id)!
      term.put(0, row, d.glyph, g.itemColor(it), 0, F.UI)
      const n = it.kind === 'wand' ? it.charges : it.qty
      const count = n > 1 || it.kind === 'wand' ? String(n) : ''
      term.text(2, row, quickName(g, it).slice(0, count ? 10 - count.length : 10), C.text)
      if (count) term.text(13 - count.length, row, count, it.kind === 'wand' && !n ? C.dim : 0x9a9a88)
    })
    if (side.more) term.text(2, side.packAt + 1 + side.pack.length, `+${side.more} more`, C.dim)
  }
}

/**
 * One loadout line: the item's letter in its color, the last word of its name ("Patru dagger" is
 * Dagger), and what it gives right-aligned. An empty slot shows its letter dim, and "none".
 */
function gearRow(term: Term, g: Game, y: number, it: Item | null, empty: string, value: string | string[], valueColor: number = C.text): void {
  const d = it ? ITEM_BY_ID.get(it.id)! : null
  term.put(0, y, d ? d.glyph : empty, it ? g.itemColor(it) : C.dim, 0, F.UI)
  const noun = d ? g.fmt(d.name).split(/[\s-]+/).pop()! : 'none'
  const name = noun[0].toUpperCase() + noun.slice(1)
  // Eleven columns after the glyph: the first form of the value that leaves the name whole, else
  // the last form and the name cut to fit.
  const forms = typeof value === 'string' ? [value] : value
  const v = (forms.find(f => name.length + 1 + f.length <= 11) ?? forms[forms.length - 1]).slice(0, 7)
  term.text(2, y, name.slice(0, Math.max(3, 10 - v.length)), it ? C.text : C.dim)
  if (v) term.text(13 - v.length, y, v, valueColor)
}

/** Short names for the side panel's quick list (nine letters at most). */
const QUICK_NAME: Record<string, string> = {
  ration: 'Ration', slimemold: 'Slimemold', clw: 'Cure Lt', csw: 'Cure Ser', ccw: 'Cure Crit', heroism: 'Heroism',
  speed: 'Speed', enlight: 'Enlighten', ppoison: 'Poison', psleep: 'Sleep', psalt: 'Salt Wtr', phase: 'Phase',
  light: 'Light', mapping: 'Mapping', teleport: 'Teleport', recall: 'Recall', enchw: 'Ench Wpn', encha: 'Ench Arm',
  bless: 'Blessing', aggravate: 'Aggravate', wmissile: 'Missile', wstink: 'Stinking', wlightning: 'Lightning', wfrost: 'Frost',
}

/** Short names for the side panel's IN VIEW list (eleven letters), where the full name won't fit. */
export const SEEN_NAME: Record<string, string> = {
  idiot: 'vil. idiot', wretch: 'wretch', merchant: 'merchant', grateful: 'townsperson', dog: 'scruffy dog',
  tapputi: 'Tappūtī', smith: 'smith', tamkaru: 'tamkāru',
  utukku: 'lsr. utukku', worms: 'worm mass', eye: 'float. eye', jelly: 'yel. jelly', zombie: 'zombie',
  cultist: 'cultist', shrieker: 'shrieker', plaguehound: 'plaguehound', basaltgiant: 'bas. giant',
  kurpriest: 'Kur priest', zaqiqu: 'zaqiqu', gallu4: 'gallû ward.', asakku: 'asakku', mushhushshu: 'mušḫuššu',
}

/** An item's short name for the quick list; an unknown potion or scroll goes by its look. */
export function quickName(g: Game, it: Item): string {
  const d = ITEM_BY_ID.get(it.id)!
  if (d.kind === 'potion' && !g.known.has(d.id)) return g.flavors.potion.get(d.id)?.name ?? 'Potion'
  if (d.kind === 'scroll' && !g.known.has(d.id)) return `"${g.flavors.scroll.get(d.id) ?? '?'}"`
  return WOLF ? g.fmt(d.name) : QUICK_NAME[d.id] ?? d.name
}

// ── Messages (the foot, MSG_ROWS) ─────────────────────────────────────────────────────
function drawMessages(term: Term, g: Game): void {
  // A shop's box runs down to the first message row (its foot carries the key hints), so while one
  // is open the newest message takes the row under it, whole, instead of half hidden by the box.
  const foot: readonly number[] = g.mode === 'store' ? [MSG_ROWS[1]] : MSG_ROWS
  const fresh = g.msgs.slice(g.msgMark)
  const old = !fresh.length
  const list = old ? g.msgs.slice(-1) : fresh
  // Word-wrap the messages into 80-column rows (a long one runs onto the next row), keeping the
  // most recent two rows; ".." marks that earlier text was pushed off.
  const rows: { m: Message; text: string }[][] = [[]]
  let used = 0
  // Wrap two columns short of the edge: the screen's curve hides the last column at the corners.
  const width = COLS - 2
  const place = (m: Message, word: string) => {
    const need = (used ? 1 : 0) + word.length
    if (used + need > width && rows[rows.length - 1].length) {
      rows.push([])
      used = 0
    }
    const row = rows[rows.length - 1]
    const last = row[row.length - 1]
    // Consecutive words of one message share a run of text.
    if (last && last.m === m) last.text += ' ' + word
    else row.push({ m, text: word })
    used += (used ? 1 : 0) + word.length
  }
  for (const m of list) for (const word of m.text.split(' ')) place(m, word.slice(0, width))
  const shown = rows.slice(-foot.length)
  const overflow = rows.length > foot.length
  // The ".. " in front of a pushed-on row takes three columns: drop whole words from its front
  // (they belong to the text already pushed off) until the rest fits, rather than cut a word.
  if (overflow) {
    const row = shown[0]
    const len = () => row.reduce((n, r, i) => n + (i ? 1 : 0) + r.text.length, 0)
    while (row.length > 1 || (row.length && row[0].text.includes(' '))) {
      if (len() <= width - 3) break
      const cut = row[0].text.indexOf(' ')
      if (cut < 0) row.shift()
      else row[0].text = row[0].text.slice(cut + 1)
    }
  }
  // At the foot of the screen, under the action: what just happened is bright and glows a little;
  // the last line, once you move on, stays half lit.
  shown.forEach((row, r) => {
    const y = foot[r]
    let x = 0
    if (r === 0 && overflow) x = term.text(0, y, '.. ', C.dim)
    for (const { m, text } of row) {
      const col = old ? scale(m.color, 0.5) : m.color
      x = term.text(x, y, text.slice(0, width - x), col, old ? F.UI : F.UI | F.GLOW) + 1
    }
  })
}

// ── Status line and key hints (rows 0-1) ──────────────────────────────────────────────
/** Status effects as [label, color], shared by the status line and the phone's top strip. */
export function statusParts(g: Game): [string, number][] {
  const p = g.p
  const parts: [string, number][] = []
  if (p.food <= HUNGRY) parts.push(hungerState(p.food))
  // Timed effects carry a short bar of what is left: one pip for every five turns, up to six.
  const left = (n: number) => ' ' + '▪'.repeat(Math.min(6, Math.ceil(n / 5)))
  if (p.fx.poison) parts.push(['Poisoned' + left(p.fx.poison), C.warn])
  if (p.fx.confused) parts.push(['Confused' + left(p.fx.confused), C.warn])
  if (p.fx.para) parts.push(['Paralyzed', C.bad])
  if (p.fx.hero) parts.push(['Hero' + left(p.fx.hero), C.good])
  if (g.fury) parts.push(['Fury' + left(p.furyUntil! - p.turns), C.good])
  if (g.sunlightTurns()) parts.push([`Sunlight ${g.sunlightTurns()}`, C.good])
  if (p.fx.haste) parts.push(['Fast' + left(p.fx.haste), C.good])
  if (p.fx.bless) parts.push(['Blessed' + left(p.fx.bless), C.good])
  if (p.fx.recall) parts.push([`Recall ${p.fx.recall}`, C.sys])
  if (g.auto) parts.push([g.auto.kind === 'rest' ? 'Resting' : g.auto.kind === 'run' ? 'Running' : 'Traveling', C.dim])
  return parts
}

function drawStatus(term: Term, g: Game): void {
  const parts = statusParts(g)
  const theme = themeFor(g.depth)
  // In town the name says it all; below, the depth is worth showing too.
  const right = g.depth ? `${theme.title} · ${g.placeLabel()}` : theme.title
  // Effects fill from the left and stop short of the place name; a pile of them drops its pips
  // first, then shows how many more there are.
  const room = COLS - right.length - 2
  const width = (list: [string, number][]) => list.reduce((n, [s]) => n + s.length + 2, 0)
  let shown = parts
  if (width(shown) > room) shown = parts.map(([s, c]) => [s.replace(/ ▪+$/, ''), c] as [string, number])
  let x = 0
  shown.forEach(([s, c], i) => {
    const more = shown.length - i - 1
    if (x < 0 || x + s.length + (more ? 4 : 0) > room) {
      if (x >= 0) term.text(x, STATUS_ROW, `+${shown.length - i}`, C.dim)
      x = -1
      return
    }
    x = term.text(x, STATUS_ROW, s, c) + 2
  })
  // The place and depth, two columns in from the edge (the screen's curve takes the corner).
  term.text(COLS - 2 - right.length, STATUS_ROW, right, g.depth >= 7 ? C.eldritch : C.ui)
  // Quiet, but bright enough to survive 100 ft's sixteen colors.
  term.text(0, HINT_ROW, PLAY_HINT, C.dim)
  term.text(MESSAGE_HINT.x, HINT_ROW, MESSAGE_HINT.text, C.ui)
}

// ── Overlays ──────────────────────────────────────────────────────────────────────────
export const INV_TITLES: Record<InvPurpose, string> = WOLF
  ? {
      view: 'Inventory', quaff: 'Take which one?', read: 'Read which note?', wield: 'Wear or wield which item?',
      eat: 'Take which meds?', aim: 'Aim which one?', ready: 'Ready ranged', drop: 'Drop which item?', use: 'Use which item?', fire: 'Fire or use what?',
    }
  : {
      view: 'Inventory', quaff: 'Quaff or eat what?', read: 'Read which scroll?', wield: 'Wear or wield which item?',
      eat: 'Eat what?', aim: 'Aim which wand?', ready: 'Ready ranged', drop: 'Drop which item?', use: 'Use which item?', fire: 'Fire or zap what?',
    }

/** Map/menu glyph flags for an item's rarity tier. */
export function rarityFlags(tier: number): number {
  return (tier >= 1 ? F.GLOW : 0) | (tier >= 2 ? F.SHIMMER : 0) | (tier >= 4 ? F.LEGEND : 0)
}

function drawInventory(term: Term, g: Game): void {
  const p = g.p
  const ready = g.invPurpose === 'ready'
  const values = g.invPurpose === 'drop' || g.invPurpose === 'view' && g.invTab === 'junk'
  const lay = g.invLayout()
  const x0 = INV_X
  const w = COLS - x0
  const rows = Math.max(lay.items.length, 1) + lay.actions.length
  const h = (lay.first - INV_TOP) + rows + 7
  term.box(x0, INV_TOP - 1, w, h, C.ui, INV_TITLES[g.invPurpose])
  if (ready) {
    term.text(x0 + 2, INV_TOP, `Ready: ${p.ranged ? g.itemName(p.ranged) : 'nothing'}`.slice(0, w - 4), C.ui)
    term.text(x0 + 2, INV_TOP + 1, g.rangedStatus(), C.text)
    term.text(x0 + 2, INV_TOP + 2, g.rangedPerk() || 'Choose one to ready; no charge is spent.', C.dim)
  }
  if (lay.tabs) {
    for (const { tab, label, x } of g.invTabStrip()) {
      const empty = label.endsWith(' 0')
      if (tab === g.invTab) term.text(x - 1, INV_TOP, `[${label}]`, 0xffffff, F.UI | F.GLOW)
      else term.text(x, INV_TOP, label, empty ? scale(C.dim, 0.5) : C.dim)
    }
    term.text(x0 + 1, INV_TOP + 1, '─'.repeat(w - 2), scale(C.ui, 0.5))
  }
  if (!lay.items.length) term.text(x0 + 2, lay.first, p.inv.length ? '(nothing here)' : '(you are carrying nothing)', C.dim)
  lay.items.forEach((it, i) => {
    const y = lay.first + i
    const tier = g.rarity(it)
    const junk = g.isJunk(it)
    const up = g.isUpgrade(it)
    term.text(x0 + 2, y, `${g.invLetter(it)})`, junk ? C.dim : C.ui)
    const glyph = it.kind === 'gold' ? '$' : ITEM_BY_ID.get(it.id)!.glyph
    term.put(x0 + 5, y, glyph, junk ? scale(g.itemColor(it), 0.45) : g.itemColor(it), 0, F.UI | (junk ? 0 : rarityFlags(tier)))
    const nameCol = junk ? C.dim : tier ? RARITY_COLOR[tier] : C.text
    const tag = values ? WOLF ? `$${g.sellPrice(it)}` : `${g.sellPrice(it)}g` : ready && it.kind === 'launcher' ? g.rangedStatus(it).split(' · ')[0] : up && !ready ? 'upgrade' : ''
    term.text(x0 + 7, y, g.itemName(it).slice(0, w - 10 - tag.length), nameCol)
    if (tag) term.text(COLS - 2 - tag.length, y, tag, values ? C.gold : C.good, F.UI | (values ? 0 : F.GLOW))
  })
  lay.actions.forEach((a, i) => term.text(x0 + 2, lay.first + Math.max(lay.items.length, 1) + i, a.label, C.good))
  if (lay.more) term.text(COLS - 12, lay.first + rows, `+${lay.more} more`, C.dim)
  const y = lay.first + rows + 1
  if (ready) {
    term.text(x0 + 2, y, 'Readying takes one turn; charges stay.', C.dim)
    term.text(x0 + 2, y + 1, 'f fires your choice; a aims a wand once.', C.dim)
    term.text(x0 + 2, lay.footer, ' letter: ready · 0 keep current · ESC cancel ', C.ui)
    return
  }
  const slot = (label: string, s: 'weapon' | 'armor' | 'light' | 'ranged', row: number) => {
    const worn = p[s]
    const better = p.inv.some(it => g.isUpgrade(it) && slotOf(it) === s)
    const tier = worn ? g.rarity(worn) : 0
    term.text(x0 + 2, row, label, C.dim)
    term.text(x0 + 12, row, (worn ? g.itemName(worn) : '(nothing)').slice(0, w - 22), worn && tier ? RARITY_COLOR[tier] : C.dim)
    if (better) term.text(COLS - 9, row, 'upgrade', C.good)
    else if (worn) term.text(COLS - 6, row, 'best', scale(C.gold, 0.8))
  }
  slot('Wielding', 'weapon', y)
  slot('Wearing', 'armor', y + 1)
  slot('Light', 'light', y + 2)
  slot('Ranged', 'ranged', y + 3)
  const foot = g.invInspect ? ' INSPECT: press a letter · ? cancel ' : values ? WOLF ? ' Cheapest first · price per item · ? inspect · ESC ' : ' Cheapest first · gold per item · ? inspect · ESC ' : lay.tabs ? ' letter choose · ? inspect · TAB section · ESC ' : ' letter: choose · ? inspect · ESC '
  term.text(x0 + 2, lay.footer, foot, g.invInspect ? 0xffffff : C.ui, g.invInspect ? F.UI | F.GLOW : 0)
}

function drawStore(term: Term, g: Game): void {
  const menu = buildingMenu(g)
  const { x: x0, y: y0, h } = MENU_BOX
  term.box(x0, y0, COLS - x0, h, C.gold, menu.title)
  term.text(x0 + 2, y0 + 1, menu.sub.slice(0, MENU_SUB_MAX), C.text)
  term.text(x0 + 2, y0 + 2, `${WOLF ? 'Cash' : 'Gold'}: ${g.p.gold}`, C.gold)
  if (menu.tabs) {
    let x = x0 + 2
    menu.tabs.labels.forEach((label, i) => {
      if (i === menu.tabs!.on) x = term.text(x - 1, MENU_TABS_ROW, `[${label}]`, 0xffffff, F.UI | F.GLOW) + 2
      else x = term.text(x, MENU_TABS_ROW, label, C.dim) + 3
    })
    term.text(COLS - 12, MENU_TABS_ROW, 'TAB switch', scale(C.ui, 0.7))
  }
  menu.lines.slice(0, MENU_MAX_LINES).forEach((line, i) => {
    const y = MENU_LINES_TOP + i
    let x = x0 + 2
    if (line.glyph) {
      // "a) " prefix first, then the item glyph, then the name.
      const m = /^(\S+\) )(.*)$/.exec(line.text)
      const prefix = m ? m[1] : ''
      x = term.text(x, y, prefix, line.color ?? C.text)
      term.put(x, y, line.glyph.ch, line.glyph.color, 0, F.UI | rarityFlags(line.glyph.tier))
      term.text(x + 2, y, (m ? m[2] : line.text).slice(0, COLS - x - (line.note ? 20 : 12)), line.color ?? C.text)
    } else term.text(x, y, line.text.slice(0, MENU_LINE_MAX), line.color ?? C.text)
    if (line.note) term.text(COLS - 10 - line.note.length, y, line.note, line.upgrade ? C.good : scale(C.ui, 0.8), line.upgrade ? F.UI | F.GLOW : F.UI)
    if (line.right) term.text(COLS - 2 - line.right.length, y, line.right, line.rightColor ?? C.text)
  })
  if (menu.lines.length > MENU_MAX_LINES) term.text(COLS - 12, MENU_LINES_TOP + MENU_MAX_LINES, `+${menu.lines.length - MENU_MAX_LINES} more`, C.dim)
  term.text(x0 + 2, y0 + h - 1, ` ${menu.hint} `, C.ui)
}

function wrap(text: string, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > width) {
      out.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  if (line) out.push(line)
  return out
}

/** A button's label in lines: it breaks between its " · " parts (so "50 ft" stays whole) unless that takes more lines than breaking between words. */
function buttonLines(label: string, width: number): string[] {
  const words = wrap(label, width)
  const parts = label.split(' · ')
  if (parts.length < 2 || words.length < 2) return words
  const out: string[] = []
  let line = ''
  for (const part of parts) {
    const joined = line ? `${line} · ${part}` : part
    if (joined.length <= width) { line = joined; continue }
    if (line) out.push(line)
    const split = wrap(part, width)
    out.push(...split.slice(0, -1))
    line = split[split.length - 1] ?? ''
  }
  if (line) out.push(line)
  return out.length <= words.length ? out : words
}

/** The āšipu's incantations: known ones by letter with their cost; later ones dim, with the level. */
export const SPELLS_TOP = 4
function drawSpells(term: Term, g: Game): void {
  const x0 = INV_X - 6
  const known = g.knownSpells()
  term.box(x0, SPELLS_TOP - 1, COLS - x0, SPELLS.length + 5, C.ui, `${WOLF ? 'Things to say' : 'Incantations'} · ${g.p.sp ?? 0}/${g.p.msp ?? 0} SP`)
  SPELLS.forEach((s, i) => {
    const ok = known.includes(s)
    const afford = ok && (g.p.sp ?? 0) >= s.cost
    const y = SPELLS_TOP + i
    term.text(x0 + 2, y, ok ? `${String.fromCharCode(97 + i)})` : '  ', C.ui)
    term.text(x0 + 5, y, `${s.name}${g.tutorial.newSpells.includes(s.id) ? ' · new' : ''}`, afford ? 0x9fc8ff : ok ? C.dim : scale(C.dim, 0.6))
    term.text(COLS - 12, y, ok ? `${s.cost} SP` : `level ${s.level}`, afford ? C.text : C.dim)
  })
  // The last incantation, a key away: Enter (or a tap on this row) speaks it again.
  const again = g.againSpell()
  if (again) {
    const afford = (g.p.sp ?? 0) >= again.cost
    term.text(x0 + 2, SPELLS_TOP + SPELLS.length + 1, `Enter) Again: ${again.name}`, afford ? 0x9fc8ff : C.dim)
  }
  term.text(x0 + 2, SPELLS_TOP + SPELLS.length + (again ? 2 : 1), g.canTeach && !g.meta.lessons?.includes('spells') && g.tutorial.newSpells.length ? ' ? New spells · letter: speak · ESC ' : ` letter: speak${again ? ' · Enter: again' : ''} · ESC `, C.ui)
}

/** Each visible About object owns its turning clock and remembered character shades. */
const infoAnimation = new WeakMap<Game, { it: Item; at: number; memory: RasterMemory }>()

/** The game and lab fit an About object below the same words, actions and optional help. */
export function aboutLayout(g: Game, it: Item): {
  lines: string[]
  boxHeight: number
  actionsRow: number
  object: { x: number; y: number; w: number; h: number } | null
} {
  const lines = [...describeItem(g, it), ...(g.canTeach && !g.meta.lessons?.includes('recall') && it.id === 'recall' && g.known.has('recall') ? ['? Recall help: read before using.'] : [])].flatMap(l => wrap(l, COLS - INV_X - 4))
  const top = INV_TOP - 1 + lines.length + 8
  const h = Math.min(12, 28 - top)
  const w = 26
  return {
    lines, boxHeight: lines.length + 7, actionsRow: INV_TOP + lines.length + 3,
    object: h >= 8 ? { x: INV_X + Math.floor((COLS - INV_X - w) / 2), y: top, w, h } : null,
  }
}

function drawInfo(term: Term, g: Game, now: number): void {
  const it = g.infoItem
  if (!it) return
  const x0 = INV_X
  const { lines, boxHeight, actionsRow, object } = aboutLayout(g, it)
  const tier = g.rarity(it)
  term.box(x0, INV_TOP - 1, COLS - x0, boxHeight, C.ui, 'About')
  // Under the box, the item's own object turns once, then holds (still in calm).
  const shape = itemShape(ITEM_BY_ID.get(it.id)!)
  if (shape && object) {
    let animation = infoAnimation.get(g)
    if (!animation || now < animation.at) {
      animation = { it, at: now, memory: rasterMemory() }
      infoAnimation.set(g, animation)
    }
    const def = SHAPES[shape]
    const hold = def.hold ?? HOLD
    const ps = g.calm ? pose('still', 0, hold, def.tilt) : pose('once', (now - animation.at) / 1000, hold, def.tilt, 1.6)
    const { x, y, w, h } = object
    drawFrame(term, x, y, w, h, 'line', 0x6a8a74)
    writeRaster(term, rasterize(shapePoints(shape), ps.angle, ps.tilt, w - 2, h - 2, 0.62, { ramp: 'ascii', samples: 3, memory: animation.memory, roll: ps.roll, fit: ps.fit }), x + 1, y + 1)
  }
  term.put(x0 + 2, INV_TOP + 1, ITEM_BY_ID.get(it.id)!.glyph, g.itemColor(it), 0, F.UI | rarityFlags(tier))
  term.text(x0 + 4, INV_TOP + 1, g.itemName(it).slice(0, COLS - x0 - 6), tier ? RARITY_COLOR[tier] : 0xffffff)
  lines.forEach((l, i) => term.text(x0 + 2, INV_TOP + 3 + i, l.slice(0, COLS - x0 - 4), i === lines.length - 1 ? C.dim : C.text))
  const row = actionsRow
  let x = x0 + 2
  g.infoTaps = packVerbs(it).map(action => {
    const start = x
    x = term.text(x, row, `${action.key}) ${action.label}`, C.ui) + 3
    return { row, key: action.key, x0: start, x1: x - 3 }
  })
  term.text(x0 + 2, row + 1, ' ESC back ', C.ui)
}

/** The play keys, in groups, as the ? screen shows them (two pages) and the field guide lists them. */
const NAQBU_GROUPS: { title: string; keys: [string, string][] }[] = [
  {
    title: 'Moving',
    keys: [
      ['arrows, hjklyubn, numpad', 'move, or attack by moving into a monster'],
      ['SHIFT + direction', 'run'],
      ['click / tap', 'travel to a seen square (tap @ to act here)'],
      [';', 'look: inspect a distant square without moving'],
      ['> / <', 'go down / up a staircase'],
      ['. or s', 'wait a turn, searching the squares around you'],
      ['R', 'rest until healed or disturbed'],
      ['5', 'act here: stairs, pick up, fire, eat or wait'],
    ],
  },
  {
    title: 'Fighting and magic',
    keys: [
      ['f', 'fire (f again: nearest; a bow only in line)'],
      ['W', 'ready a launcher or wand in the ranged slot'],
      ['v', 'choose what to fire: ready weapon or a wand'],
      ['a or z', 'aim a wand from the pack'],
      ['c', 'speak an incantation (āšipu; a to l)'],
      ['p', 'pray to your personal god (gods variant)'],
    ],
  },
  {
    title: 'Items',
    keys: [
      ['g or ,', 'pick up an item'],
      ['i', 'pack: TAB/1-3 sections, ? inspect, D drop junk'],
      ['q  r  E', 'quaff a potion / read a scroll / eat'],
      ['w', 'wear, wield, or ready a launcher or wand'],
      ['x  /  d', 'use any item  /  drop an item'],
      ['/', 'item guide: what every item does'],
    ],
  },
  {
    title: 'In town',
    keys: [
      ['1-6, 7, 8, 9', 'doors: shops, home, bank, sometimes a 9th'],
      ['in a shop', '1-9 buy, TAB sell, J sell junk, I your pack'],
      ['at home', 'U shelves, P a bigger pack, O the obelisk'],
    ],
  },
  {
    title: 'The screen and saving',
    keys: [
      ['M or CTRL-P', 'message history'],
      ['F  /  V', 'reduced motion and effects / event labels'],
      ['wheel, drag or 0', 'zoom; pan; double-click empty floor returns'],
      ['touch', 'buttons for commands; tap rows in menus'],
      ['CTRL-S / CTRL-X', 'save  /  save and quit (autosaves too)'],
    ],
  },
]
/** Which groups each page of the ? screen holds. */
export const HELP_PAGES = [[0, 1], [2, 3, 4]]

/** Selfawarewolf's words for the same keys: pills, notes, things with charges, the talker's words. */
const WOLF_HELP: Record<string, string> = {
  'arrows, hjklyubn, numpad': 'move; approach neighbors or ? markers to interact',
  '5': 'act here: travel, pick up, fire, meds, or wait',
  '> / <': 'continue onward / return to the previous place',
  'a or z': 'aim a gadget from the pack',
  'q  r  E': 'take a pill or drink / read a note / meds',
  w: 'wear, wield, or ready something to fire',
  W: 'equip a ranged weapon or gadget',
  v: 'choose a ranged weapon to use once',
  c: 'say something (the Talker)',
  'a or z  /  x': 'aim something with charges  /  use any item',
}

export const HELP_GROUPS: { title: string; keys: [string, string][] }[] = WOLF
  ? NAQBU_GROUPS.map((g, i) => ({
      title: g.title === 'Fighting and magic' ? 'Threats and words' : g.title === 'In town' ? 'On Alder Street' : g.title,
      keys: [
        ...g.keys.filter(([k]) => k !== 'p' && k !== 'at home' && k !== '/').map(([k, v]): [string, string] => [k, WOLF_HELP[k] ?? v]),
        ...(i === 4 ? [['J', 'journal: observations and conversations'] as [string, string]] : []),
      ],
    }))
  : NAQBU_GROUPS
/** Every play key, in the ? screen's order (the field guide and the phone's keyboard list read this). */
export const HELP: [string, string][] = HELP_GROUPS.flatMap(g => g.keys)

/**
 * The keys on the screens around play, for the field guide (the in-game help lists play keys
 * only). Settings' own rows are numbered on its screen.
 */
export const SCREEN_KEYS: { screen: string; keys: [string, string][] }[] = [
  {
    screen: 'Title',
    keys: [
      ['C or Enter', 'continue the saved run'],
      ['N', 'new game (any key, when there is no saved run)'],
      ['S', 'settings'],
      ...(WOLF ? ([['L, H or K', 'the journal']] as [string, string][]) : []),
      ['F', 'reduced motion and effects'],
    ],
  },
  {
    screen: 'Name',
    keys: [
      ['name field', 'your name, up to 12 letters or numbers'],
      ['Tab', 'move between native controls'],
      ['1 / 2', 'change class / starting gear outside the name field'],
      ...(!WOLF
        ? ([
            [WORSHIP_KEY, 'worship a god, or not'],
            ['↑ ↓', 'pick a personal god (gods variant)'],
          ] as [string, string][])
        : []),
      ['Enter / Esc', 'begin / back to the title'],
    ],
  },
  {
    screen: 'Stairs',
    keys: [
      ['Enter, > or <', 'take the stairs (> going down, < going up)'],
      ['Esc', 'stay'],
      ['any other key', 'stay, and do what that key does'],
    ],
  },
  {
    screen: 'Shop',
    keys: [
      ['1-9, 0', 'buy (it shows how many you have)'],
      ['TAB or s', 'switch to selling; then a pack letter sells'],
      ['J', 'sell all junk'],
      ['I', 'your pack and loadout, without leaving'],
      ['Esc or Enter', 'leave'],
    ],
  },
  {
    screen: 'Tombstone',
    keys: WOLF
      ? [['K', 'the journal'], ['any other key', 'back to the title']]
      : [
          ['any key', 'your heir takes up the house'],
          ['Esc', 'back to the title'],
        ],
  },
]

/**
 * What each help page covers. The title names the page (Sections, or Tab, turns to the other), so
 * the only number on the screen is the reader's own page count.
 */
export const HELP_PAGE_TITLES = WOLF ? ['Moving and threats', 'Items, the street and saving'] : ['Moving and fighting', 'Items, town and saving']
export function helpTitle(g: Game): string { return `Commands · ${HELP_PAGE_TITLES[g.helpPage % HELP_PAGES.length]}` }

function drawHelp(term: Term, g: Game): void {
  const page = HELP_PAGES[g.helpPage % HELP_PAGES.length]
  drawReader(term, g, false, {
    title: helpTitle(g), status: '',
    paragraphs: page.flatMap(gi => [HELP_GROUPS[gi].title, ...HELP_GROUPS[gi].keys.map(([key, text]) => `${key}: ${text}`)]),
    actions: WOLF ? [] : [{ key: 'descent-guide', label: 'Descent guide' }],
  })
}

function drawLesson(term: Term, g: Game, compact: boolean): void {
  const page = lessonScreen(g)
  drawReader(term, g, compact, { ...page, status: [page.status, g.lessonNotice].filter(Boolean).join(' · ') })
}

function drawHistory(term: Term, g: Game, compact: boolean): void {
  g.historyCompact = compact
  const page = historyPage(g.msgs, g.historyTopic, g.historyScroll, compact, g.historyRows)
  if (g.historyTopic) return drawReader(term, g, compact, { title: page.title, status: '', paragraphs: page.paragraphs, actions: [] })
  if (!g.historyTopic) g.historyScroll = page.offset
  const x = compact ? 20 : 0
  const width = compact ? 40 : COLS
  term.box(x, 1, width, menuRows(g, compact) - 2, C.ui, page.title)
  g.menuTitle = page.title
  g.menuTaps = []
  const action = (row: number, text: string, key: string) => {
    term.text(x + 2, row, text, C.gold)
    g.menuTaps!.push({ row, key, label: text })
  }
  if (page.earlier) action(3, '▲ Earlier messages', 'PageUp')
  else if (!g.historyTopic) term.text(x + 2, 3, 'The start of the retained log', C.dim)
  // Right under the Earlier row, so a full page ends above the footer's buttons.
  const top = 4
  page.lines.forEach((line, i) => {
    if (line.key) action(top + i, line.text, line.key)
    else term.text(x + 2, top + i, line.text, line.color ?? C.text)
  })
  g.menuSay = page.lines.map(line => ({ text: line.text }))
}

// ── Title, name entry, death, victory ─────────────────────────────────────────────────
/**
 * The title page: plain characters on a faint sheet of script, in the spirit of the old Moria
 * splash screen, laid out like the colophon of a clay tablet. The sheet's formation is an effect
 * (anim/sheet.ts); this draws the finished page.
 */
/**
 * The title banner: the name in block letters with a box-drawing shadow, on rows 6-11. Everything
 * on the title stays in rows 4-24: filling a window crops a little top and bottom, and the screen's
 * curve pulls the edge rows outward.
 */
export const BANNER_ROW = 6
/** Seconds into the effects clock (from the first frame) when Selfawarewolf's banner starts to decode into its name, and how long it takes; Naqbu's glint waits the same time. */
const DECODE_AT = 3
const DECODE_FOR = 1.6
/** What a cell shows for a moment as it changes. */
const DECODE_GLYPHS = [...'░▒▓▀▄═║']

/**
 * Naqbu's title shows the wedge-lettered name from the first frame (drawWedgeBanner). Selfawarewolf's
 * banner reads its old name, then decodes into the new one left to right, each cell flickering
 * through a block shade on its way. After that a faint glint crosses the letters now and then.
 * Calm visuals show the name at once, still.
 */
let titleT0 = 0

/** Plays the title's opening again from `now` (effects-clock ms): the sheet settles, the glint waits. */
export function replayTitle(now: number): void {
  titleT0 = now
}

/** Ambient returns to the finished name; its split-flap does not replay the opening decode. */
export function settleTitle(now: number): void {
  titleT0 = now - (DECODE_AT + DECODE_FOR + 0.5) * 1000
}

/** Naqbu's banner: the wedge-lettered name in gold over a bronze shadow one column to its right, from
 * the first frame (the credits at the foot honour Moria now), with the glint now and then. Now and
 * then the name is pressed into its cuneiform, na-aq-bu, holds, and is pressed back (logoPress.ts). */
function drawWedgeBanner(term: Term, g: Game, now: number): void {
  const t = (now - titleT0) / 1000
  const x0 = Math.floor((COLS - LOGO_WIDTH) / 2)
  term.fill(x0 - 2, BANNER_ROW - 1, LOGO_WIDTH + 4, LOGO_ROWS + 1)
  const phase = pressPhase(t, g.calm)
  if (phase.kind === 'press') {
    const [src, dst] = phase.forward ? [LATIN_CELLS, SIGN_CELLS] : [SIGN_CELLS, LATIN_CELLS]
    return pressCells(term, x0, BANNER_ROW, src, dst, phase.u, 0xf2c45c, 0x7a4e20)
  }
  const set = phase.kind === 'signs' ? SIGN_CELLS : LATIN_CELLS
  const glintAt = g.calm || phase.kind === 'signs' || t < DECODE_AT + DECODE_FOR + 0.5 ? -99 : (((t - DECODE_AT - DECODE_FOR) % 9) / 1.3) * (LOGO_WIDTH + 14) - 7
  for (const c of set) term.put(x0 + c.x + 1, BANNER_ROW + c.y, drawnWedge(c.ch), 0x7a4e20, 0, F.UI)
  for (const c of set) {
    const glint = Math.abs(c.x - c.y * 1.6 - glintAt)
    const lit = glint < 2.5
    const col = lit ? mix(0xf2c45c, 0xfff4d8, 0.7 * (1 - glint / 2.5)) : 0xf2c45c
    term.put(x0 + c.x, BANNER_ROW + c.y, drawnWedge(c.ch), col, 0, lit ? F.UI | F.GLOW : F.UI)
  }
}

function drawTitleBanner(term: Term, g: Game, now: number): void {
  if (!WOLF) return drawWedgeBanner(term, g, now)
  const t = (now - titleT0) / 1000
  const calm = g.calm
  const width = Math.max(...BANNER.map(r => [...r].length), ...BANNER_FROM.map(r => [...r].length))
  const x0 = Math.floor((COLS - width) / 2)
  const cells = (rows: string[]) => {
    const w = Math.max(...rows.map(r => [...r].length))
    const pad = Math.floor((width - w) / 2)
    return rows.map(r => [...' '.repeat(pad) + r].concat(Array(width).fill(' ')).slice(0, width))
  }
  const from = cells(BANNER_FROM)
  const to = cells(BANNER)
  term.fill(x0 - 2, BANNER_ROW - 1, width + 4, BANNER.length + 2)
  const d = calm ? DECODE_FOR + 1 : t - DECODE_AT
  // The glint: a slanted band of light that crosses every nine seconds once the name has settled.
  const glintAt = calm || d < DECODE_FOR + 0.5 ? -99 : (((t - DECODE_AT - DECODE_FOR) % 9) / 1.3) * (width + 14) - 7
  for (let r = 0; r < BANNER.length; r++) {
    for (let c = 0; c < width; c++) {
      const h = hash2(r, c)
      // Each cell changes when the sweep reaches its column, a little early or late by its own hash.
      const at = (c / width) * (DECODE_FOR - 0.35) + h * 0.2
      let ch: string
      if (d < at) ch = from[r][c]
      else if (d < at + 0.18 && (from[r][c] !== ' ' || to[r][c] !== ' ')) ch = DECODE_GLYPHS[Math.floor(hash2(c, Math.floor(t * 16) + r) * DECODE_GLYPHS.length)]
      else ch = to[r][c]
      if (ch === ' ') continue
      const solid = ch === '█' || ch === '▀' || ch === '▄'
      const decoding = d >= at && d < at + 0.18
      // Gold letters, a little brighter at the top, on a bronze shadow.
      let col = decoding ? 0x9fe8b0 : solid ? mix(0xf2c45c, 0xb87a32, r / (BANNER.length - 1)) : 0x8a5a26
      const glint = Math.abs(c - r * 1.6 - glintAt)
      const lit = solid && glint < 2.5
      if (lit) col = mix(col, 0xfff4d8, 0.7 * (1 - glint / 2.5))
      term.put(x0 + c, BANNER_ROW + r, ch, col, 0, lit ? F.UI | F.GLOW : F.UI)
    }
  }
}

/**
 * The roguelikes Naqbu tips its hat to, credited in turn at the foot of the title ("Moria was
 * written by Robert Alan Koeneke in 1983"): who made each and when. Moria comes first and stays
 * longest: Naqbu is its homage.
 */
export const HOMAGES = [
  { name: 'Moria', by: 'Robert Alan Koeneke', year: 1983 },
  { name: 'Rogue', by: 'Michael Toy and Glenn Wichman', year: 1980 },
  { name: 'Hack', by: 'Jay Fenlason', year: 1982 },
  { name: 'Larn', by: 'Noah Morgan', year: 1986 },
  { name: 'NetHack', by: 'the NetHack DevTeam', year: 1987 },
  { name: 'Omega', by: 'Laurence Brothers', year: 1987 },
  { name: 'Angband', by: 'Alex Cutler and Andy Astrand', year: 1990 },
  { name: 'ADOM', by: 'Thomas Biskup', year: 1994 },
] as const

/** The title's motto, below the banner. */
export const TITLE_MOTTO = 'one impossible thing at a time'
// Rows 4-24 stay on screen when the title fills a wide window (the edges crop), so the license sits at 24.
export const TITLE_LICENSE = { row: 26, text: 'MIT License', href: './LICENSE.txt' }
/** Other projects, linked beside the license. */
export const TITLE_PROJECTS = { row: 26, text: 'Other projects', href: STORE_BUILD ? '' : 'https://lukesteuber.com/downloads/' }
/** The privacy page: every Naqbu build links to it (src/channel.ts). */
export const TITLE_PRIVACY = { row: 26, text: 'Privacy', href: PRIVACY_URL }
/** The links at the foot, in order. A store build leaves out Other projects, a page of direct downloads. */
export const TITLE_FOOT_LINKS = titleFoot({ license: TITLE_LICENSE, projects: TITLE_PROJECTS, privacy: TITLE_PRIVACY })
const FOOT_GAP = '  ·  '
const TITLE_FOOT = TITLE_FOOT_LINKS.map(link => link.text).join(FOOT_GAP)

/** The first column of a title link's letters: the foot line holds two, every other line one, centered. */
/**
 * The row a title link is drawn on: a phone keeps the credits and the links together just under
 * the banner (the wide screen has its keys and the choice between them).
 */
export function titleLinkRow(link: { row: number; text: string }, compact: boolean, rows = 30): number {
  if (compact && rows < 30) return TITLE_SHORT_FOOT
  return compact ? TITLE_PHONE_FOOT : link.row
}
/** On a phone: the originals' credit on two lines from this row, the links two rows under them. */
const TITLE_PHONE_CREDIT = 26
const TITLE_PHONE_FOOT = 28
/** A phone held sideways: the links sit under the last row of buttons, above the build. */
const TITLE_SHORT_FOOT = 18

export function titleLinkX(link: { row: number; text: string }): number {
  const foot = Math.floor((COLS - [...TITLE_FOOT].length) / 2)
  const at = TITLE_FOOT_LINKS.findIndex(l => l === link)
  if (at >= 0) return foot + TITLE_FOOT_LINKS.slice(0, at).reduce((x, l) => x + [...l.text].length + FOOT_GAP.length, 0)
  return Math.floor((COLS - [...link.text].length) / 2)
}

/** Seconds into the title (after the banner settles) when the credit starts to turn, and how often. */
const HOMAGE_FROM = DECODE_AT + DECODE_FOR + 2.5
const HOMAGE_EVERY = 4.5
/** How long a change takes, left to right. */
const HOMAGE_CHANGE = 0.9
/** Unfamiliar script a changing letter passes through (as an identified scroll's name does). */
const HOMAGE_SCRAMBLE = [...'ĀāīŠšūḫṭ#%&*+=<>/\\|^~:;'].filter(c => CHARSET.includes(c))

/** Which original the title credits `t` seconds in, the one before it, and how far the change has got (1 once settled). */
export function homageAt(t: number, calm: boolean): { now: number; before: number; f: number } {
  if (calm || t < HOMAGE_FROM) return { now: 0, before: 0, f: 1 }
  const k = Math.floor((t - HOMAGE_FROM) / HOMAGE_EVERY) + 1
  const into = t - HOMAGE_FROM - (k - 1) * HOMAGE_EVERY
  return { now: k % HOMAGES.length, before: (k - 1) % HOMAGES.length, f: Math.min(1, into / HOMAGE_CHANGE) }
}

/**
 * One centered line changing from `from` to `to`: where the two differ, each letter in turn, left to
 * right, flickers through unfamiliar script and settles on its new one.
 */
function changingLine(term: Term, y: number, from: string, to: string, f: number, t: number, color: number): void {
  const a = [...from]
  const b = [...to]
  const ax = Math.floor((COLS - a.length) / 2)
  const bx = Math.floor((COLS - b.length) / 2)
  const x0 = Math.min(ax, bx)
  const x1 = Math.max(ax + a.length, bx + b.length)
  term.fill(Math.max(0, x0 - 3), y, x1 - x0 + 6, 1)
  for (let x = x0; x < x1; x++) {
    const o = a[x - ax] ?? ' '
    const n = b[x - bx] ?? ' '
    let ch = n
    let col = color
    if (o !== n && f < 1) {
      const at = ((x - x0) / Math.max(1, x1 - x0)) * 0.75 + hash2(x, y) * 0.12
      if (f < at) ch = o
      else if (f < at + 0.14) {
        ch = HOMAGE_SCRAMBLE[Math.floor(hash2(x, Math.floor(t * 18)) * HOMAGE_SCRAMBLE.length)]
        col = 0x9fe8b0
      }
    }
    if (ch !== ' ') term.put(x, y, ch, col, 0, F.UI)
  }
}

/** What each page of making a character asks. */
export const NAME_HEADINGS = { class: 'Who are you?', kit: 'What do you carry?', god: 'Will a god speak for you?', name: 'What is your name?' } as const

/**
 * Making a character, one page at a time like Angband's birth screens: class, gear, a god
 * (optional), then the name with a dice roll. Back and Next turn the pages (a split-flap).
 */
function drawName(term: Term, g: Game, compact: boolean): void {
  const x = compact ? 20 : 6, width = compact ? 40 : 68
  const short = compact && g.menuRows < 30
  const bounds = { x: x + 1, width: width - 2 }
  const inner = width - 4
  const steps = g.nameSteps(), step = g.nameStepId, at = Math.min(g.nameStep, steps.length - 1)
  const cls = CLASSES[g.classChoice], kit = cls.kits[g.kitChoice] ?? cls.kits[0]
  const god = g.meta.gods && !WOLF ? PERSONAL_GODS.find(d => d.id === g.godChoice) ?? null : null
  const heading = NAME_HEADINGS[step]
  term.box(x, 1, width, short ? g.menuRows - 2 : 28, C.ui, 'Character')
  g.menuTitle = 'Character'
  const top = short ? 2 : 3
  term.text(x + 2, top, heading, 0xffffff)
  if (steps.length > 1) {
    const mark = `${at + 1} of ${steps.length}`
    term.text(x + width - 2 - mark.length, top, mark, C.dim)
  }
  const body = top + 2
  // Wrapped text that ends with an ellipsis when its rows run out, never mid-sentence without one.
  const text = (y: number, line: string, color: number, rows: number) => {
    const lines = historyWrap(line, inner)
    const shown = lines.slice(0, rows)
    if (lines.length > rows) shown[rows - 1] = `${shown[rows - 1].slice(0, inner - 3).trimEnd()}...`
    shown.forEach((l, i) => term.text(x + 2, y + i, l, color))
  }
  let say: string[] = []
  if (step === 'class') {
    const h = short ? 3 : 5
    terminalRow(term, g, compact, body, Object.values(CLASSES).map(c => ({ key: `name:class:${c.id}`, label: c.name, selected: c.id === g.classChoice })), h, bounds)
    const y = body + h + 1
    text(y, cls.blurb, C.text, short ? 2 : 3)
    if (!WOLF) text(y + (short ? 3 : 4), cls.rangedPerk, C.dim, 2)
    say = [cls.name, cls.blurb]
  } else if (step === 'kit') {
    const h = short ? 3 : 4
    cls.kits.forEach((k, i) => terminalButton(term, g, x + 1, body + i * h, width - 2, h, { key: `name:kit:${i}`, label: kitName(k), selected: i === g.kitChoice }))
    const y = body + cls.kits.length * h + 1
    text(y, kitGuidance(cls, kit), C.dim, 2)
    if (!short) text(y + 3, `Included: ${kitSupplies(cls, kit)}`, C.text, 4)
    say = [kitName(kit), kitGuidance(cls, kit)]
  } else if (step === 'god') {
    const options = g.nameOptions('god')
    const cols = 3, h = 3
    for (let r = 0; r * cols < options.length; r++) {
      const row = options.slice(r * cols, r * cols + cols).map(id => ({ key: `name:god:${id}`, label: id === 'none' ? 'No god' : PERSONAL_GODS.find(d => d.id === id)!.name, selected: g.nameChoice('god') === id }))
      terminalRow(term, g, compact, body + r * h, row, h, bounds)
    }
    const y = body + Math.ceil(options.length / cols) * h + (short ? 0 : 1)
    // As many lines as fit above the footer and its clear row.
    const room = Math.max(1, Math.min(short ? 2 : 4, footerTop(g, compact) - 1 - y))
    if (god) text(y, `${god.name}, ${god.domain}. ${god.gift}`, C.text, room)
    else text(y, short ? 'No god: the original game, with no shrines.' : 'No god: the game plays like the original, with no shrines. Choose one for the Gods and shrines variant.', C.dim, room)
    say = [god ? `${god.name}. ${god.gift}` : 'No god']
  } else {
    const roll = 12
    terminalButton(term, g, x + 1, body, width - 3 - roll, 3, { key: 'name:focus', label: `${g.nameBuf || 'Wanderer'} _` })
    terminalButton(term, g, x + width - 1 - roll, body, roll, 3, { key: 'name:roll', label: 'Roll name' })
    text(body + 4, 'Leave it blank to be Wanderer, or roll a name from the old records.', C.dim, 2)
    if (!WOLF) text(body + 7, `${cls.name} · ${kitName(kit)}${god ? ` · ${god.name}` : ''}`, C.text, 2)
    say = [g.nameBuf || 'Wanderer']
  }
  const last = at >= steps.length - 1
  terminalRow(term, g, compact, footerTop(g, compact), [{ key: 'Escape', label: 'Back' }, { key: 'Enter', label: last ? 'Begin' : 'Next' }], 3, bounds)
  g.menuSay = [{ text: heading }, ...say.map(t => ({ text: t }))]
}

function drawTitle(term: Term, g: Game, now: number, compact = false): void {
  // A clean, dark page: the field of script it settles out of falls away (anim/sheet.ts).
  const line = (y: number, s: string, color: number, flags: number = F.UI) => {
    const x = Math.floor((COLS - [...s].length) / 2)
    term.fill(Math.max(0, x - 3), y, [...s].length + 6, 1)
    term.text(x, y, s, color, flags)
  }
  // The name, what to do in the middle, and the originals at the foot.
  drawTitleBanner(term, g, now)
  if (compact && g.menuRows < 30) {
    // The same animated letters fit above the landscape controls, without replaying the opening.
    const lift = WOLF ? BANNER.length : WEDGE_BANNER.length
    for (const data of [term.glyph, term.alpha, term.layer, term.flags]) data.copyWithin(COLS, 6 * COLS, (6 + lift) * COLS)
    term.color.copyWithin(COLS * 3, 6 * COLS * 3, (6 + lift) * COLS * 3)
    term.fill(0, 1 + lift, COLS, 29 - lift)
    if (WOLF) line(0, 's e l f  ·  a w a r e', 0xb8a0c8)
    const bounds = { x: 17, width: 46 }
    terminalRow(term, g, compact, 9, [...(g.savedSummary ? [{ key: 'c', label: 'Continue' }] : []), { key: g.savedSummary ? 'n' : 'Enter', label: 'New game' }], 3, bounds)
    const choices = titleKeys().spans.map(s => ({ key: s.key, label: s.key === 'S' ? 'settings' : s.key === 'L' ? 'journal' : s.key === 'G' ? 'item guide' : s.key === 'V' ? 'saves' : 'ambient' }))
    terminalRow(term, g, compact, 12, choices.slice(0, 2), 3, bounds)
    terminalRow(term, g, compact, 15, choices.slice(2), 3, bounds)
    line(TITLE_SHORT_FOOT, TITLE_FOOT, 0x3c6a4a)
    line(19, `build ${__BUILD__}`, 0x3c6a4a)
    g.menuTitle = WOLF ? 'Selfawarewolf' : 'Naqbu'
    return
  }
  // Selfawarewolf: the small word over the big one, which decodes from HERO into WOLF.
  if (WOLF) line(4, 's e l f  ·  a w a r e', 0xb8a0c8)
  if (!WOLF) line(14, TITLE_MOTTO, 0x56806a)
  const t = (now - titleT0) / 1000
  const h = homageAt(t, g.calm)
  g.menuTitle = WOLF ? 'Selfawarewolf' : 'Naqbu'
  if (compact) {
    // The phone has buttons under the art; it has no keys to name.
    const bounds = { x: 17, width: 46 }
    if (g.savedSummary) line(15, g.savedSummary.slice(0, bounds.width), C.gold)
    const choices = titleKeys().spans.map(s => ({ key: s.key, label: s.key === 'S' ? 'settings' : s.key === 'L' ? 'journal' : s.key === 'G' ? 'item guide' : s.key === 'V' ? 'saves' : 'ambient' }))
    terminalRow(term, g, compact, 16, [...(g.savedSummary ? [{ key: 'c', label: 'Continue' }] : []), { key: g.savedSummary ? 'n' : 'Enter', label: 'New game' }], 3, bounds)
    terminalRow(term, g, compact, 19, choices.slice(0, 2), 3, bounds)
    terminalRow(term, g, compact, 22, choices.slice(2), 3, bounds)
  } else {
    // A keyboard's title is plain text under the name: the choice, then one quiet key line whose
    // words are links (the one under the mouse lights up). The name is the only drawn element.
    const lit = Math.floor(now / 600) % 2 === 0
    if (g.savedSummary) {
      line(TITLE_CHOICE.row - 1, g.savedSummary, C.gold)
      line(TITLE_CHOICE.row, TITLE_CHOICE.text, lit ? 0xffffff : C.ui, lit ? F.UI | F.GLOW : F.UI)
    } else line(TITLE_CHOICE.row, '[ press any key to begin ]', lit ? 0xffffff : 0x56705e, lit ? F.UI | F.GLOW : F.UI)
    if (g.meta.deaths > 0) {
      const w = g.meta.wins ? ` and won ${g.meta.wins}` : ''
      line(19, `You have died ${g.meta.deaths} time${g.meta.deaths === 1 ? '' : 's'}${w}.`, C.sys)
    }
    const keys = titleKeys()
    line(TITLE_KEYS_ROW, keys.text, 0x56806a)
    const on = keys.spans.find(s => s.key === g.titleHover)
    if (on) term.text(on.x0, TITLE_KEYS_ROW, keys.text.slice(on.x0 - keys.spans[0].x0, on.x1 - keys.spans[0].x0), 0xc8f5d6, F.UI | F.GLOW)
  }
  // The originals, credited at the foot of the page in turn: Moria, then Rogue, NetHack and the
  // rest, each change scrambling and settling a letter at a time.
  // A phone has two short lines, the work and its makers, kept with the links under the banner.
  if (compact) {
    if (WOLF) line(TITLE_PHONE_CREDIT, WOLF_TEXT.subtitle, 0x8a7a98)
    else {
      changingLine(term, TITLE_PHONE_CREDIT, `${HOMAGES[h.before].name} (${HOMAGES[h.before].year})`, `${HOMAGES[h.now].name} (${HOMAGES[h.now].year})`, h.f, t, 0x6a8a74)
      changingLine(term, TITLE_PHONE_CREDIT + 1, `by ${HOMAGES[h.before].by}`, `by ${HOMAGES[h.now].by}`, h.f, t, 0x56705e)
    }
    line(TITLE_PHONE_FOOT, TITLE_FOOT, 0x3c6a4a)
  } else {
    const credit = (i: number) => `${HOMAGES[i].name} was written by ${HOMAGES[i].by} in ${HOMAGES[i].year}`
    if (WOLF) line(24, WOLF_TEXT.subtitle, 0x8a7a98)
    else changingLine(term, 24, credit(h.before), credit(h.now), h.f, t, 0x56705e)
    line(TITLE_LICENSE.row, TITLE_FOOT, 0x3c6a4a)
  }
  // A portrait phone frames only the name's columns, so the build sits inside that frame's right edge.
  const build = `build ${__BUILD__}`
  const right = compact && g.menuRows >= 30 ? COLS - TITLE_NAME_X0 : COLS
  term.fill(right - 2 - build.length, 29, build.length + 2, 1)
  term.text(right - 1 - build.length, 29, build, 0x2c4a36)
}

/**
 * The portrait phone's title frame: Naqbu's wedge-lettered name (and its shadow) is wider than the
 * 50 columns the page otherwise frames, so the frame runs from this column to its mirror on the right.
 */
export const TITLE_NAME_X0 = Math.min(15, Math.floor((COLS - Math.max(...WEDGE_BANNER.map(r => [...r].length)) - 1) / 2))

/** The faint field of script a full page sits on. */
function drawSheet(term: Term): void {
  for (let y = 0; y < 30; y++) {
    for (let x = 0; x < COLS; x++) {
      const h = Math.sin((x + 1) * 12.9898 + (y + 1) * 78.233) * 43758.5453
      const r = h - Math.floor(h)
      if (r < 0.72) continue
      term.put(x, y, SHEET_CHARS[Math.floor(r * 997) % SHEET_CHARS.length], 0x173022, 0, F.UI, 0.4)
    }
  }
}

/** The menus a phone draws as narrow text (the pack, an item, incantations, shops, help, the log). */
export const NARROW_MODES = new Set(['inv', 'info', 'spells', 'store', 'help', 'history', 'guide', 'lesson', 'lookinfo', 'journal', 'encounter', 'more', 'note'])

/** One line of a narrow menu: text (and a glyph, a value on the right), and what a tap on it sends. */
interface NarrowRow {
  text: string
  color?: number
  glyph?: string
  glyphColor?: number
  right?: string
  rightColor?: number
  key?: string
  lit?: boolean
  /** The wrapped rest of the line above: a tap acts as on it, and screen readers hear it there. */
  cont?: boolean
  /** The whole line, when it wrapped, for screen readers. */
  say?: string
  note?: string
}

/** Keep a thumb-sized item together: its words, price and padding all choose the same thing. */
function narrowChoices(term: Term, g: Game, rows: NarrowRow[], top: number, taps: NonNullable<Game['menuTaps']>, say: Game['menuSay']): void {
  const { x0, w } = NARROW
  const blocks = rows.flatMap(r => {
    const room = w - 4 - (r.glyph ? 2 : 0) - (r.right ? r.right.length + 1 : 0)
    const lines = wrap(r.text, room)
    if (!r.key) return [{ row: r, lines, height: lines.length }]
    if (r.note) lines.push(...wrap(r.note, w - 4 - (r.glyph ? 2 : 0)))
    return [{ row: r, lines, height: Math.max(g.menuTargetRows, lines.length + 2) }]
  })
  const capacity = narrowBottom(g) - top
  const pages: { start: number; end: number }[] = []
  let start = 0
  while (start < blocks.length) {
    let end = start, used = 0
    while (end < blocks.length && used + blocks[end].height <= capacity) used += blocks[end++].height
    // Content rows are bounded by the menu width; even the longest item fits on its own page.
    if (end === start) end++
    pages.push({ start, end })
    start = end
  }
  if (!pages.length) pages.push({ start: 0, end: 0 })
  // Keep a short closing note with the last choice rather than giving it a page of its own.
  if (pages.length > 1) {
    const last = pages[pages.length - 1], previous = pages[pages.length - 2]
    // Notes and whole-list actions (ready ranged, drop or sell all junk) close a list; they never need a page alone.
    const closing = (row: NarrowRow) => !row.key || g.mode === 'inv' && (row.key === 'W' || row.key === 'D') || g.mode === 'store' && row.key === 'J'
    if (blocks.slice(last.start).every(b => closing(b.row))) {
      let choice = last.start - 1
      while (choice > previous.start && closing(blocks[choice].row)) choice--
      if (choice > previous.start && blocks.slice(choice).reduce((sum, b) => sum + b.height, 0) <= capacity) {
        previous.end = choice
        last.start = choice
      }
    }
  }
  let page = 0
  for (let i = 1; i < pages.length && pages[i].start <= g.menuScroll; i++) page = i
  const current = pages[page]
  g.menuScroll = current.start
  g.menuPages = { previous: pages[page - 1]?.start ?? null, next: pages[page + 1]?.start ?? null, page: page + 1, total: pages.length }
  let y = top
  blocks.forEach(({ row: r, lines, height }, i) => {
    const visible = i >= current.start && i < current.end
    const textRow = y + (r.key ? 1 : 0)
    const label = [r.say ?? r.text, r.right, r.note].filter(Boolean).join(', ') + (r.lit ? ' (chosen)' : '')
    if (label.trim()) say.push({ text: label, row: visible && r.key ? textRow : undefined })
    if (!visible) return
    if (r.key) term.box(x0 + 1, y, w - 2, height, r.lit ? C.gold : 0x3b6950)
    const x = x0 + 2 + (r.glyph ? 2 : 0)
    lines.forEach((line, j) => term.text(x, textRow + j, line, r.lit ? 0xffffff : r.color ?? C.text))
    if (r.glyph) term.put(x0 + 2, textRow, r.glyph, r.glyphColor ?? C.text, 0, F.UI)
    if (r.right) term.text(x0 + w - 2 - r.right.length, textRow, r.right, r.rightColor ?? C.gold)
    if (r.key) {
      taps.push({ row: textRow, key: r.key, label, x0: x0 + 1, x1: x0 + w - 1 })
      for (let row = y; row < y + height; row++) if (row !== textRow) taps.push({ row, key: r.key, label: '', x0: x0 + 1, x1: x0 + w - 1 })
    }
    y += height
  })
  if (pages.length > 1 && !(g.mode === 'info' || g.mode === 'inv' && g.packChoice)) term.text(x0 + 2, narrowBottom(g), `Page ${page + 1} of ${pages.length}`, C.ui)
  g.menuTaps = taps
  g.menuSay = say
}

/** The last row a narrow list may use, plus one: a clear row above the footer (and above an item's actions). */
function narrowBottom(g: Game): number {
  return g.menuRows - (g.mode === 'info' || g.mode === 'inv' && !!g.packChoice ? 11 : 7)
}

/** A narrow menu: its box and title, a few head lines, tabs, then its rows, each where a tap finds it. */
function narrowList(term: Term, g: Game, title: string, head: [string, number][], tabs: { labels: string[]; on: number; keys?: string[] } | null, rows: NarrowRow[], wholeItems = false): void {
  const { x0, w } = NARROW
  // The map stays out of the margins the phone frames beside the box.
  term.fill(0, 0, COLS, 30)
  term.box(x0, 1, w, g.menuRows - 2, C.ui, title)
  const taps: NonNullable<Game['menuTaps']> = []
  // What screen readers hear: each line shown, in order, and the row a tap on it would hit.
  const say: { text: string; row?: number }[] = []
  if (g.mode === 'guide' && g.menuRows < 30) {
    rows = [...head.flatMap(([text, color]) => wrap(text, w - 4).map(text => ({ text, color }))), { text: '' }, ...rows]
    head = []
  }
  // A new menu starts at the top of its list.
  const tab = tabs?.on ?? -1
  if (g.menuTitle !== title || g.menuTab !== tab) {
    g.menuTitle = title
    g.menuTab = tab
    g.menuScroll = 0
  }
  let y = 3
  const drawHead = () => {
    for (const [line, color] of head) {
      say.push({ text: line })
      if (g.menuRows < 30 && g.mode === 'inv' && g.packChoice) continue
      for (const l of wrap(line, w - 4)) {
        if (g.menuRows < 30 && y >= 5) break
        term.text(x0 + 2, y++, l, color)
      }
    }
  }
  if (g.mode !== 'guide') drawHead()
  if (tabs && g.mode === 'guide') {
    const height = Math.max(3, g.menuTargetRows)
    const middle = y + Math.floor(height / 2)
    for (const [x, key, glyph, label] of [[x0 + 1, 'ArrowLeft', '◀', 'Previous section'], [x0 + w - 9, 'ArrowRight', '▶', 'Next section']] as const) {
      term.box(x, y, 8, height, 0x3b6950)
      term.text(x + 3, middle, glyph, 0xffffff, F.UI)
      for (let row = y; row < y + height; row++) taps.push({ row, key, label: row === middle ? label : '', x0: x, x1: x + 8 })
    }
    const label = `${tabs.labels[tabs.on]} ${tabs.on + 1}/${tabs.labels.length}`
    term.text(x0 + Math.floor((w - label.length) / 2), middle, label, 0xffffff, F.UI)
    // Hidden semantic controls mirror these exact bounded section targets.
    say.push({ text: `${tabs.labels[tabs.on]}, ${tabs.on + 1} of ${tabs.labels.length}` })
    y += height
  } else if (tabs) {
    term.box(x0 + 1, y, w - 2, 3, 0x3b6950)
    y++
    const wide = tabs.labels.reduce((n, l) => n + l.length + 3, 0) <= w - 4
    if (wide) {
      // Each label across its own share of the strip, and a tap on it opens that tab (its key, or
      // Tab to switch to it from the other of two); the open one needs no tap.
      const n = tabs.labels.length
      const need = tabs.labels.map(l => l.length + 2)
      const spare = w - 4 - need.reduce((a, b) => a + b, 0)
      let sx = x0 + 2
      tabs.labels.forEach((label, i) => {
        const on = i === tabs.on
        const segment = need[i] + Math.floor(spare / n) + (i < spare % n ? 1 : 0)
        const shown = on ? `[${label}]` : ` ${label} `
        term.text(sx + Math.floor((segment - shown.length) / 2), y, shown, on ? 0xffffff : C.dim, on ? F.UI | F.GLOW : F.UI)
        const key = tabs.keys?.[i] ?? (on ? '' : 'Tab')
        if (key) for (const row of [y - 1, y, y + 1]) taps.push({ row, key, label: row === y ? `${label} tab` : '', x0: sx, x1: sx + segment })
        sx += segment
      })
    } else {
      // Too many tabs for the line: the open one between arrows, and where it is in the row.
      const s = `◀  ${tabs.labels[tabs.on]}  ${tabs.on + 1}/${tabs.labels.length}  ▶`
      term.text(x0 + Math.floor((w - [...s].length) / 2), y, s, 0xffffff, F.UI | F.GLOW)
    }
    const next = tabs.labels[(tabs.on + 1) % tabs.labels.length]
    const label = wide ? `${tabs.labels[tabs.on]} (switch to ${tabs.labels.filter((_, i) => i !== tabs.on).join(', ')})` : `${tabs.labels[tabs.on]}, ${tabs.on + 1} of ${tabs.labels.length} (next: ${next})`
    if (!wide) {
      taps.push({ row: y, key: 'Tab', label, x0: x0 + 1, x1: x0 + w - 1 })
      taps.push({ row: y - 1, key: 'Tab', label: '', x0: x0 + 1, x1: x0 + w - 1 }, { row: y + 1, key: 'Tab', label: '', x0: x0 + 1, x1: x0 + w - 1 })
    }
    say.push({ text: label, row: y })
    y += 2
  }
  if (g.mode === 'guide') {
    if (tabs && head.length) y++
    drawHead()
  }
  if (head.length || tabs) y++
  if (wholeItems || rows.some(r => r.key)) return narrowChoices(term, g, rows, y, taps, say)
  // A line too long for the box wraps, under its own text; a tap on either half acts on it.
  rows = rows.flatMap(r => {
    const room = w - 4 - (r.glyph ? 2 : 0) - (r.right ? r.right.length + 1 : 0)
    if ([...r.text].length <= room) return [r]
    // Leading spaces (an unlettered line in a lettered list) and a letter stay; the rest hangs under them.
    const lead = /^ */.exec(r.text)![0]
    const body = r.text.slice(lead.length)
    const indent = lead.length + (/^\S{1,2}\) /.exec(body)?.[0].length ?? 0)
    const [first, ...rest] = wrap(body, room - lead.length)
    const tail = wrap(rest.join(' '), w - 4 - (r.glyph ? 2 : 0) - indent)
    return [{ ...r, text: lead + first, say: body }, ...tail.map(t => ({ text: ' '.repeat(indent + (r.glyph ? 2 : 0)) + t, color: r.lit ? 0xffffff : r.color, key: r.key, cont: true }))]
  })
  // Long text uses the same terminal Previous/Next controls as selectable lists.
  const room = Math.max(1, narrowBottom(g) - y)
  const total = Math.max(1, Math.ceil(rows.length / room))
  const page = Math.max(0, Math.min(total - 1, Math.floor(g.menuScroll / room)))
  const scroll = page * room, fits = room
  g.menuScroll = scroll
  g.menuPages = { previous: page ? scroll - room : null, next: page + 1 < total ? scroll + room : null, page: page + 1, total }
  const speak = (r: NarrowRow, row?: number) => {
    const label = [r.say ?? r.text, r.right].filter(Boolean).join(', ') + (r.lit ? ' (chosen)' : '')
    if (r.cont && !r.key && say.length) say[say.length - 1].text += ` ${r.text.trim()}`
    else if (!r.cont && r.text.trim()) say.push({ text: label, row: r.key ? row : undefined })
    return label
  }
  for (const r of rows.slice(0, scroll)) speak(r)
  for (const r of rows.slice(scroll, scroll + fits)) {
    let x = x0 + 2
    if (r.glyph) {
      term.put(x, y, r.glyph, r.glyphColor ?? C.text, 0, F.UI)
      x += 2
    }
    const right = r.right ?? ''
    term.text(x, y, r.text.slice(0, x0 + w - 2 - x - (right ? right.length + 1 : 0)), r.lit ? 0xffffff : r.color ?? C.text, r.lit ? F.UI | F.GLOW : F.UI)
    if (right) term.text(x0 + w - 2 - right.length, y, right, r.rightColor ?? C.gold)
    if (r.lit) term.text(x0 + 1, y, '▶', 0xffd27a, F.UI | F.GLOW)
    const label = speak(r, y)
    if (r.key && r.cont) taps.push({ row: y, key: r.key, label: '', x0: x0 + 1, x1: x0 + w - 1 })
    else if (r.key) taps.push({ row: y, key: r.key, label, x0: x0 + 1, x1: x0 + w - 1 })
    y++
  }
  if (total > 1 && g.mode !== 'info') term.text(x0 + 2, narrowBottom(g), `Page ${page + 1} of ${total}`, C.ui)
  for (const r of rows.slice(scroll + fits)) speak(r)
  g.menuTaps = taps
  g.menuSay = say
}

/** The phone's menus, each as narrow text: what the wide screen shows, a line to a row. */
function drawNarrowMenu(term: Term, g: Game): void {
  const wide = (text: string, width = NARROW.w - 4) => wrap(text, width)
  if (g.mode === 'inv') {
    const lay = g.invLayout()
    const browse = g.invPurpose === 'view'
    const ready = g.invPurpose === 'ready'
    const values = g.invPurpose === 'drop' || browse && g.invTab === 'junk'
    const items = lay.tabs ? g.invTabItems() : g.invFiltered(g.invPurpose)
    const rows: NarrowRow[] = items.map(it => {
      const letter = g.invLetter(it)
      return { glyph: ITEM_BY_ID.get(it.id)?.glyph ?? '?', glyphColor: g.itemColor(it), text: `${letter}) ${g.itemName(it)}`, ...(ready && it.kind === 'launcher' ? { note: g.rangedStatus(it) } : {}), color: g.isJunk(it) ? C.dim : C.text, right: values ? WOLF ? `$${g.sellPrice(it)}` : `${g.sellPrice(it)}g` : !ready && g.isUpgrade(it) ? 'upgrade' : '', rightColor: values ? C.gold : C.good, key: browse ? `#${letter}` : letter, lit: browse && g.packChoice === letter }
    })
    if (!rows.length) rows.push({ text: 'Nothing here.', color: C.dim })
    for (const a of lay.actions) {
      const row = { text: a.label, color: C.ui, key: a.key }
      if (ready) rows.unshift(row)
      else rows.push(row)
    }
    if (browse) {
      rows.push({ text: '' })
      for (const slot of ['weapon', 'armor', 'light', 'ranged'] as const) {
        const worn = g.p[slot]
        rows.push({ text: `${{ weapon: 'Wielding', armor: 'Wearing', light: 'Light', ranged: 'Ranged' }[slot]}: ${worn ? quickName(g, worn) : '(nothing)'}`, color: C.dim, ...(slot === 'ranged' ? { key: 'W', note: 'Choose what to ready.' } : {}) })
      }
    }
    const tabs = lay.tabs ? { labels: g.invTabStrip().map(t => t.label.slice(2)), on: INV_TABS.indexOf(g.invTab), keys: INV_TABS.map((_, i) => String(i + 1)) } : null
    const head: [string, number][] = ready
      ? [[`Ready: ${g.p.ranged ? g.itemName(g.p.ranged) : 'nothing'}`, C.ui], [g.rangedStatus(), C.text], ...(g.rangedPerk() ? [[g.rangedPerk(), C.dim] as [string, number]] : [])]
      : values ? [[WOLF ? 'Cheapest first; prices are per item.' : 'Cheapest first; gold is per item.', C.dim]] : browse ? [['Tap an item to choose it.', C.dim]] : []
    return narrowList(term, g, browse ? 'Pack' : INV_TITLES[g.invPurpose], head, tabs, rows)
  }
  if (g.mode === 'info' && g.infoItem) {
    const it = g.infoItem
    const rows: NarrowRow[] = describeItem(g, it).flatMap(l => wide(l).map(t => ({ text: t, color: C.text })))
    return narrowList(term, g, g.itemName(it).slice(0, NARROW.w - 8), [], null, rows)
  }
  if (g.mode === 'spells') {
    const known = g.knownSpells()
    const rows: NarrowRow[] = SPELLS.map(s => {
      const i = known.indexOf(s)
      const ok = i >= 0
      return { text: `${ok ? `${String.fromCharCode(97 + i)}) ` : '   '}${s.name}${g.tutorial.newSpells.includes(s.id) ? ' · new' : ''}`, color: ok && (g.p.sp ?? 0) >= s.cost ? 0x9fc8ff : C.dim, right: ok ? `${s.cost} SP` : `lvl ${s.level}`, rightColor: ok ? C.text : C.dim, key: ok ? String.fromCharCode(97 + i) : undefined }
    })
    const again = g.againSpell()
    if (again) rows.unshift({ text: `Again: ${again.name}`, color: (g.p.sp ?? 0) >= again.cost ? 0x9fc8ff : C.dim, right: `${again.cost} SP`, rightColor: C.text, key: 'Enter' })
    return narrowList(term, g, WOLF ? 'Things to say' : 'Incantations', [[`${g.p.sp ?? 0} of ${g.p.msp ?? 0} spell points`, C.dim]], null, rows)
  }
  if (g.mode === 'store') {
    const m = buildingMenu(g)
    const rows: NarrowRow[] = m.lines.map(l => ({ glyph: l.glyph?.ch, glyphColor: l.glyph?.color, text: l.text, color: l.color, right: l.right ? WOLF ? `$${l.right.trim()}` : `${l.right.trim()} gold` : undefined, rightColor: l.rightColor, key: l.key, note: l.note }))
    const trading = m.tabs?.labels[0].startsWith('1-9')
    const head: [string, number][] = g.menuRows < 30
      ? [[`${WOLF ? 'Cash' : 'Gold'}: ${g.p.gold}`, C.gold]]
      : [[m.sub, C.dim], [`${WOLF ? 'Cash' : 'Gold'}: ${g.p.gold}`, C.gold]]
    if (trading) head.push([`Tap an item to ${g.storeSell ? 'sell' : 'buy'}.`, C.ui])
    return narrowList(term, g, m.title, head, m.tabs ? { labels: m.tabs.labels.map((l, i) => (i === 0 && l.startsWith('1-9') ? 'Buy' : i === 1 && l.startsWith('Letters') ? 'Sell' : l)), on: m.tabs.on } : null, rows)
  }
  if (g.mode === 'help') {
    const page = HELP_PAGES[g.helpPage % HELP_PAGES.length]
    const rows: NarrowRow[] = WOLF ? [] : [{ text: 'Descent guide', key: 'descent-guide', color: C.gold }]
    for (const gi of page) {
      rows.push({ text: HELP_GROUPS[gi].title, color: C.gold })
      for (const [k, v] of HELP_GROUPS[gi].keys) for (const [j, t] of wide(`${k}: ${v}`, NARROW.w - 6).entries()) rows.push({ text: j ? `  ${t}` : t, color: j ? C.dim : C.text })
    }
    return narrowList(term, g, helpTitle(g), [], null, rows)
  }
}

const GUIDE_LIST = { top: 10, bottom: 24 } as const

/** The wide guide's list, a row at a time: each thing's name, and what it does beside it. */
export function guideRows(tab: number): { glyph?: string; color?: number; name?: string; text: string }[] {
  const rows: { glyph?: string; color?: number; name?: string; text: string }[] = []
  for (const e of guideEntries(tab)) {
    wrap(e.text, COLS - 39).forEach((line, i) => rows.push(i ? { text: line } : { glyph: e.glyph, color: e.color, name: e.name, text: line }))
  }
  return rows
}

/**
 * The item guide: a section at a time (potions, scrolls, wands...), each thing with what it does.
 * A phone puts short stats beside the name and keeps longer descriptions together on a page.
 */
function drawGuide(term: Term, g: Game, compact: boolean): void {
  const tab = GUIDE_TABS[g.guideTab]
  if (compact) {
    const rows: NarrowRow[] = guideEntries(g.guideTab).map(e => ({
      glyph: e.glyph, glyphColor: e.color, text: `${e.name} • ${e.summary}`, say: `${e.name}: ${e.text}`, color: 0xffffff,
    }))
    return narrowList(term, g, 'Item guide', [[tab.note, C.dim]], { labels: GUIDE_TABS.map(t => t.label), on: g.guideTab }, rows, true)
  }
  g.menuTaps = null
  drawSheet(term)
  term.fill(0, 1, COLS, 28)
  const title = 'T H E   I T E M   G U I D E'
  center(term, 2, title, C.gold, F.UI | F.GLOW)
  center(term, 3, '─'.repeat(title.length + 4), 0x6b5a3a)
  for (const s of guideTabSpans()) {
    const on = s.tab === g.guideTab
    const label = GUIDE_TABS[s.tab].label
    term.text(s.x0, GUIDE_TABS_ROW, on ? `[${label}]` : ` ${label} `, on ? 0xffffff : C.dim, on ? F.UI | F.GLOW : F.UI)
    term.text(s.x0 + 1, GUIDE_TABS_ROW - 1, String(s.tab + 1), 0x3c6a4a)
  }
  wrap(tab.note, COLS - 8).slice(0, 2).forEach((line, i) => term.text(4, 7 + i, line, 0xb8a27a))
  const rows = guideRows(g.guideTab)
  const room = GUIDE_LIST.bottom - GUIDE_LIST.top + 1
  g.guideScroll = Math.max(0, Math.min(g.guideScroll, rows.length - room))
  rows.slice(g.guideScroll, g.guideScroll + room).forEach((r, i) => {
    const y = GUIDE_LIST.top + i
    if (r.glyph) term.put(3, y, r.glyph, r.color ?? C.text, 0, F.UI)
    if (r.name) term.text(5, y, r.name.slice(0, 31), 0xffffff)
    term.text(38, y, r.text, C.text)
  })
  if (g.guideScroll > 0) term.text(COLS - 4, GUIDE_LIST.top, '▲', 0xffd27a, F.UI)
  if (g.guideScroll + room < rows.length) term.text(COLS - 4, GUIDE_LIST.bottom, '▼', 0xffd27a, F.UI)
  center(term, 28, 'TAB or ←→ section  ·  1-8 jump  ·  ↑↓ scroll  ·  ESC back', C.dim)
}

/** The narrow screens' box on a portrait phone: forty columns, framed by the camera. */
const NARROW = { x0: 20, w: 40 } as const

/** Settings retain single-line choices and broad tap areas on a portrait phone. */
/** When a slot was saved, as a reader says it: Oct 6, 3:14 PM. */
const savedWhen = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/** The title's Saves screen: the slots, one slot's choices, and a yes before anything is replaced. */
export function savesPage(g: Game): { title: string; status: string; paragraphs: string[]; actions: { key: string; label: string }[] } {
  // New game over a living saved run (Game.askRetire): the same screen asks before it is replaced.
  if (g.retireAsk) return {
    title: 'New game',
    status: '',
    paragraphs: [
      `${g.savedSummary ?? 'Your saved run'} is still alive.`,
      WOLF
        ? "A new game takes this one's place, and this one cannot be continued afterwards. To keep a copy first, use Export in Settings or a slot in Saves."
        : "A new hero takes this one's place. The family home, the gold in the bank and a share of the training pass on, as after a death; everything else about this hero is gone. To keep a copy first, use Export in Settings or a slot in Saves.",
    ],
    actions: [{ key: 'confirm', label: WOLF ? 'Yes, start a new game' : 'Yes, start a new hero' }],
  }
  const n = g.slotOpen
  if (!n) return {
    title: 'Saves',
    status: g.slotNotice || `${g.slots.length} slots ${SAVED_HERE}. Export, in Settings, keeps a file.`,
    paragraphs: [],
    actions: g.slots.map((slot, i) => ({ key: `slot:${i + 1}`, label: slot ? `${i + 1}. ${slot.summary}${slot.savedAt ? ` · ${savedWhen(slot.savedAt)}` : ''}` : `${i + 1}. Empty` })),
  }
  const slot = g.slots[n - 1]
  const what = g.savedSummary ? `the run in progress (${g.savedSummary}) and the family record` : 'the family record (no run is under way)'
  if (g.slotConfirm) return {
    title: `Slot ${n}`,
    status: '',
    paragraphs: [g.slotConfirm === 'save' ? `Save ${what} over ${slot?.summary ?? 'this slot'}?` : g.slotConfirm === 'load' ? `Load ${slot?.summary}? It takes the place of ${what} ${SAVED_HERE}.` : `Delete ${slot?.summary}? This cannot be undone.`],
    actions: [{ key: 'confirm', label: g.slotConfirm === 'save' ? 'Yes, save over it' : g.slotConfirm === 'load' ? 'Yes, load it' : 'Yes, delete it' }],
  }
  return {
    title: `Slot ${n}`,
    status: g.slotNotice,
    paragraphs: slot ? [slot.summary, ...(slot.savedAt ? [`Saved ${savedWhen(slot.savedAt)}.`] : [])] : ['Empty.', `Saving here keeps ${what}.`],
    actions: [{ key: 's', label: slot ? 'Save here, over it' : 'Save here' }, ...(slot ? [{ key: 'l', label: 'Load' }, { key: 'd', label: 'Delete' }] : [])],
  }
}

function drawSaves(term: Term, g: Game, compact: boolean): void {
  drawReader(term, g, compact, savesPage(g))
}

function drawSettingsNarrow(term: Term, g: Game): void {
  drawSettingsPage(term, g, true)
}

/** A setting's note sits under its name, past the key, in a green that reads against black (about 9:1). */
const SETTINGS_NOTE_INDENT = 3
const SETTINGS_NOTE_COLOR = 0x8fc3a0

function drawSettingsPage(term: Term, g: Game, compact: boolean): void {
  const x = compact ? 20 : 3, width = compact ? 40 : COLS - 6
  const lines = g.settingsLines(), size = g.settingsPageSize, pages = Math.ceil(lines.length / size)
  g.settingsPage = Math.max(0, Math.min(g.settingsPage, pages - 1))
  term.box(x, 1, width, menuRows(g, compact) - 2, C.ui, `Settings · ${g.settingsPage + 1} of ${pages}`)
  g.settingsTitleRow = 1
  g.settingsTaps = []
  lines.slice(g.settingsPage * size, (g.settingsPage + 1) * size).forEach((line, i) => {
    const y = 4 + i * 3
    const label = `${line.key}) ${line.label}`
    term.text(x + 2, y, label, 0xffffff)
    term.text(x + width - 2 - line.value.length, y, line.value, line.value === 'Off' ? C.dim : C.good)
    // What the setting does, under its name: one line on a wide screen, two on a phone.
    historyWrap(line.note, width - 4 - SETTINGS_NOTE_INDENT).slice(0, compact ? 2 : 1).forEach((text, n) => term.text(x + 2 + SETTINGS_NOTE_INDENT, y + 1 + n, text, SETTINGS_NOTE_COLOR))
    for (let j = -1; j <= 1; j++) g.settingsTaps!.push({ row: y + j, key: line.key })
  })
  const short = compact && g.menuRows < 30
  // Below the last setting, ending above the footer's buttons.
  historyWrap(g.refreshNotice || inheritanceNote(g), width - 4).slice(0, short ? 1 : 3).forEach((line, i) => term.text(x + 2, (short ? 2 : footerTop(g, compact) - 3) + i, line, C.text))
}

/** What the current inheritance rules leave to the next character. */
export function inheritanceNote(g: Game): string {
  const e = g.meta.estate
  if (!e) return ''
  const rule = g.inheritance
  const parts = [rule.gold && e.gold > 0 ? `${e.gold} gold` : '', rule.share && e.xp > 0 ? `${Math.floor(e.xp * rule.share)} experience` : ''].filter(Boolean)
  return e.house
    ? `${e.name}'s heir takes up the house${parts.length ? `, ${parts.join(' and ')}` : ''}.`
    : parts.length ? `${e.name} left your next character ${parts.join(' and ')}.` : `${e.name} left nothing under these rules.`
}

function drawSettings(term: Term, g: Game, compact = false): void {
  if (compact) drawSettingsNarrow(term, g)
  else drawSettingsPage(term, g, false)
}

/**
 * The story pages, as paragraphs: before a first run, what the descent is for and what you carry;
 * after a first death, what passes to the next of your line.
 */
/** One paragraph of a story page, and a few glyphs over it (water, a stair, your weapon...). */
export interface IntroPara {
  text: string
  marks: [string, number][]
}

export function introPage(g: Game): { title: string; paras: IntroPara[] } {
  if (g.introKind === 'legacy') {
    const e = g.meta.estate
    const share = Math.round(g.inheritance.share * 100)
    const heir = heirName(g.p.name)
    return {
      title: 'The house stands',
      paras: [
        { text: `${g.p.name} has fallen in the dark. The house stands, and the line goes on.`, marks: [['◇', 0x8a7a98]] },
        { text: `${heir} takes up the family home in Eridu: the same town, the same shops and their regulars, and everything left on its shelves.`, marks: [['⌂', C.gold]] },
        { text: `${g.inheritance.gold && e?.gold ? `The ${e.gold} gold in the House of Egibi is ${heir}'s now.` : 'Gold banked with the House of Egibi passes to the heir.'} What you carry is lost with you, so bank before a dive.`, marks: [['$', C.gold], ['$', C.gold], ['$', C.gold]] },
        { text: share ? `A share of your training passes on too: ${share}% of your experience (Settings can change it).` : 'Your training does not pass on (Settings can change that).', marks: [['✶', 0x9fc8ff]] },
        { text: 'What you buy for the house, shelves, a bigger pack or the obelisk, stays for every generation.', marks: [['◆', C.gold]] },
      ],
    }
  }
  const cls = CLASSES[g.classChoice]
  const kit = cls.kits[g.kitChoice] ?? cls.kits[0]
  const god = g.meta.gods ? PERSONAL_GODS.find(d => d.id === g.godChoice) : undefined
  // Item names as they read in a sentence: a short sword, a patru dagger.
  const item = (id: string) => { const n = ITEM_BY_ID.get(id)!.name; return n[0].toLowerCase() + n.slice(1) }
  // A launcher comes with its ammunition; a wand is carried alone (the staff-and-wand kit has no ammo).
  const ranged = !kit.ranged ? ''
    : ITEM_BY_ID.get(kit.ranged)!.kind === 'wand' ? `a wand of ${ITEM_BY_ID.get(kit.ranged)!.name}`
    : kit.ammo ? `a ${item(kit.ranged)} with ${kit.ammoQty ?? 20} ${item(kit.ammo)}s`
    : `a ${item(kit.ranged)}`
  const carry = ranged
    ? `a ${item(kit.weapon)}, ${ranged}, a torch and a few supplies`
    : `a ${item(kit.weapon)}, a torch and supplies`
  const who = cls.id === 'asipu' ? 'You go as an āšipu, an exorcist-priest: fewer hit points and one blow, but incantations.' : 'You go as a Warrior, who gains blows and strength with every level.'
  const gear = (id: string): [string, number] => [ITEM_BY_ID.get(id)!.glyph, ITEM_BY_ID.get(id)!.color]
  return {
    title: 'The descent',
    paras: [
      { text: 'Enki, lord of the Abzu, has taken the me, the decrees that make a city a city, down into the sweet water under Eridu.', marks: [['≈', 0x5aa8e8], ['≈', 0x7fc8ff], ['≈', 0x5aa8e8]] },
      { text: 'Go down through ten levels of the underworld and take them back from him.', marks: [['>', 0xffffff]] },
      { text: `${who} You carry ${carry}.`, marks: [gear(kit.weapon), ...(kit.ranged ? [gear(kit.ranged)] : []), ...(cls.id === 'asipu' ? [['✶', 0x9fc8ff] as [string, number]] : [])] },
      ...(god ? [{ text: `${god.name} is your personal god. ${god.gift} Do ${god.name} justice, and pray (p) when you must.`, marks: [['☼', 0xffd27a]] as [string, number][] }] : []),
      { text: 'Gather wealth and experience on the way down. Gold banked with the House of Egibi, and some of what you learn, pass to the next of your line if you fall.', marks: [['$', C.gold], ['⌂', C.gold], ['$', C.gold]] },
    ],
  }
}

/** When the story page began, on the effects clock (its first paragraph decodes from then). */
let introAt = -1
let introShown: string | null = null

/**
 * A story page, a paragraph at a time: the page's name, a few glyphs, the paragraph in the middle
 * of the screen, and a dot for each paragraph. The first settles out of scrambled script; the
 * others arrive with the page turn (a letter morph, main.ts). A key shows the rest at once.
 */
function drawIntro(term: Term, g: Game, now: number, compact = false): void {
  const page = introPage(g)
  const step = Math.min(g.introStep, page.paras.length - 1)
  const para = page.paras[step]
  const id = `${page.title}|${step}`
  if (introShown !== id) {
    introShown = id
    introAt = now
  }
  const short = compact && g.menuRows < 30
  const width = compact ? short ? 36 : 34 : 52
  const mid = (y: number, s: string, color: number, flags: number = F.UI) => term.text(Math.floor((COLS - [...s].length) / 2), y, s, color, flags)
  const top = short ? 1 : compact ? 5 : 6
  const title = [...page.title.toUpperCase()].join(' ')
  mid(top, title, C.gold, F.UI | F.GLOW)
  mid(top + 1, '─'.repeat([...title].length + 4), 0x6b5a3a)
  const t = (now - introAt) / 1000
  // The glyphs over the paragraph, spaced out; water and light breathe a little.
  const marks = para.marks
  const mx = Math.floor((COLS - (marks.length * 2 - 1)) / 2)
  marks.forEach(([ch, color], i) => {
    const lit = g.calm ? 1 : 0.75 + 0.25 * Math.sin(t * 2.2 + i * 1.3)
    const c = (((color >> 16) & 255) * lit) << 16 | (((color >> 8) & 255) * lit) << 8 | ((color & 255) * lit)
    term.put(mx + i * 2, short ? 3 : top + 4, ch, c, 0, F.UI | F.GLOW)
  })
  const all = g.introAll || g.calm || step > 0
  const lines = wrap(para.text, width)
  const y0 = short ? 5 : top + 7
  lines.forEach((line, row) => {
    const chars = [...line]
    const x = Math.floor((COLS - chars.length) / 2)
    const f = all ? 1 : Math.max(0, Math.min(1, (t - 0.3 - row * 0.25) / 0.9))
    chars.forEach((ch, i) => {
      if (ch === ' ') return
      const at = (i / Math.max(1, chars.length)) * 0.7 + hash2(i + row * 97, y0 + row) * 0.15
      if (f >= at + 0.15) term.put(x + i, y0 + row, ch, step === 0 ? 0xffffff : C.text, 0, F.UI)
      else if (f >= at) term.put(x + i, y0 + row, HOMAGE_SCRAMBLE[Math.floor(hash2(i, Math.floor(t * 18) + y0 + row) * HOMAGE_SCRAMBLE.length)], 0x9fe8b0, 0, F.UI)
    })
  })
  // Where you are in the story: a dot for each paragraph, this one lit.
  const dotsY = Math.min(footerTop(g, compact) - 1, y0 + Math.max(lines.length, compact ? 7 : 5) + 2)
  const dots = page.paras.map((_, i) => (i === step ? '●' : '○')).join(' ')
  mid(dotsY, dots, C.dim)
  term.put(Math.floor((COLS - [...dots].length) / 2) + step * 2, dotsY, '●', C.gold, 0, F.UI | F.GLOW)
  if (!compact) {
    const last = step === page.paras.length - 1
    const go = g.introKind === 'legacy' ? 'your heir steps out' : 'begin the descent'
    mid(26, `${last ? `ENTER ${go}` : 'ENTER or → next'}  ·  ← back  ·  TAB skip  ·  ESC ${g.introKind === 'legacy' ? 'the title' : 'your character'}`, C.dim)
  }
}

/** Before the descent, the weapons have plain names; the other game keeps its own names. */
function startingItemName(id: string): string {
  const plain: Record<string, string> = { dagger: 'Dagger', tamarisk: 'Staff', shortbow: 'Bow', wmissile: 'Wand' }
  return (!WOLF && plain[id]) || moodText(ITEM_BY_ID.get(id)!.name, 3)
}

/** Name both weapons so the choice never hides what a new character can use. */
export function kitName(k: KitDef): string {
  const weapon = startingItemName(k.weapon)
  const ranged = k.ranged ? startingItemName(k.ranged) : ''
  return ranged ? `${weapon} and ${ranged[0].toLowerCase()}${ranged.slice(1)}` : weapon
}

/** One short hint about using the selected weapons. */
export function kitGuidance(cls: ClassDef, k: KitDef): string {
  if (WOLF) return 'One weapon up close; the other fires from a distance.'
  const close = cls.id === 'asipu' ? 'Keep spells in reserve' : k.weapon === 'shortsword' ? 'Stronger up close' : 'Dagger up close'
  return `${close}; ${k.ranged === 'sling' ? 'sling fires iron shot' : k.ranged === 'shortbow' ? 'bow fires arrows' : 'the wand fires magic missiles, no ammunition needed'}.`
}

/** The same provisions accompany either pair of weapons. */
export function kitSupplies(cls: ClassDef, k: KitDef): string {
  const item = (id: string) => moodText(ITEM_BY_ID.get(id)!.name, 3).toLowerCase()
  const ammo = k.ammo ? `${k.ammoQty ?? 20} ${item(k.ammo)}${k.ammo === 'ironshot' && !WOLF ? '' : 's'}; ` : ''
  const provisions = WOLF
    ? `${item(cls.armor)}; ${item('torch')}; 3 ${item('ration')}s; ${k.clw} ${item('clw')}; 1 ${item('phase')}`
    : `${item(cls.armor)}; torch; 3 rations; ${k.clw} healing potion${k.clw === 1 ? '' : 's'}; 1 Phase Door`
  return `${ammo}${provisions}; ${k.gold[0]}-${k.gold[1]} ${WOLF ? 'cash' : 'gold'}.`
}

function drawTomb(term: Term, g: Game, compact = false): void {
  const p = g.p
  if (compact) {
    const epitaph = WOLF_EPITAPHS[g.depth] ?? WOLF_EPITAPHS[0] ?? []
    const cause = WOLF ? moodText(epitaph[(p.turns + p.kills) % Math.max(1, epitaph.length)] ?? '', 3) : `Killed ${p.below ? `in the Kigal, level ${p.below} (${kigalFeet(p.below)} ft),` : g.depth ? `at ${g.depth * 50} ft` : 'in Eridu'} by ${p.killedBy || 'the dark'}.`
    return drawReader(term, g, compact, { title: `Here lies ${p.name || 'Nobody'}`, status: `Level ${p.lvl} ${g.classDef.name}`, paragraphs: [cause, `${p.turns} turns · ${p.kills} ${WOLF ? 'people hurt' : 'kills'} · ${WOLF ? `$${p.gold}` : `${p.gold} gold`}`, ...(g.endNotice ? [g.endNotice] : []), ...(g.seed ? [`Seed ${g.seed}`] : [])], actions: [] })
  }
  const art = [
    '            _______________________',
    '           /                       \\',
    '          /           R I P         \\',
    '         /                           \\',
    '        |                             |',
    '        |                             |',
    '        |                             |',
    '        |                             |',
    '        |                             |',
    '        |                             |',
    '        |                             |',
    '        |                             |',
    '        |                             |',
    '       *|    *     *      *     *     |*',
    '  ______)/\\\\_//(\\/(/\\)/\\//\\/|_)_______)_____',
  ]
  const x0 = 17
  art.forEach((l, i) => term.text(x0, 3 + i, l, C.text, F.MAP))
  const lines: [string, number][] = [
    [p.name || '(nobody)', 0xffffff],
    ['the ' + g.classTitle(), C.text],
    [`Level ${p.lvl} ${g.classDef.name}`, C.text],
    [`${p.xp} Exp  ${p.gold} Au`, C.text],
    [`Killed ${p.below ? `in the Kigal, level ${p.below} (${kigalFeet(p.below)} ft)` : g.depth ? `at ${g.depth * 50} ft` : 'in the town'}`, C.text],
    // A long name (Humbaba, Guardian of the Cedars) runs onto a second line rather than lose its end.
    ...wrapLines(`by ${p.killedBy || 'the dark'}.`, 27).map((w): [string, number] => [w, C.bad]),
    [`${p.turns} turns · ${p.kills} kills`, C.dim],
  ]
  // Selfawarewolf: the stone is written from her side, in place of the rank and the tally.
  if (WOLF) {
    const said = WOLF_EPITAPHS[g.depth] ?? WOLF_EPITAPHS[0] ?? []
    const line = said.length ? said[(p.turns + p.kills) % said.length] : ''
    lines.splice(1, 3)
    lines.push(['', C.text])
    for (const w of wrapLines(moodText(line, 3), 27)) lines.push([w, 0xd8c8f0])
  }
  // The stone holds nine lines (rows 7-15).
  lines.slice(0, 9).forEach(([s, c], i) => {
    const w = s.slice(0, 27)
    term.text(x0 + 9 + Math.floor((29 - w.length) / 2), 7 + i, w, c, F.MAP)
  })
  endNoticeLines(term, g, 18)
  center(term, 20, new Date().toDateString(), C.dim)
  if (g.seed) center(term, 22, seedLine(g.seed), C.dim)
  if (WOLF) center(term, 26, 'K  the journal', 0x56705e)
  center(term, 27, g.heirWaiting ? '[ any key: your heir takes up the house  ·  ESC: the title ]' : '[ press any key ]', C.ui)
}

/** A seeded run's seed on its end screen. A browser replays it from the address bar; a downloaded app has none, and shows the seed alone. */
export const seedLine = (seed: string): string => SHELL ? `Seed ${seed}` : `Seed ${seed}  ·  replay it with ?seed=${seed}`

/** When the family record could not be kept (Game.endNotice): two lines on an end screen saying so. */
function endNoticeLines(term: Term, g: Game, y: number): void {
  if (g.endNotice) wrapLines(g.endNotice, 76).slice(0, 2).forEach((line, i) => center(term, y + i, line, C.warn))
}

function drawWon(term: Term, g: Game, compact = false): void {
  const p = g.p
  if (compact) {
    const said = WOLF ? (g.ending === 'release' ? WOLF_ENDINGS.release : WOLF_ENDINGS.confront).map((line, i) => moodText(line, i ? 3 : g.endMood)) : ['You lift the me out of the deep water and carry them home to Eridu.', 'You are the first to come back from the land of no return.']
    return drawReader(term, g, compact, { title: WOLF ? g.ending === 'release' ? 'You let her go' : 'You found them' : 'You have slain Enki', status: '', paragraphs: [...said, `${p.name || 'Nobody'} · ${p.turns} turns · ${p.kills} ${WOLF ? 'people hurt' : 'kills'}`, ...(g.endNotice ? [g.endNotice] : []), ...(!WOLF ? ['The Ganzir has opened in Eridu. Go on, and the descent goes on below the Abzu.'] : [])], actions: [] })
  }
  if (WOLF) {
    // Selfawarewolf's two endings: you fought him, or you let her go.
    const said = g.ending === 'release' ? WOLF_ENDINGS.release : WOLF_ENDINGS.confront
    center(term, 4, g.ending === 'release' ? '·  ·  ·' : '*  *  *', g.ending === 'release' ? 0xd8c8f0 : C.bad, F.MAP | F.GLOW)
    let y = 6
    said.forEach((l, i) => {
      // The first line reads in the mood you ended in; the rest, level.
      for (const w of wrapLines(moodText(l, i === 0 ? g.endMood : 3), 70)) center(term, y++, w, i === 0 ? 0xffffff : C.text, i === 0 ? F.UI | F.GLOW : F.UI)
      y++
    })
    center(term, 22, `${p.name || 'Nobody'} · ${p.turns} turns · ${p.kills} people hurt`, C.dim)
    // One row is free between the tally and the footer: the notice's first sentence fits it.
    if (g.endNotice) center(term, 23, `${g.endNotice.split('. ')[0].replace(/\.$/, '')}.`.slice(0, 78), C.warn)
    center(term, 27, '[ press any key ]', C.ui)
    return
  }
  center(term, 5, '*  *  *', C.gold, F.MAP | F.GLOW)
  center(term, 7, 'You have slain Enki, Lord of the Abzu.', 0xffffff, F.UI | F.GLOW)
  center(term, 9, 'You lift the me out of the deep water and carry them home to Eridu.', C.text)
  center(term, 10, 'You are the first to come back from the land of no return.', C.text)
  center(term, 13, `${p.name || 'Nobody'}, Level ${p.lvl} ${g.classDef.name}`, C.ui)
  center(term, 14, `${p.turns} turns · ${p.kills} kills · ${p.gold} gold`, C.dim)
  if (g.seed) center(term, 16, seedLine(g.seed), C.dim)
  center(term, 19, 'The Ganzir has opened in Eridu: G goes on, below the Abzu.', C.gold)
  // Above the footer's buttons, which start at row 24.
  endNoticeLines(term, g, 21)
}

/** The journal keeps whole entries, even when the terminal has room only for the newest. */
export function journalPage(g: Game): { title: string; intro: string; entries: string[]; empty: string } {
  return {
    title: WOLF_TEXT.journalTitle,
    intro: WOLF_TEXT.journalIntro,
    entries: g.meta.journal ?? [],
    empty: 'No entries yet. Talk to a neighbor or examine something on the street.',
  }
}

/** Word wrap for the end screens. */
function wrapLines(text: string, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > width) {
      out.push(line)
      line = ''
    }
    line = line ? `${line} ${word}` : word.slice(0, width)
  }
  if (line) out.push(line)
  return out
}
