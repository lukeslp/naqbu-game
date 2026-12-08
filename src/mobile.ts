/**
 * Touch phones. The 80-column terminal is too small to read at phone width, so in play the
 * camera frames a window of the map that follows the player. A fixed strip at the top carries the
 * newest messages and the vital stats; the bottom holds a movement pad and six actions. One context
 * button floats above the actions when the square you stand on offers something (stairs, items,
 * food when hungry) or while you aim. Every menu, including More, stays in the terminal.
 * Landscape docks the same pad and actions at either side, leaving the map between them.
 * An iPhone Duo propped open like a laptop shows the map above the fold and puts the status strip,
 * the context button, the pad and the actions below it, as it does every menu. Held like a book,
 * the map and every menu take the right half; the left half holds the stats, the last messages and
 * the pack above the pad (src/duo.ts).
 * A desktop can zoom its whole-terminal picture separately.
 */
import './styles/mobile-landscape.css'
import './styles/duo.css'
import { glyphHtml, POTION_GLYPH, SCROLL_GLYPH } from './core/term'
import { ITEM_BY_ID } from './game/data/items'
import { depthLabel } from './game/data/levels'
import { C, FOOD_MAX, HUNGRY, packVerbs, type Game, type PackVerb } from './game/game'
import { MAP_H, MAP_W, MAP_X, MAP_Y, tileAt } from './game/mapgen'
import { T, type Item, type Level } from './game/types'
import { PRAYER_COOLDOWN, SHRINE_GODS } from './game/data/gods'
import { NARROW_MODES, TITLE_NAME_X0, hungerState, statusParts } from './game/view'
import type { TerminalScene } from './render/scene'
import { WOLF } from './game/pack'
import { moodNow } from './game/moodtext'
import { MOOD_COLORS } from './game/packs/wolf/rules'
import { WOLF_TEXT } from './game/packs/wolf/world'
import type { CellRect } from './anim/object-frame'
import { bookSplit, foldState, laptopSplit, menuWindow, innerScreen } from './duo'

const TOUCH = '(pointer: coarse)'
/** Map columns visible in portrait play by default; pinch or More changes it (and it is remembered). */
export const MAP_VIEW_COLS = 34
/** The first trip into the Reed Marsh briefly starts closer, without changing the saved pinch zoom. */
export const FIRST_MARSH_COLS = 28
export const ZOOM_KEY = 'umbral-phone-zoom-v1'
export const ZOOM_MIN = 20
export const ZOOM_MAX = 66
export const ZOOM_STEP = 4
const HOLD_TO_RUN_MS = 320
/** A context button ignores taps this long after it appears or changes, so a tap never lands twice. */
export const CHIP_ARM_MS = 250

/** Terminal menus that Android Back closes with the same Escape command as a keyboard. */
export const SHEET_MODES = ['inv', 'info', 'store', 'spells', 'help', 'history', 'lesson', 'look', 'lookinfo', 'journal', 'encounter', 'more', 'guide', 'settings', 'saves', 'intro', 'name', 'note'] as const
const MAP_MODES = ['play', 'dir', 'stairs', 'look']
const SHARED_READER_MODES = ['history', 'lesson', 'lookinfo', 'journal', 'encounter', 'settings', 'saves', 'intro', 'note', 'more']

export type Pref = 'calm' | 'cues' | 'hints' | 'cleanDisplay'

/** What the page gives the phone layer: keys, game calls, and the settings it owns. */
export interface PhoneHost {
  press: (key: string, shift?: boolean, ctrl?: boolean) => void
  /** Runs a game call, then lets the page handle the events it queued. */
  run: (fn: () => void) => void
  unlock: () => void
  togglePref: (name: Pref) => void
  /** A turning upgrade may need more room than the player's saved map zoom. */
  framedBox?: () => CellRect | null
  /** The first Reed Marsh arrival is framed closer, but never rewrites the player's zoom. */
  firstMarshFocus?: () => boolean
}

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0')
// Selfawarewolf's names read by the mood here too, as on the canvas.
const esc = (s: string) => (WOLF ? moodNow(s) : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!)

// ── Pixel icons ──────────────────────────────────────────────────────────────────────────
// The terminal face has no arrows, so the pad draws its own on the same 7-pixel grid as a letter.
const ICONS: Record<string, string[]> = {
  up: ['...#...', '..###..', '.#.#.#.', '#..#..#', '...#...', '...#...', '...#...'],
  diag: ['...####', '.....##', '....#.#', '...#..#', '..#....', '.#.....', '#......'],
  wait: ['.......', '.......', '.......', '...#...', '.......', '.......', '.......'],
  aim: ['...#...', '...#...', '.......', '##.#.##', '.......', '...#...', '...#...'],
  more: ['.......', '#######', '.......', '#######', '.......', '#######', '.......'],
  pack: ['..###..', '.#...#.', '.#####.', '#.....#', '#.###.#', '#.#.#.#', '.#####.'],
}
/** An icon as crisp SVG squares, turned in quarter steps. */
export function pixelIcon(name: string, quarterTurns = 0): string {
  const rows = ICONS[name]
  let d = ''
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && (d += `M${x} ${y}h1v1h-1z`)))
  const turn = quarterTurns ? ` transform="rotate(${quarterTurns * 90} 3.5 3.5)"` : ''
  return `<svg viewBox="0 0 7 7" aria-hidden="true" focusable="false"><path${turn} fill="currentColor" d="${d}"/></svg>`
}

// ── Pure helpers (tested in tests/lab-phone.test.ts) ─────────────────────────────────────

const channel = (v: number) => {
  const s = v / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}
/** WCAG contrast of a color against black, the background of every phone strip. */
export function contrastOnBlack(c: number): number {
  const L = 0.2126 * channel((c >> 16) & 255) + 0.7152 * channel((c >> 8) & 255) + 0.0722 * channel(c & 255)
  return (L + 0.05) / 0.05
}
const legibleCache = new Map<number, string>()
/** The color, lifted toward white just enough to read at 4.5:1 on black. */
export function legible(c: number): string {
  const hit = legibleCache.get(c)
  if (hit) return hit
  let r = (c >> 16) & 255
  let g = (c >> 8) & 255
  let b = c & 255
  const pack = () => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)
  for (let i = 0; i < 30 && contrastOnBlack(pack()) < 4.6; i++) {
    r += (255 - r) * 0.08
    g += (255 - g) * 0.08
    b += (255 - b) * 0.08
  }
  const out = hex(pack())
  legibleCache.set(c, out)
  return out
}

