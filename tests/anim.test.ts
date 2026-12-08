import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { COLS, F, ROWS, Term, glyphIndex, MSG_ROWS } from '../src/core/term'
import { FxLayer, mutable, type CellFx } from '../src/anim/layer'
import { parseFrames, playFrames } from '../src/anim/frames'
import { decodeText } from '../src/anim/decode'
import { ringFx, swirlFx } from '../src/anim/spells'
import { RAMPS, rasterize, shapePoints } from '../src/anim/shapes'
import { matchCells } from '../src/render/morph'
import { FlashBudget } from '../src/render/flash'
import { formSheet } from '../src/anim/sheet'

/** A room: walls round the edge, floor inside, a monster, an item and the player in it. */
function room(): Term {
  const t = new Term()
  t.clear()
  for (let y = 4; y < 20; y++) {
    for (let x = 20; x < 60; x++) {
      const wall = y === 4 || y === 19 || x === 20 || x === 59
      t.put(x, y, wall ? '#' : '.', wall ? 0x888888 : 0x556655, wall ? 1 : 0, F.MAP)
    }
  }
  t.put(40, 12, '@', 0xffffff, 3, F.MAP)
  t.put(42, 12, 'g', 0x44ff44, 2.5, F.MAP)
  t.put(38, 12, '!', 0xff44ff, 1.5, F.MAP)
  return t
}
const at = (x: number, y: number) => y * COLS + x
const snapshot = (t: Term) => ({ glyph: t.glyph.slice(), color: t.color.slice() })

describe('letter morph matching', () => {
  it('keeps letters that did not move, matches the same character first, fades in the rest', () => {
    const N = COLS * ROWS
    const old = new Float32Array(N)
    const next = new Float32Array(N)
    const A = glyphIndex('A')
    const B = glyphIndex('B')
    old[at(5, 5)] = A // stays
    next[at(5, 5)] = A
    old[at(10, 10)] = B // moves to (30, 10)
    next[at(30, 10)] = B
    old[at(0, 0)] = A // the only letter left for 'C' or 'D'
    next[at(70, 20)] = glyphIndex('C')
    next[at(71, 20)] = glyphIndex('D')
    old[at(79, 29)] = 0
    const { from, orphans } = matchCells(old, next, COLS)
    expect([from[at(5, 5) * 2], from[at(5, 5) * 2 + 1]]).toEqual([5, 5])
    expect([from[at(30, 10) * 2], from[at(30, 10) * 2 + 1]]).toEqual([10, 10])
    // One of the two new letters takes the last old one; the other fades in.
    const took = [at(70, 20), at(71, 20)].filter(i => from[i * 2] === 0 && from[i * 2 + 1] === 0)
    const fade = [at(70, 20), at(71, 20)].filter(i => from[i * 2] === -1)
    expect([took.length, fade.length]).toEqual([1, 1])
    expect(orphans).toEqual([])
  })

  it('leaves old letters with nowhere to go as orphans', () => {
    const N = COLS * ROWS
    const old = new Float32Array(N)
    old[at(3, 3)] = glyphIndex('#')
    old[at(4, 3)] = glyphIndex('#')
    const next = new Float32Array(N)
    next[at(50, 3)] = glyphIndex('#')
    const { orphans } = matchCells(old, next, COLS)
    expect(orphans).toHaveLength(1)
  })
})

describe('effects layer', () => {
  const fake = (region: CellFx['region'], life: number) => {
    let snapped = false
    return { region, snap: () => (snapped = true), draw: (_t: Term, t: number) => !snapped && t < life } as CellFx
  }

  it('gives each region one owner, and snapping ends what can end', () => {
    const layer = new FxLayer()
    const t = new Term()
    layer.play(fake('map', 5), 0)
    layer.play(fake('map', 5), 0)
    layer.play(fake('message', 5), 0)
    expect(layer.playing('map')).toBe(true)
    layer.draw(t, 1000)
    expect(layer.playing()).toBe(true)
    layer.snap()
    layer.draw(t, 1100)
    expect(layer.playing()).toBe(false)
  })

  it('only floor and wall letters are mutable', () => {
    const t = room()
    expect(mutable(t, at(30, 10))).toBe(true) // floor
    expect(mutable(t, at(20, 10))).toBe(true) // wall
    expect(mutable(t, at(40, 12))).toBe(false) // the player
    expect(mutable(t, at(42, 12))).toBe(false) // a monster
    expect(mutable(t, at(38, 12))).toBe(false) // an item
  })
})

