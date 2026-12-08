/**
 * iPhone Duo. The iOS app tells the page where the phone folds (`DuoFoldBridge` in
 * shells/ios/ios/App/App/ShellViewController.swift): `window.DuoFold.state`, and a `duo:fold` event
 * whenever it changes. A browser, and every other phone, never sets it, so nothing here changes
 * their layout.
 *
 * Propped open like a laptop (the fold across the screen), the map takes the half above the fold
 * and everything you tap sits below it. Held like a book (the fold up and down), the map takes the
 * right half and the left holds the stats, the last messages and the pack. Nothing you can tap sits
 * in the crease.
 */

export type DuoPose = 'flat' | 'book' | 'laptop'
export interface DuoRect { x: number; y: number; width: number; height: number }
export interface DuoFoldState {
  pose: DuoPose
  status: 'closed' | 'partiallyOpen' | 'fullyOpen' | 'unknown' | null
  /** Radians. Effects only: layout follows the fold, never the angle. */
  angle: number | null
  /** The crease in CSS pixels, its tap margins included; null while flat or closed. */
  fold: DuoRect | null
}

declare global {
  interface Window { DuoFold?: { state: DuoFoldState } }
}

/** The smallest halves the laptop layout will use: the map above, the status and controls below. */
export const LAPTOP_MIN_ABOVE = 160
export const LAPTOP_MIN_BELOW = 300
/** The narrowest half the book layout will use for the pane or the map. */
export const BOOK_MIN_SIDE = 340

export function foldState(): DuoFoldState | null {
  return typeof window === 'undefined' ? null : window.DuoFold?.state ?? null
}

/**
 * The inner screen is the one showing: the hinge is open, flat or part way. Sideways, iOS reports
 * a right inset as tall as that screen for the clock and status ring in its top corner, which the
 * controls at the foot need not keep clear of.
 */
export function innerScreen(state: DuoFoldState | null): boolean {
  return state?.status === 'fullyOpen' || state?.status === 'partiallyOpen'
}

/** What the layout depends on: the pose and the crease, not the hinge's angle as it moves. */
export function foldKey(state: DuoFoldState | null): string {
  const f = state?.fold
  // Which screen is showing counts too: lying flat and closed both report no crease.
  return state ? `${state.pose}|${f ? [f.x, f.y, f.width, f.height].map(Math.round).join(',') : ''}|${innerScreen(state) ? 'inner' : ''}` : ''
}

/**
 * The two halves of a window folded like a laptop: pixels above the crease, and below it. Null
 * unless the fold runs across the whole window and leaves both halves room enough.
 */
export function laptopSplit(state: DuoFoldState | null, width: number, height: number): { above: number; below: number } | null {
  const f = state?.fold
  if (!state || state.pose !== 'laptop' || !f || f.width < width * 0.8) return null
  const above = Math.round(f.y)
  const below = Math.round(height - f.y - f.height)
  return above >= LAPTOP_MIN_ABOVE && below >= LAPTOP_MIN_BELOW ? { above, below } : null
}

/**
 * A window folded like a book: where the crease starts (the pane's width) and where it ends (the
 * map's half begins). Null unless the fold runs the window's full height and leaves both halves
 * room enough.
 */
export function bookSplit(state: DuoFoldState | null, width: number, height: number): { left: number; right: number } | null {
  const f = state?.fold
  if (!state || state.pose !== 'book' || !f || f.height < height * 0.8) return null
  const left = Math.round(f.x)
  const right = Math.round(f.x + f.width)
  return left >= BOOK_MIN_SIDE && width - right >= BOOK_MIN_SIDE ? { left, right } : null
}

/**
 * The window menus, readers and the title are laid out for: the whole window, or on a folded phone
 * the half they are framed in (below the crease like a laptop, right of it like a book). The page's
 * draw and the phone's framing both ask here, so they count the same rows.
 */
export function menuWindow(width: number, height: number): { width: number; height: number } {
  if (width < height) return { width, height: laptopSplit(foldState(), width, height)?.below ?? height }
  const book = bookSplit(foldState(), width, height)
  return { width: book ? width - book.right : width, height }
}

/** Calls `changed` when the fold moves or the pose changes; a hinge only swinging calls nothing. */
export function watchFold(changed: () => void): void {
  let key = foldKey(foldState())
  window.addEventListener('duo:fold', () => {
    const now = foldKey(foldState())
    if (now === key) return
    key = now
    changed()
  })
}