/** Fewer columns make bigger letters. */
export function zoomed(cols: number, step: -1 | 1): number {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cols + step * ZOOM_STEP))
}

/** Rotation uses the wider map opening without rewriting the player's saved portrait zoom. */
export function landscapeColumns(saved: number, availableWidth: number, shortEdge: number): number {
  const portraitWidth = Math.max(1, shortEdge - 32)
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(saved * Math.max(1, availableWidth) / portraitWidth)))
}

/** A thirty-row page needs sixteen pixels per row plus its margins, even on a square window. */
export function menuRowsForWindow(width: number, height: number): 20 | 30 {
  return width > height || height < 30 * 16 + 32 ? 20 : 30
}

/** Menu rows for the window, or for the half a folded iPhone Duo frames menus in. */
export function menuRowsForFold(width: number, height: number): 20 | 30 {
  const fold = menuWindow(width, height)
  return menuRowsForWindow(fold.width, fold.height)
}

/** Message lines the book pose's pane shows; the strip elsewhere shows two. */
export const BOOK_LOG_LINES = 8

/** A docked control's place on screen; all zeros while it is not laid out. */
export interface Dock { left: number; right: number; bottom: number; width: number; height: number }

/**
 * The room the controls take from the map: in landscape the pad's side, the actions' side and the
 * strip under the pad; in portrait the controls' height. Controls that are hidden (Ambient and the
 * idle show hide them) take none, so the map keeps the whole screen, less `under`: the pixels a
 * caption along the bottom (the idle show's) already covers.
 */
export function mapBands(landscape: boolean, looking: boolean, pad: Dock, acts: Dock, width: number, height: number, controlsHeight: number, under = 0) {
  if (!landscape) return { left: 0, right: 0, foot: Math.max(controlsHeight + 6, under) }
  if (!pad.width || !pad.height) return { left: 0, right: 0, foot: Math.max(8, under) }
  return {
    left: Math.ceil(pad.right + 10),
    right: looking ? 12 : Math.ceil(width - acts.left + 10),
    foot: Math.max(8, height - pad.bottom),
  }
}

/** Where a level was entered; the stairs you arrive on stay quiet until you step off them. */
export interface Arrival { lv: Level; x: number; y: number }

export type Chip =
  | { kind: 'aim'; nearest: boolean }
  | { kind: 'stairs'; key: '>' | '<'; label: string }
  | { kind: 'pickup'; label: string; full: string; glyph: string; color: number }
  | { kind: 'eat'; label: string; letter: string | null }
  | { kind: 'shrine'; label: string }

/** The one context button for this moment, by priority: aiming, stairs, items here, food. */
export function contextChip(g: Game, arrival: Arrival | null): Chip | null {
  if (!g.lv || !g.p) return null
  // Nearest is offered only when there is something you could actually hit.
  if (g.mode === 'dir') return { kind: 'aim', nearest: !!g.nearestTarget() }
  if (g.mode !== 'play' && g.mode !== 'stairs') return null
  const { x, y } = g.p
  const t = tileAt(g.lv, x, y)
  const arrived = !!arrival && arrival.lv === g.lv && arrival.x === x && arrival.y === y
  if ((t === T.DOWN || t === T.UP) && (g.mode === 'stairs' || !arrived)) {
    const down = t === T.DOWN
    const to = g.depth + (down ? 1 : -1)
    const below = g.p?.below ?? 0
    const where = below ? (down ? `Kigal ${below + 1}` : below === 1 ? g.townName() : `Kigal ${below - 1}`) : to === 0 ? g.townName() : depthLabel(to)
    return { kind: 'stairs', key: down ? '>' : '<', label: `${WOLF ? down ? 'Onward' : 'Back' : down ? 'Descend' : 'Climb'} to ${where}` }
  }
  if (g.mode === 'play' && g.hereAction() === 'shrine') {
    const god = SHRINE_GODS.find(sg => sg.id === g.shrineHere()?.god)
    return { kind: 'shrine', label: `Offer at the shrine${god ? ` of ${god.name}` : ''}` }
  }
  const here = g.lv.items.filter(i => i.x === x && i.y === y && i.kind !== 'gold')
  if (here.length === 1) {
    const it = here[0]
    const name = g.itemName(it)
    return { kind: 'pickup', label: 'Pick up', full: `Pick up ${name}`, glyph: ITEM_BY_ID.get(it.id)?.glyph ?? '?', color: g.itemColor(it) }
  }
  if (here.length > 1) return { kind: 'pickup', label: `Pick up ${here.length} items`, full: `Pick up ${here.length} items`, glyph: '&', color: C.text }
  const food = g.p.inv.filter(i => i.kind === 'food')
  if (g.p.food <= HUNGRY && food.length) {
    const need = hungerState(g.p.food)[0].toLowerCase()
    return { kind: 'eat', label: WOLF ? `Meds (${need})` : `Eat (${need})`, letter: food.length === 1 ? g.invLetter(food[0]) : null }
  }
  return null
}

/** A pack item's actions: what it is for first, then Drop. */
export function cardVerbs(it: Item): { verb: PackVerb; label: string }[] {
  return packVerbs(it)
}

/** The letter for Fire: what it would use. } is a launcher (Moria's letter for them), - a wand. */
export function fireGlyph(game: Game): string {
  const r = game.p?.ranged
  if (r) return r.kind === 'wand' ? '-' : '}'
  return game.p?.inv.some(i => i.kind === 'wand') ? '-' : '}'
}

/** Item actions stay visible, but only act when there is something they can use. */
export function itemActions(game: Game): { fire: boolean; read: boolean; quaff: boolean } {
  const inv = game.p?.inv ?? []
  return {
    fire: !!game.p && game.readyToFire(),
    read: inv.some(i => i.kind === 'scroll'),
    quaff: inv.some(i => i.kind === 'potion' || i.kind === 'food'),
  }
}

export function prayerReady(game: Game): boolean {
  return !!(game.meta.gods && game.p?.god && game.p.turns >= (game.p.prayedAt ?? -PRAYER_COOLDOWN) + PRAYER_COOLDOWN)
}