describe('spells never touch what matters in a fight', () => {
  for (const [name, make] of [
    ['ring', () => ringFx({ cx: 40, cy: 12, color: 0xffe9a0, radius: 10 })],
    ['swirl', () => swirlFx({ cx: 40, cy: 12 })],
  ] as const) {
    it(`${name}: changes floor or walls, never the player, monster or item`, () => {
      const t = room()
      const before = snapshot(t)
      const fx = make()
      for (const s of [0.15, 0.3, 0.45, 0.6]) {
        const frame = room()
        expect(fx.draw(frame, s, false)).toBe(true)
        for (const i of [at(40, 12), at(42, 12), at(38, 12)]) {
          expect(frame.glyph[i]).toBe(before.glyph[i])
          expect(Array.from(frame.color.slice(i * 3, i * 3 + 3))).toEqual(Array.from(before.color.slice(i * 3, i * 3 + 3)))
        }
      }
      // Something visible happened somewhere.
      const mid = room()
      fx.draw(mid, 0.4, false)
      let changed = 0
      for (let i = 0; i < mid.glyph.length; i++) if (mid.glyph[i] !== before.glyph[i] || mid.color[i * 3] !== before.color[i * 3]) changed++
      expect(changed).toBeGreaterThan(10)
      // Calm: nothing at all.
      const calm = room()
      expect(fx.draw(calm, 0.4, true)).toBe(false)
      expect(Array.from(calm.glyph)).toEqual(Array.from(before.glyph))
    })
  }
})

describe('scroll decode', () => {
  it('scrambles the name, then leaves exactly the real text', () => {
    const t = new Term()
    t.clear()
    t.text(0, MSG_ROWS[0], 'You read the scroll. It is a Scroll of Light.', 0xffffff)
    const fx = decodeText({ text: 'Scroll of Light' })
    const early = new Term()
    early.clear()
    early.text(0, MSG_ROWS[0], 'You read the scroll. It is a Scroll of Light.', 0xffffff)
    fx.draw(early, 0.1, false)
    expect(early.row(MSG_ROWS[0])).not.toBe(t.row(MSG_ROWS[0]))
    const late = new Term()
    late.clear()
    late.text(0, MSG_ROWS[0], 'You read the scroll. It is a Scroll of Light.', 0xffffff)
    expect(fx.draw(late, 5, false)).toBe(false)
    expect(late.row(MSG_ROWS[0])).toBe(t.row(MSG_ROWS[0]))
  })
})

describe('turning objects', () => {
  it('every shape draws something that fills most of its box', () => {
    for (const id of ['ziggurat', 'flask', 'blade', 'cube'] as const) {
      const r = rasterize(shapePoints(id), 0.65, 0.4, 24, 12, 0.55)
      let rows = 0
      for (let y = 0; y < r.h; y++) if (r.ramp.slice(y * r.w, (y + 1) * r.w).some(k => k >= 0)) rows++
      expect(rows, id).toBeGreaterThanOrEqual(8)
      expect(r.chars).toBe(RAMPS.ascii)
    }
  })
})

describe('cli-fx frames', () => {
  it('parses the bundled frame files', () => {
    for (const [file, count] of [['mini-spinner', 12], ['mini-cube', 24], ['mini-smallcube', 121]] as const) {
      const set = parseFrames(readFileSync(`src/anim/frames/${file}.txt`, 'utf8'))
      expect(set.frames.length, file).toBe(count)
      expect(set.w).toBeGreaterThan(5)
      const t = new Term()
      t.clear()
      expect(playFrames({ set, x: 0, y: 0, fps: 12, color: 0x9fe8b0, loops: 1 }).draw(t, 0.2, false)).toBe(true)
    }
  })
})

describe('flash budget', () => {
  it('lets at most two bright pulses start in any second', () => {
    const b = new FlashBudget()
    const allowed = [0, 100, 200, 300, 600, 999, 1001, 1150, 1300].filter(t => b.take(t))
    expect(allowed).toEqual([0, 100, 1001, 1150])
  })
})

describe('title sheet', () => {
  it('starts as a full field of script and ends as exactly the page', () => {
    const page = () => {
      const t = new Term()
      t.clear()
      t.text(30, 4, 'U M B R A L', 0xffcc66)
      return t
    }
    const fx = formSheet()
    const early = page()
    fx.draw(early, 0.05, false)
    const filled = Array.from(early.glyph).filter(g => g !== 0).length
    expect(filled).toBe(COLS * ROWS)
    const late = page()
    expect(fx.draw(late, 10, false)).toBe(false)
    expect(Array.from(late.glyph)).toEqual(Array.from(page().glyph))
    // Calm: the page at once.
    const calm = page()
    expect(formSheet().draw(calm, 0.05, true)).toBe(false)
    expect(Array.from(calm.glyph)).toEqual(Array.from(page().glyph))
  })
})
