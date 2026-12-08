import type { Game, Mode, Presentation } from './game/game'
import { rectCenter, unionRect, type MorphEase, type MorphRect, type MorphStyle } from './render/morph'

/** Reading and choosing happen on a still tablet, in either layout. */
const TABLETS = new Set<string>(['store', 'inv', 'info', 'spells', 'guide', 'history', 'lesson', 'help', 'settings', 'saves', 'lookinfo', 'journal', 'encounter', 'more', 'name', 'note'])

export const isTablet = (mode: string): boolean => TABLETS.has(mode)

/**
 * The menus that pop up over play: the pack and its choosers, an item's About, the spell list, a
 * shop, help, and a phone's More. They come and go as a box does, in place, whether or not the
 * map still shows around them. A phone clears the map for its menus, since they fill its screen;
 * only the letters that actually change fade, without moving the rest of the screen.
 */
const POPUPS = new Set<string>(['store', 'inv', 'info', 'spells', 'help', 'more'])

export interface MenuMorph {
  /** Navigation purpose, kept separate from its style for the lab's overrides. */
  kind?: 'open' | 'close' | 'swap' | 'screen' | 'page'
  seconds: number
  style: MorphStyle
  ease: MorphEase
  /** Eligible region and timing bounds; null allows the frame. The renderer filters unchanged cells. */
  rect?: MorphRect | null
  /** The cells that change with it: the box and its buttons. */
  cells?: MorphRect[] | null
  /** Where radial styles start; null starts from the hero. */
  center?: [number, number] | null
}

/**
 * How reading screens come and go, in the lab's letter morphs; none of them sweeps across the
 * screen. Frequent menus fade quickly in their own cells; reading screens get a slightly longer
 * fade, and a tab or page changes faster still. Unchanged letters stay put. The idle title's demo and
 * the return from it keep a split-flap (SPLIT_FLAP). The next input finishes a transition and
 * still acts.
 */
export const MENU_MORPH: Record<'open' | 'close' | 'swap' | 'screen' | 'page', { seconds: number; style: MorphStyle; ease: MorphEase }> = {
  open: { seconds: 0.2, style: 'crossfade', ease: 'smooth' },
  close: { seconds: 0.16, style: 'crossfade', ease: 'smooth' },
  swap: { seconds: 0.16, style: 'crossfade', ease: 'smooth' },
  screen: { seconds: 0.24, style: 'crossfade', ease: 'smooth' },
  page: { seconds: 0.14, style: 'crossfade', ease: 'smooth' },
}
export const SPLIT_FLAP = { seconds: 0.32, style: 'flip', ease: 'smooth' } as const

/** The upgrade frame near the hero: it morphs in out of the map under it, and back, inside its own edges. */
export const FRAME_MORPH: Record<'open' | 'close', { seconds: number; style: MorphStyle; ease: MorphEase }> = {
  open: { seconds: 0.7, style: 'zoom', ease: 'smooth' },
  close: { seconds: 0.6, style: 'zoom', ease: 'smooth' },
}

export interface MenuSnapshot {
  mode: Mode
  page: string
  /** The viewed object, so enchanting it in place does not count as opening another item. */
  item?: Game['infoItem']
  /** The screen's box as drawn, and whether it stands over the live map. */
  box?: MorphRect | null
  overMap?: boolean
  /** An over-the-map menu's own boxes: its box and buttons. */
  parts?: MorphRect[]
}

/** Only deliberate navigation changes a page; buying, typing and selecting do not. */
export function menuSnapshot(g: Game): MenuSnapshot {
  let page: unknown[] = []
  switch (g.mode) {
    case 'store': page = [g.storeSell, g.menuScroll]; break
    case 'inv': page = [g.invTab, g.invPurpose, g.menuScroll]; break
    case 'spells': page = [g.menuScroll]; break
    case 'guide': page = [g.guideTab, g.guideScroll, g.menuScroll]; break
    case 'history': page = [g.historyTopic, g.historyScroll, g.menuScroll]; break
    case 'encounter': page = [g.encounterId, g.encounterReply, g.menuScroll]; break
    case 'name': page = [g.nameStep]; break
    case 'intro': page = [g.introStep]; break
    case 'journal': case 'lookinfo': case 'more': case 'note': page = [g.menuScroll]; break
    case 'lesson': page = [g.lessonTopic, g.lessonStep, g.menuScroll]; break
    case 'help': page = [g.helpPage, g.menuScroll]; break
    case 'settings': page = [g.settingsPage]; break
    case 'saves': page = [g.slotOpen, g.slotConfirm, g.retireAsk]; break
    case 'dead': case 'won': page = [g.menuScroll]; break
  }
  return { mode: g.mode, page: JSON.stringify(page), item: g.mode === 'info' ? g.infoItem : undefined, box: g.menuBox, overMap: g.menuOverMap, parts: g.menuParts }
}

/**
 * The transition between two drawn screens, or null to cut. A box over the map (the pack, Quaff,
 * a shop on a wide screen) changes only inside its own edges, centered on itself, while the place
 * around it stays as it is. The same menus on a phone, and reading screens such as the log,
 * guide, Settings and saves, fade only their changed letters. No menu shatters, flies or zooms.
 * Quiet settings show the destination at once.
 */
export function menuTransition(from: MenuSnapshot, to: MenuSnapshot, quiet = false): MenuMorph | null {
  if (quiet || from.mode === 'name' && (to.mode === 'intro' || to.mode === 'play')) return null
  if (from.mode === to.mode && (to.mode === 'dead' || to.mode === 'won') && from.page !== to.page) return { ...MENU_MORPH.page, kind: 'page' }
  const before = isTablet(from.mode), after = isTablet(to.mode)
  const kind = from.mode !== to.mode
    ? after ? before ? 'swap' : 'open' : before ? 'close' : null
    : after && (from.page !== to.page || from.item !== to.item) ? 'page' : null
  if (!kind) return null
  const fromBox = before && from.overMap ? from.box ?? null : null
  const toBox = after && to.overMap ? to.box ?? null : null
  const rect = kind === 'open' ? toBox
    : kind === 'close' ? fromBox
    : fromBox && toBox ? unionRect(fromBox, toBox) : null
  const parts = (s: MenuSnapshot, box: MorphRect | null) => (box ? s.parts?.length ? s.parts : [box] : [])
  const cells = rect ? [...(kind === 'open' ? [] : parts(from, fromBox)), ...(kind === 'close' ? [] : parts(to, toBox))] : null
  // A popup with no map left around it (a phone's) still moves as a box does, about its own middle.
  const popup = kind !== 'page' && !rect && (kind === 'open' || POPUPS.has(from.mode)) && (kind === 'close' || POPUPS.has(to.mode))
  // Arriving, a screen grows from its own middle (its box's, or the screen's); leaving, it goes back to the hero.
  const center: [number, number] | null = rect ? rectCenter(rect)
    : kind === 'close' ? popup && from.box ? rectCenter(from.box) : null
    : to.box ? rectCenter(to.box) : [39.5, 14.5]
  const purpose = kind === 'page' || rect || popup ? kind : 'screen'
  return { ...MENU_MORPH[purpose], kind: purpose, rect, cells, center }
}

/**
 * A reading screen keeps the depth's look (its era, colors and the boss behind the glass) but
 * starts nothing new: no embers, loot sparkles or recording lights while the text is up.
 */
export function menuPresentation(mode: string, map: Presentation): Presentation {
  return isTablet(mode) ? { ...map, embers: [], loot: [], eyes: [] } : map
}