/**
 * Quaff, Read or Cast from a touch button: open the list. Potions and scrolls are always chosen
 * from it; only Cast, with one incantation known (the fire bolt, an attack like Fire), speaks it
 * straight away (game.soleSpell).
 */
export function quickUse(game: Game, press: (k: string) => void, k: 'q' | 'r' | 'c'): void {
  const sole = k === 'c' ? game.soleSpell() : null
  press(k)
  if (sole && game.mode === 'spells') press(sole)
}

// ── The phone layer ──────────────────────────────────────────────────────────────────────

export function mountPortraitControls(ui: HTMLElement, game: Game, scene: TerminalScene, host: PhoneHost) {
  const { press, unlock } = host
  const quick = (k: 'q' | 'r' | 'c') => quickUse(game, press, k)
  const media = matchMedia(TOUCH)
  let viewCols = MAP_VIEW_COLS
  try {
    const saved = Number(localStorage.getItem(ZOOM_KEY))
    if (saved >= ZOOM_MIN && saved <= ZOOM_MAX) viewCols = saved
  } catch {}
  const saveZoom = () => {
    try { localStorage.setItem(ZOOM_KEY, String(viewCols)) } catch {}
  }
  // Pinch on the map to zoom: fewer columns, bigger letters. More has buttons for the same.
  let pinch: { dist: number; cols: number } | null = null
  const span = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
  const canvas = document.getElementById('game') as HTMLCanvasElement
  // Drag the map with one finger to look around it, past the window's edge too. The view comes
  // back to you when you next move. A drag never sends you walking (the tap waits for the lift).
  const DRAG_PX = 12
  /** Where a drag has taken the view, in level cells from the hero, and the hero it belongs to. */
  const pan = { x: 0, y: 0, hx: -1, hy: -1, lv: null as Game['lv'] | null }
  /** Half the columns the phone shows, from the last frame, so a drag stops at the level's edges. */
  let panHalf = MAP_VIEW_COLS / 2
  let drag: { x: number; y: number; panX: number; panY: number; moved: boolean } | null = null
  const cellPixels = () => {
    const o = scene.cellToScreen(40, 15), c = scene.cellToScreen(41, 15), r = scene.cellToScreen(40, 16)
    return { x: Math.max(1, Math.abs(c.x - o.x)), y: Math.max(1, Math.abs(r.y - o.y)) }
  }
  canvas.addEventListener('touchstart', e => {
    drag = null
    if (e.touches.length === 2 && media.matches && game.mode === 'play') pinch = { dist: span(e.touches), cols: viewCols }
    else if (e.touches.length === 1 && media.matches && game.mode === 'play' && game.p) {
      if (pan.lv !== game.lv || pan.hx !== game.p.x || pan.hy !== game.p.y) Object.assign(pan, { x: 0, y: 0, hx: game.p.x, hy: game.p.y, lv: game.lv })
      drag = { x: e.touches[0].clientX, y: e.touches[0].clientY, panX: pan.x, panY: pan.y, moved: false }
    }
  }, { passive: true })
  canvas.addEventListener('touchmove', e => {
    if (drag && e.touches.length === 1 && !pinch) {
      const dx = e.touches[0].clientX - drag.x, dy = e.touches[0].clientY - drag.y
      if (!drag.moved && Math.hypot(dx, dy) <= DRAG_PX) return
      drag.moved = true
      const c = cellPixels()
      // The view's middle can go from half a view in from the level's left edge to half a view in
      // from its right (the window and the phone's frame together); dragging back answers at once.
      const p = game.p, w = game.lv.w, h = game.lv.h
      pan.x = Math.max(panHalf - p.x, Math.min(w - panHalf - p.x, drag.panX - dx / c.x))
      pan.y = Math.max(-p.y, Math.min(h - 1 - p.y, drag.panY - dy / c.y))
      return
    }
    if (!pinch || e.touches.length !== 2) return
    viewCols = Math.round(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, (pinch.cols * pinch.dist) / Math.max(1, span(e.touches)))))
  }, { passive: true })
  canvas.addEventListener('touchend', e => {
    if (!e.touches.length) drag = null
    if (pinch && e.touches.length < 2) {
      pinch = null
      saveZoom()
    }
  })
  canvas.addEventListener('touchcancel', () => { pinch = null; drag = null; saveZoom() })

  /** The gameplay control that opened a terminal menu, to get focus back when it closes. */
  let trigger: HTMLElement | null = null

  // ── Top strip: two message lines (tap for the log) and the vital stats ─────────────────
  const hud = document.createElement('section')
  hud.className = 'm-hud'
  hud.setAttribute('aria-label', 'Status')
  // Not a live region: the game announces messages itself, once, for every layout.
  hud.innerHTML = '<button type="button" class="m-msgs" aria-label="Messages"><span class="m-lines"></span><span class="m-count" aria-hidden="true"></span></button><div class="m-stats"></div>'
  const msgsBtn = hud.querySelector('.m-msgs') as HTMLButtonElement
  const linesEl = hud.querySelector('.m-lines') as HTMLElement
  const countEl = hud.querySelector('.m-count') as HTMLElement
  const statsEl = hud.querySelector('.m-stats') as HTMLElement
  msgsBtn.addEventListener('click', () => {
    unlock()
    trigger = msgsBtn
    press('M')
  })

  // ── Controls: the pad and six actions ──────────────────────────────────────────────────
  const controls = document.createElement('section')
  controls.className = 'm-controls'
  controls.setAttribute('aria-label', 'Controls')
  const pad = document.createElement('div')
  pad.className = 'm-pad'
  pad.setAttribute('role', 'group')
  pad.setAttribute('aria-label', 'Move: tap to step, hold to run')
  const dirs: [string, string, string][] = [
    ['y', pixelIcon('diag', 3), 'Up left'], ['k', pixelIcon('up'), 'Up'], ['u', pixelIcon('diag'), 'Up right'],
    ['h', pixelIcon('up', 3), 'Left'], ['s', pixelIcon('wait'), 'Wait'], ['l', pixelIcon('up', 1), 'Right'],
    ['b', pixelIcon('diag', 2), 'Down left'], ['j', pixelIcon('up', 2), 'Down'], ['n', pixelIcon('diag', 1), 'Down right'],
  ]
  let center: HTMLButtonElement | null = null
  const cancelContacts: (() => void)[] = []
  for (const [k, icon, label] of dirs) {
    const b = document.createElement('button')
    b.type = 'button'
    b.innerHTML = icon
    b.setAttribute('aria-label', label)
    if (k === 's') {
      b.className = 'wait'
      center = b
    }
    // The center is 5: it acts where you stand (stairs, pick up, shrine, fire at the nearest, eat, or
    // wait). While aiming it fires at the nearest monster you could hit, or cancels if there is none.
    const activate = () => press(k === 's' ? (game.mode === 'dir' ? (game.nearestTarget() ? "'" : 'Escape') : '5') : k)
    let timer = 0
    let live = false
    let ran = false
    let lastPointer = -1e9
    const cancel = () => {
      clearTimeout(timer)
      timer = 0
      if (live) lastPointer = performance.now()
      live = false
      b.classList.remove('down')
    }
    cancelContacts.push(cancel)
    b.addEventListener('pointerdown', e => {
      e.preventDefault()
      unlock()
      lastPointer = performance.now()
      live = true
      ran = false
      b.classList.add('down')
      // Touch captures the pointer to this button; release it so sliding off cancels the step.
      try { b.releasePointerCapture(e.pointerId) } catch {}
      if (k === 's') return
      timer = window.setTimeout(() => {
        if (!live) return
        ran = true
        press(k, true)
      }, HOLD_TO_RUN_MS)
    })
    b.addEventListener('pointerup', e => {
      const go = live && !ran
      cancel()
      if (!go) return
      const over = document.elementFromPoint(e.clientX, e.clientY)
      if (over && over !== b && !b.contains(over)) return
      activate()
    })
    b.addEventListener('pointercancel', cancel)
    b.addEventListener('pointerleave', cancel)
    // Keyboards, switch access and screen readers send a click with no pointer before it.
    b.addEventListener('click', e => {
      if (e.detail !== 0 && performance.now() - lastPointer < 700) return
      unlock()
      activate()
    })
    b.addEventListener('contextmenu', e => e.preventDefault())
    pad.append(b)
  }
  const acts = document.createElement('div')
  acts.className = 'm-acts'
  acts.setAttribute('role', 'group')
  acts.setAttribute('aria-label', 'Actions')
  /** Slot 1 belongs to the class: a warrior fires, an āšipu casts. It never changes in play. */
  const first = document.createElement('button')
  const read = document.createElement('button')
  const quaff = document.createElement('button')
  const rest = document.createElement('button')
  const actButton = (b: HTMLButtonElement, glyph: string, label: string, cls = '') => {
    b.type = 'button'
    b.className = cls
    b.setAttribute('aria-label', label)
    b.innerHTML = `<b aria-hidden="true">${glyph.startsWith('<svg') ? glyph : glyphHtml(glyph)}</b><small aria-hidden="true">${esc(label)}</small>`
  }
  const openMore = () => {
    // Opening More drops an aim or a stairs question; nothing is left half-asked.
    if (game.mode === 'dir' || game.mode === 'stairs') press('Escape')
    if (game.mode === 'play') press('more:open')
  }
  const grid: [HTMLButtonElement, string, string, string, () => void][] = [
    // While aiming, Fire (or Cast) becomes Cancel; the pad's center aims at the nearest.
    [first, '}', 'Fire', 'first', () => (game.mode === 'dir' ? press('Escape') : game.p?.cls === 'asipu' ? quick('c') : press('f'))],
    [read, SCROLL_GLYPH, 'Read', '', () => quick('r')],
    [quaff, POTION_GLYPH, WOLF ? 'Take' : 'Quaff', 'quaff', () => quick('q')],
    [rest, 'z', 'Rest', '', () => {
      if (prayerReady(game)) {
        if (game.mode === 'dir') press('Escape')
        press('p')
      } else press('R')
    }],
    [document.createElement('button'), pixelIcon('pack'), 'Pack', '', () => press('i')],
    [document.createElement('button'), pixelIcon('more'), 'More', 'more', openMore],
  ]
  for (const [b, glyph, label, cls, fn] of grid) {
    actButton(b, glyph, label, cls)
    b.addEventListener('click', () => {
      unlock()
      trigger = b
      fn()
    })
    b.addEventListener('contextmenu', e => e.preventDefault())
    acts.append(b)
  }
  let firstAs = ''
  let restAs = ''
  controls.append(pad, acts)
  const lookCursor = document.createElement('div')
  lookCursor.className = 'look-cursor'
  lookCursor.hidden = true
  lookCursor.setAttribute('aria-hidden', 'true')
  ui.append(lookCursor)

  // ── Context button over the map's bottom edge ──────────────────────────────────────────
  const chipEl = document.createElement('div')
  chipEl.className = 'm-chip'
  chipEl.setAttribute('role', 'group')
  chipEl.setAttribute('aria-label', 'Here')
  chipEl.hidden = true
  const chipSay = document.createElement('div')
  chipSay.className = 'sr-only'
  chipSay.setAttribute('aria-live', 'polite')
  let chipId = ''
  let chipAt = 0
  chipEl.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b || performance.now() - chipAt < CHIP_ARM_MS) return
    unlock()
    const chip = contextChip(game, arrival)
    const what = b.dataset.chip
    if (what === 'nearest') press("'")
    else if (what === 'cancel') press('Escape')
    else if (chip?.kind === 'stairs') press(chip.key)
    else if (chip?.kind === 'shrine') press('5')
    else if (chip?.kind === 'pickup') press('g')
    else if (chip?.kind === 'eat') {
      press('E')
      if (chip.letter && game.mode === 'inv') press(chip.letter)
    }
  })

  // The terminal owns visible menus; the same actions remain available to assistive technology.
  const srMenu = document.createElement('section')
  srMenu.className = 'sr-only'
  srMenu.hidden = true
  srMenu.setAttribute('aria-labelledby', 'm-sr-menu-title')
  srMenu.addEventListener('focusin', event => {
    game.menuFocus = (event.target as Element).closest<HTMLButtonElement>('button[data-key]')?.dataset.key ?? null
  })
  srMenu.addEventListener('focusout', event => {
    if (!srMenu.contains(event.relatedTarget as Node | null)) game.menuFocus = null
  })
  let srFor = ''
  let srTrigger: HTMLElement | null = null
  const renderSrMenu = (open: boolean) => {
    const lines = open ? game.menuSay : []
    const actions: NonNullable<Game['menuTaps']> = []
    const keys = new Set<string>()
    for (const action of open ? game.menuTaps ?? [] : []) {
      if (!action.label || keys.has(action.key)) continue
      keys.add(action.key)
      actions.push(action)
    }
    const id = open ? `${game.mode}|${game.menuTitle}|${JSON.stringify(lines)}|${actions.map(t => `${t.key}:${t.label}`).join('|')}` : ''
    if (id === srFor) return
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const activeKey = active && srMenu.contains(active) ? active.dataset.key : null
    const fresh = !srFor && !!id
    const closing = !!srFor && !id
    if (fresh) srTrigger = trigger ?? (active && active !== document.body && !srMenu.contains(active) ? active : null)
    srFor = id
    srMenu.hidden = !open
    const paragraphs = lines.filter(line => line.row === undefined || !actions.some(action => action.row === line.row))
    srMenu.innerHTML = open ? `<h2 id="m-sr-menu-title" tabindex="-1">${esc(game.menuTitle)}</h2>${paragraphs.map(line => `<p>${esc(line.text)}</p>`).join('')}${actions.map(action => `<button type="button" data-key="${esc(action.key)}">${esc(action.label)}</button>`).join('')}` : ''
    if (open) {
      const next = (activeKey ? srMenu.querySelector<HTMLElement>(`[data-key="${CSS.escape(activeKey)}"]`) : null) ?? srMenu.querySelector<HTMLElement>('h2')
      next?.focus({ preventScroll: true })
    }
    if (closing) {
      const back = srTrigger
      srTrigger = null
      if (back?.isConnected && back.offsetParent !== null) back.focus({ preventScroll: true })
    }
  }
  srMenu.addEventListener('click', e => {
    const key = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key
    if (key) { unlock(); press(key) }
  })
  ui.append(hud, chipEl, chipSay, controls, srMenu)

  // ── Android Back closes a terminal menu or cancels aiming ───────────────────────────────
  let backPending = false
  const overlayOpen = () => game.mode === 'dir' || game.mode === 'stairs' || (SHEET_MODES as readonly string[]).includes(game.mode)
  if (history.state?.umbral === 'overlay') history.replaceState(null, '')
  window.addEventListener('popstate', () => {
    if (backPending) {
      backPending = false
      return
    }
    if (overlayOpen()) press('Escape')
  })
  // The Android app asks the page directly (shells/android MainActivity). The page's history
  // cannot be trusted for this there: a step added without a touch, as when Back closes one menu
  // onto another, is skipped by the WebView, and the next Back would set the app aside with a
  // menu still open. True when Back closed something.
  ;(window as unknown as { NaqbuBack?: () => boolean }).NaqbuBack = () => {
    if (!overlayOpen()) return false
    press('Escape')
    return true
  }
  const syncHistory = () => {
    if (!media.matches || backPending) return
    const at = history.state?.umbral === 'overlay'
    const want = overlayOpen()
    if (want && !at) history.pushState({ umbral: 'overlay' }, '')
    else if (!want && at) {
      backPending = true
      history.back()
    }
  }

  // An iPhone Duo folded like a laptop: the half below the crease is a plain black base for the
  // status strip and the controls, so neither the map nor a tap on it reaches past the fold. Made
  // the first time the phone folds, so every other phone's page is as it was.
  let safeTop: HTMLElement | null = null
  const duoParts = () => {
    if (safeTop) return safeTop
    const base = document.createElement('div')
    base.className = 'duo-base'
    base.setAttribute('aria-hidden', 'true')
    ui.prepend(base)
    // Measures the status bar: env(safe-area-inset-top) as its height, which the map clears when it
    // is on top, and env(safe-area-inset-right) as its width (held like a book, the bar's corner).
    safeTop = document.createElement('div')
    safeTop.className = 'duo-safe-top'
    safeTop.setAttribute('aria-hidden', 'true')
    ui.append(safeTop)
    return safeTop
  }

  // Held like a book, the pane lists what the hero wields and carries. A tap opens that item's card
  // in the pack (it never uses the item), so the pane spends no turns. Made on first use.
  let bookPack: HTMLElement | null = null
  let bookPackFor = ''
  const bookPackEl = () => {
    if (bookPack) return bookPack
    bookPack = document.createElement('section')
    bookPack.className = 'm-book-pack'
    bookPack.setAttribute('aria-label', WOLF ? 'Bag' : 'Pack')
    bookPack.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-letter]')
      if (!b || !b.dataset.letter) return
      unlock()
      trigger = b
      if (game.mode === 'dir' || game.mode === 'stairs') press('Escape')
      if (game.mode !== 'play') return
      press('i')
      if ((game.mode as string) !== 'inv') return
      press('?')
      press(b.dataset.letter)
    })
    ui.append(bookPack)
    return bookPack
  }
  const renderBookPack = () => {
    const el = bookPackEl()
    const p = game.p
    if (!p) return
    const line = (it: Item) => `<b aria-hidden="true" style="color:${legible(game.itemColor(it))}">${glyphHtml(ITEM_BY_ID.get(it.id)?.glyph ?? '?')}</b><span>${esc(game.itemName(it))}</span>`
    const worn = [p.weapon, p.armor, p.light, p.ranged].filter((it): it is Item => !!it)
    const id = JSON.stringify([worn.map(it => game.itemName(it)), p.inv.map(it => `${game.invLetter(it)}${game.itemName(it)}`)])
    if (id === bookPackFor) return
    bookPackFor = id
    el.innerHTML =
      (worn.length ? `<h2>In hand and worn</h2>${worn.map(it => `<div class="worn">${line(it)}</div>`).join('')}` : '') +
      `<h2>${WOLF ? 'Bag' : 'Pack'}</h2>` +
      (p.inv.length
        ? p.inv.map(it => `<button type="button" data-letter="${esc(game.invLetter(it))}" aria-label="${esc(`${game.itemName(it)}: open its card`)}"><small aria-hidden="true">${esc(game.invLetter(it))})</small>${line(it)}</button>`).join('')
        : '<div class="worn">Empty</div>')
  }

  // ── Per frame ─────────────────────────────────────────────────────────────────────────
  let arrival: Arrival | null = null
  let lastLv: Level | null = null
  const update = () => {
    const touch = media.matches
    const landscape = touch && innerWidth > innerHeight
    const mode = game.mode
    const looking = mode === 'look'
    const onMap = MAP_MODES.includes(mode) && !!game.lv
    // Kept as the compact-layout marker for the shared renderer and semantic mirrors.
    document.body.classList.toggle('portrait-touch', touch)
    document.body.classList.toggle('landscape-touch', landscape)
    document.body.classList.toggle('looking', looking)
    document.body.classList.toggle('m-ingame', touch && onMap)
    // Laptop pose: the map above the crease, everything you tap below it (menus too).
    const split = touch && !landscape ? laptopSplit(foldState(), innerWidth, innerHeight) : null
    document.body.classList.toggle('duo-laptop', !!split)
    if (split) {
      document.body.style.setProperty('--duo-crease-top', `${split.above}px`)
      document.body.style.setProperty('--duo-crease-end', `${innerHeight - split.below}px`)
    }
    // Book pose: the map and every menu right of the crease; the stats, log and pack left of it.
    const book = touch && landscape ? bookSplit(foldState(), innerWidth, innerHeight) : null
    document.body.classList.toggle('duo-book', !!book)
    // Sideways on the open inner screen, book pose or flat: the actions go to the right edge.
    document.body.classList.toggle('duo-inner-wide', touch && landscape && innerScreen(foldState()))
    if (book) {
      document.body.style.setProperty('--duo-crease-left', `${book.left}px`)
      document.body.style.setProperty('--duo-crease-right', `${book.right}px`)
    }
    /** Where menus, readers and the title are framed: the whole window, or one half of a fold. */
    const edge = book ? 8 + duoParts().offsetWidth : 8
    const menuBand = split ? { top: innerHeight - split.below, bottom: 0 } : book ? { top: 0, bottom: 0, left: book.right + 8, right: edge } : undefined
    const menuWin = menuWindow(innerWidth, innerHeight)
    game.menuRows = menuRowsForFold(innerWidth, innerHeight)
    document.body.classList.remove('m-sheet-open')
    hud.inert = !touch || !onMap || looking
    controls.inert = !touch || !onMap
    if (bookPack) bookPack.inert = !book || !onMap || looking
    lookCursor.hidden = !looking
    if (looking) {
      const col = game.cellX(game.lookX), row = game.cellY(game.lookY)
      const a = scene.cellToScreen(col - 0.5, row - 0.5), b = scene.cellToScreen(col + 0.5, row + 0.5)
      lookCursor.style.left = `${Math.min(a.x, b.x)}px`
      lookCursor.style.top = `${Math.min(a.y, b.y)}px`
      lookCursor.style.width = `${Math.max(6, Math.abs(b.x - a.x))}px`
      lookCursor.style.height = `${Math.max(8, Math.abs(b.y - a.y))}px`
    }
    if (!touch) {
      chipEl.hidden = true
      chipId = ''
      document.body.classList.remove('on-narrow')
      renderSrMenu(false)
      syncHistory()
      return scene.setFrame(null)
    }
    // The stairs you arrive on do not ask again until you have stepped off them.
    if (game.lv && game.lv !== lastLv) {
      lastLv = game.lv
      arrival = { lv: game.lv, x: game.p.x, y: game.p.y }
    }
    if (arrival && game.p && (arrival.x !== game.p.x || arrival.y !== game.p.y)) arrival = null
    const narrow = !onMap && mode !== 'title'
    document.body.classList.toggle('on-narrow', narrow)
    chipEl.style.setProperty('--chip-bottom', `${controls.offsetHeight + 10}px`)
    if (onMap) {
      if (!looking) renderHud(book ? BOOK_LOG_LINES : 2)
      renderControls()
      if (book && !looking) renderBookPack()
    }
    const caption = document.querySelector('.attract-label')?.getBoundingClientRect()
    const under = caption?.height ? innerHeight - caption.top : 0
    const padBox = pad.getBoundingClientRect(), actsBox = acts.getBoundingClientRect()
    const bands = mapBands(landscape, looking, padBox, actsBox, innerWidth, innerHeight, controls.offsetHeight, under)
    // Folded like a laptop, the map ends where the crease begins; the status strip moves below it.
    // Folded like a book, the map takes the half right of the crease, above the actions.
    const sideBand = book ? { left: book.right + 8, right: edge } : { left: bands.left, right: bands.right }
    const foot = split ? innerHeight - split.above : book ? Math.max(8, actsBox.height ? innerHeight - actsBox.top + 8 : 8, under) : bands.foot
    const mapTop = split || book ? duoParts().offsetHeight : hud.offsetHeight
    // The context button sits between the crease (or the pad) and the actions.
    const chipRight = book && actsBox.width ? Math.ceil(innerWidth - actsBox.left + 10) : sideBand.right
    chipEl.style.setProperty('--landscape-map-left', `${sideBand.left}px`)
    chipEl.style.setProperty('--landscape-map-right', `${chipRight}px`)
    if (book && bookPack) {
      bookPack.style.top = `${hud.getBoundingClientRect().bottom + 4}px`
      bookPack.style.bottom = `${padBox.height ? innerHeight - padBox.top + 10 : 10}px`
    }
    renderSrMenu(narrow && NARROW_MODES.has(mode) && !SHARED_READER_MODES.includes(mode))
    if (narrow) {
      // Landscape readers use fewer rows and more pages so their text stays readable.
      const rowPixels = Math.max(1, Math.min((menuWin.width - 32) * scene.cellH / (42 * scene.cellW), (menuWin.height - 32) / game.menuRows))
      game.menuTargetRows = Math.max(3, Math.ceil(48 / rowPixels))
      scene.setFrame({ x0: 19, y0: 0, x1: 61, y1: game.menuRows }, menuBand)
    } else if (looking) {
      // Look's description and navigation are terminal rows; only the cursor pad stays below.
      const cx = Math.max(MAP_X + 20, Math.min(60, game.cellX(game.lookX)))
      scene.setFrame({ x0: cx - 21, y0: 0, x1: cx + 21, y1: 30 }, { top: 0, bottom: foot, ...sideBand })
    } else if (onMap) {
      // The opening focus is only a frame: pinch zoom and its saved portrait value stay untouched.
      const openingCols = host.firstMarshFocus?.() ? Math.min(viewCols, FIRST_MARSH_COLS) : viewCols
      const cols = landscape ? landscapeColumns(openingCols, innerWidth - sideBand.left - sideBand.right, innerHeight) : openingCols
      const half = cols / 2
      panHalf = half
      // A drag holds the view where it was put until the hero moves or the level changes.
      if (pan.lv !== game.lv || pan.hx !== game.p.x || pan.hy !== game.p.y) Object.assign(pan, { x: 0, y: 0, hx: game.p.x, hy: game.p.y, lv: game.lv })
      const lx = Math.max(0, Math.min(game.lv.w - 1, game.p.x + pan.x))
      const ly = Math.max(0, Math.min(game.lv.h - 1, game.p.y + pan.y))
      if (pan.x || pan.y) game.showAround(lx, ly, Math.min(half, MAP_W / 2) - 0.5, 4)
      const cx = Math.max(MAP_X + half, Math.min(80 - half, game.cellX(lx)))
      const band = { top: mapTop, bottom: foot, ...sideBand }, row = game.cellY(ly)
      let box = host.framedBox?.()
      const tipHits = game.mode === 'play' && game.tutorialVisible && game.pendingTip
        ? (game.menuTaps ?? []).filter(hit => (hit.key === 'tip:read' || hit.key === 'tip:skip') && hit.x0 !== undefined && hit.x1 !== undefined)
        : []
      if (tipHits.length) {
        // Keep the invitation's title and both drawn controls inside the current view.
        // This temporary fit leaves the player's saved map zoom alone.
        const tipBox = {
          x0: Math.min(...tipHits.map(hit => hit.x0!)), x1: Math.max(...tipHits.map(hit => hit.x1!)),
          y0: Math.min(...tipHits.map(hit => hit.row)) - 1, y1: Math.max(...tipHits.map(hit => hit.row)) + 1,
        }
        box = box ? {
          x0: Math.min(box.x0, tipBox.x0), x1: Math.max(box.x1, tipBox.x1),
          y0: Math.min(box.y0, tipBox.y0), y1: Math.max(box.y1, tipBox.y1),
        } : tipBox
      }
      if (box) scene.setFrame({
        x0: Math.min(cx - half, box.x0 - 1), x1: Math.max(cx + half, box.x1 + 1),
        y0: Math.min(row - 1, box.y0 - 1), y1: Math.max(row + 2, box.y1 + 1),
      }, band)
      else scene.setFrame({ x0: cx - half, y0: MAP_Y, x1: cx + half, y1: MAP_Y + MAP_H }, band, { centerRow: row + 0.5, minRow: MAP_Y, maxRow: MAP_Y + MAP_H })
    } else if (mode === 'title') {
      // Naqbu's wedge-lettered name (and its shadow) is wider than the 50 columns the title page
      // otherwise frames, so the frame widens just enough to hold the whole name.
      scene.setFrame(WOLF ? { x0: 15, y0: 0, x1: 65, y1: game.menuRows } : { x0: TITLE_NAME_X0, y0: 0, x1: 80 - TITLE_NAME_X0, y1: game.menuRows }, menuBand)
    } else scene.setFrame(null)
    // The contextual gameplay action remains beside the movement pad, never on a menu page.
    renderChip(onMap && mode !== 'dir' && !looking)
    if (onMap && trigger?.isConnected && trigger.offsetParent !== null) {
      if (document.activeElement === document.body || document.activeElement === canvas) trigger.focus({ preventScroll: true })
      trigger = null
    }
    syncHistory()
  }

  const renderControls = () => {
    const looking = game.mode === 'look'
    pad.setAttribute('aria-label', looking ? 'Move the Look cursor' : 'Move: tap to step, hold to run')
    const asipu = game.p?.cls === 'asipu'
    const available = itemActions(game)
    first.disabled = game.mode !== 'dir' && !asipu && !available.fire
    read.disabled = !available.read
    quaff.disabled = !available.quaff
    const prayer = prayerReady(game)
    const restLabel = prayer ? 'Pray' : 'Rest'
    if (restAs !== restLabel) {
      restAs = restLabel
      actButton(rest, prayer ? '☼' : 'z', restLabel)
    }
    // Fire shows the letter of what it would use: } for a launcher, - for a wand.
    const glyph = asipu ? '✶' : fireGlyph(game)
    const want = game.mode === 'dir' ? 'cancel' : asipu ? 'cast' : `fire${glyph}`
    if (want !== firstAs) {
      firstAs = want
      if (want === 'cancel') actButton(first, '×', 'Cancel', 'first')
      else actButton(first, glyph, asipu ? (WOLF ? 'Say' : 'Cast') : 'Fire', 'first')
    }
    // The center shows what it will do, as 5 would do it here.
    const aiming = game.mode === 'dir'
    const target = aiming && !!game.nearestTarget()
    const here = !aiming && game.lv && game.p && (game.mode === 'play' || game.mode === 'stairs') ? game.hereAction() : 'wait'
    let icon = pixelIcon('wait')
    let label = 'Wait'
    if (looking) [icon, label] = ['<b>?</b>', 'Details']
    else if (aiming) [icon, label] = target ? [pixelIcon('aim'), 'Nearest'] : ['<b>×</b>', 'Cancel']
    else if (here === 'shop') [icon, label] = ['<b>⌂</b>', 'Enter shop']
    else if (here === 'descend' || here === 'ascend') [icon, label] = [`<b>${here === 'descend' ? '&gt;' : '&lt;'}</b>`, here === 'descend' ? `${WOLF ? 'Onward' : 'Descend'} to ${game.p?.below ? `Kigal ${game.p.below + 1}` : depthLabel(game.depth + 1)}` : `${WOLF ? 'Back' : 'Climb'} to ${game.p?.below ? game.p.below === 1 ? game.townName() : `Kigal ${game.p.below - 1}` : game.depth === 1 ? game.townName() : depthLabel(game.depth - 1)}`]
    else if (here === 'pickup') {
      const items = game.lv.items.filter(i => i.x === game.p.x && i.y === game.p.y && i.kind !== 'gold')
      const it = items[0]
      icon = items.length > 1 ? '<b>&amp;</b>' : `<b style="color:${legible(game.itemColor(it))}">${glyphHtml(ITEM_BY_ID.get(it.id)?.glyph ?? '?')}</b>`
      label = items.length > 1 ? `Pick up ${items.length} items` : `Pick up ${game.itemName(it)}`
    } else if (here === 'shrine') [icon, label] = ['<b>_</b>', 'Offer at the shrine']
    else if (here === 'fire') [icon, label] = [pixelIcon('aim'), 'Fire at the nearest']
    else if (here === 'eat') [icon, label] = [`<b>${glyphHtml(ITEM_BY_ID.get('ration')!.glyph)}</b>`, WOLF ? 'Take your meds' : 'Eat']
    const centerAs = `${icon}|${label}`
    if (center && center.dataset.aim !== centerAs) {
      center.dataset.aim = centerAs
      center.innerHTML = icon
      center.setAttribute('aria-label', label)
      center.classList.toggle('acts', label !== 'Wait')
      // Screen readers hear the new offer once (aiming is announced by the pad).
      if (!aiming && !looking && label !== 'Wait') chipSay.textContent = `${label}: the center button.`
    }
    controls.classList.toggle('aiming', aiming)
  }

  const renderChip = (show: boolean) => {
    const chip = show ? contextChip(game, arrival) : null
    const id = chip ? JSON.stringify(chip) : ''
    if (id === chipId) return
    chipId = id
    chipAt = performance.now()
    chipEl.hidden = !chip
    chipEl.dataset.kind = chip?.kind ?? ''
    if (!chip) {
      chipEl.innerHTML = ''
      return
    }
    const btn = (what: string, glyph: string, label: string, aria = label, color = '') =>
      `<button type="button" data-chip="${what}" aria-label="${esc(aria)}"><b aria-hidden="true"${color ? ` style="color:${color}"` : ''}>${glyph.startsWith('<svg') ? glyph : glyphHtml(glyph)}</b><span aria-hidden="true">${esc(label)}</span></button>`
    if (chip.kind === 'aim') chipEl.innerHTML = (chip.nearest ? btn('nearest', pixelIcon('aim'), 'Nearest') : '') + btn('cancel', '×', 'Cancel')
    else if (chip.kind === 'stairs') chipEl.innerHTML = btn('go', chip.key, chip.label)
    else if (chip.kind === 'shrine') chipEl.innerHTML = btn('go', '_', chip.label)
    else if (chip.kind === 'pickup') chipEl.innerHTML = btn('go', chip.glyph, chip.label, chip.full, legible(chip.color))
    else chipEl.innerHTML = btn('go', ITEM_BY_ID.get('ration')!.glyph, chip.label)
    // Screen readers hear the offer once, when it appears (aiming is announced by the pad).
    if (chip.kind !== 'aim') chipSay.textContent = `${chip.kind === 'pickup' ? chip.full : chip.label}: button above the actions.`
  }

  // ── Status strip ──────────────────────────────────────────────────────────────────────
  let lastHud = ''
  const renderHud = (count = 2) => {
    const p = game.p
    const fresh = game.msgs.slice(game.msgMark)
    // The strip shows the newest two; the book pose's pane keeps the last several, older ones dim.
    let shown = count > 2
      ? game.msgs.slice(-count).map((m, i, all) => ({ text: m.text, color: i >= all.length - fresh.length ? legible(m.color) : '#8a9e90' }))
      : (fresh.length ? fresh : game.msgs).slice(-2).map(m => ({ text: m.text, color: fresh.length ? legible(m.color) : '#8a9e90' }))
    // Nearest is named only when its button is there (something in reach to hit).
    if (game.mode === 'dir') shown = [...shown.slice(-(count - 1)), { text: `Aim: tap a direction${game.nearestTarget() ? ', or Nearest' : ''}. Cancel stops aiming.`, color: '#ffffff' }]
    const hidden = Math.max(0, fresh.length - (game.mode === 'dir' ? count - 1 : count))
    const ratio = Math.max(0, p.hp / p.mhp)
    const hpCol = ratio < 0.3 ? '#ff6b5e' : ratio < 0.6 ? '#ffc861' : '#7fe0a0'
    const r = p.ranged
    const rng = r ? (r.kind === 'wand' ? `${r.charges} chg` : `${ITEM_BY_ID.get(r.id)!.glyph}${game.ammoFor(r)?.qty ?? 0}`) : ''
    const status = statusParts(game).map(([s, c]) => `<span style="color:${legible(c)}">${esc(s)}</span>`).join('')
    const lines = shown.map((m, i) => `<span class="m-line${i === shown.length - 1 ? ' newest' : ''}" style="color:${m.color}">${esc(m.text)}</span>`).join('')
    // Food is a striped bar, so it never reads as a second health bar; the word joins the status once you are hungry.
    const [, fedCol] = hungerState(p.food)
    // Selfawarewolf: the clock is the medication, and the mood stands beside it in its color.
    const mood = WOLF ? `<span style="color:${legible(MOOD_COLORS[game.moodLv() - 1])}">${WOLF_TEXT.moods[game.moodLv() - 1]}</span>` : ''
    const food = `${mood}<span class="food" aria-hidden="true"><small>${WOLF ? 'meds' : 'food'}</small><span><i style="width:${Math.round(Math.max(0, Math.min(1, p.food / FOOD_MAX)) * 100)}%;color:${legible(fedCol === C.ui ? 0xc8a070 : fedCol)}"></i></span></span>`
    const stats =
      `<span>LV ${p.lvl}</span><span class="hp" aria-hidden="true"><i style="width:${Math.round(ratio * 100)}%;background:${hpCol}"></i></span>` +
      `<span style="color:${hpCol}">${p.hp}/${p.mhp}</span>${food}${p.cls === 'asipu' ? `<span style="color:#9fc8ff">SP ${p.sp ?? 0}/${p.msp ?? 0}</span>` : ''}<span>${game.placeLabel()}</span><span class="gold">$${p.gold}</span>` +
      (rng ? `<span>${esc(rng)}</span>` : '') + status
    const html = lines + '\u0000' + (hidden ? `+${hidden}` : '') + '\u0000' + stats
    if (html === lastHud) return
    lastHud = html
    linesEl.innerHTML = lines
    countEl.textContent = hidden ? `≡ +${hidden}` : '≡'
    statsEl.innerHTML = stats
  }

  return {
    update,
    /** More and the map's pinch gesture change the same saved phone zoom. */
    zoom: (step: -1 | 1) => { viewCols = zoomed(viewCols, step); saveZoom() },
    cancelGestures: () => {
      pinch = null
      drag = null
      for (const cancel of cancelContacts) cancel()
    },
    /** True while two fingers are on the map, so the game does not treat it as a tap. */
    pinching: () => pinch !== null,
    /** True while one finger drags the map, so the camera follows it at once. */
    dragging: () => !!drag?.moved,
  }
}
