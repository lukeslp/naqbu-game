import { describe, expect, it } from 'vitest'
import { bookSplit, foldKey, innerScreen, laptopSplit, type DuoFoldState } from '../src/duo'

// The iPhone Duo's inner display in CSS pixels, and a crease across it about halfway down.
const W = 669, H = 951
const laptop: DuoFoldState = { pose: 'laptop', status: 'partiallyOpen', angle: 1.9, fold: { x: 0, y: 455, width: W, height: 40 } }

describe('iPhone Duo fold', () => {
  it('splits a window folded like a laptop into the halves above and below the crease', () => {
    expect(laptopSplit(laptop, W, H)).toEqual({ above: 455, below: 456 })
  })

  it('leaves every other pose, and a phone without a fold, as it was', () => {
    expect(laptopSplit(null, W, H)).toBeNull()
    expect(laptopSplit({ ...laptop, pose: 'flat', fold: null }, W, H)).toBeNull()
    expect(laptopSplit({ ...laptop, pose: 'book', fold: { x: 455, y: 0, width: 40, height: W } }, H, W)).toBeNull()
  })

  it('refuses a crease that leaves too little room on either side or does not cross the window', () => {
    expect(laptopSplit({ ...laptop, fold: { x: 0, y: 120, width: W, height: 40 } }, W, H)).toBeNull()
    expect(laptopSplit({ ...laptop, fold: { x: 0, y: 700, width: W, height: 40 } }, W, H)).toBeNull()
    expect(laptopSplit({ ...laptop, fold: { x: 0, y: 455, width: 300, height: 40 } }, W, H)).toBeNull()
  })

  it('changes its layout key with the crease, not with the hinge swinging', () => {
    expect(foldKey({ ...laptop, angle: 2.4 })).toBe(foldKey(laptop))
    expect(foldKey({ ...laptop, status: 'fullyOpen', pose: 'flat', fold: null })).not.toBe(foldKey(laptop))
    expect(foldKey(null)).toBe('')
  })

  it('knows the open inner screen from the closed front one, and re-lays out when it changes', () => {
    const flat: DuoFoldState = { pose: 'flat', status: 'fullyOpen', angle: 3.1, fold: null }
    const closed: DuoFoldState = { pose: 'flat', status: 'closed', angle: 0, fold: null }
    expect(innerScreen(flat)).toBe(true)
    expect(innerScreen(laptop)).toBe(true)
    expect(innerScreen(closed)).toBe(false)
    expect(innerScreen({ ...flat, status: null })).toBe(false)
    expect(innerScreen(null)).toBe(false)
    // Lying flat and closed both report no crease; the layout still has to follow the screen.
    expect(foldKey(flat)).not.toBe(foldKey(closed))
    expect(foldKey({ ...flat, status: null })).toBe(foldKey(closed))
  })
})

describe('iPhone Duo held like a book', () => {
  const book: DuoFoldState = { pose: 'book', status: 'partiallyOpen', angle: 2.2, fold: { x: 455.5, y: 0, width: 40, height: 669 } }
  it('splits the window at the crease: the pane left of it, the map right of it', () => {
    expect(bookSplit(book, 951, 669)).toEqual({ left: 456, right: 496 })
  })
  it('refuses a laptop fold, a short crease or a half too narrow for the pane or the map', () => {
    expect(bookSplit(laptop, 951, 669)).toBeNull()
    expect(bookSplit({ ...book, fold: { x: 455, y: 0, width: 40, height: 300 } }, 951, 669)).toBeNull()
    expect(bookSplit({ ...book, fold: { x: 200, y: 0, width: 40, height: 669 } }, 951, 669)).toBeNull()
    expect(bookSplit({ ...book, fold: { x: 700, y: 0, width: 40, height: 669 } }, 951, 669)).toBeNull()
  })
})
