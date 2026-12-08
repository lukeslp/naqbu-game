import { describe, expect, it } from 'vitest'
import { Term } from '../src/core/term'
import { CLASSES, type ClassId } from '../src/game/data/classes'
import { PERSONAL_GODS } from '../src/game/data/gods'
import { ITEM_BY_ID } from '../src/game/data/items'
import { Game } from '../src/game/game'
import { drawGame, introPage } from '../src/game/view'
import { screenReaderPage } from '../src/screenReader'

/**
 * Every start the character pages offer: each class, each of its kits, no god and each god. The
 * staff-and-wand kit once stopped the game on Begin, because the story sentence asked for the
 * ammunition of a kit that has none.
 */
const starts = (Object.keys(CLASSES) as ClassId[]).flatMap(cls =>
  CLASSES[cls].kits.flatMap((_, kit) => ['none', ...PERSONAL_GODS.map(g => g.id)].map(god => ({ cls, kit, god }))))

const draw = (g: Game, compact: boolean) => {
  const t = new Term()
  drawGame(t, g, 0, compact)
  return Array.from({ length: 30 }, (_, y) => t.row(y)).join('\n')
}

describe('every class, kit and god begins a game', () => {
  it.each(starts)('$cls, kit $kit, god $god: Begin reaches the story, and the story reaches Eridu', ({ cls, kit, god }) => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.key('Enter') // title -> the class page
    g.key(`name:class:${cls}`)
    g.key('Enter')
    g.key(`name:kit:${kit}`)
    g.key('Enter')
    g.key(`name:god:${god}`)
    g.key('Enter')
    for (const c of 'Tester') g.key(c)
    expect([g.classChoice, g.kitChoice, g.meta.gods ? g.godChoice : 'none']).toEqual([cls, kit, god])
    g.key('Enter') // Begin
    expect(g.mode).toBe('intro')

    const page = introPage(g)
    expect(page.paras.length).toBe(g.introPages())
    const def = CLASSES[cls].kits[kit]
    const carried = page.paras.find(p => p.text.includes('You carry'))!.text
    expect(carried).not.toMatch(/undefined|null|NaN/)
    for (const id of [def.weapon, def.ranged, def.ammo]) if (id) expect(carried.toLowerCase()).toContain(ITEM_BY_ID.get(id)!.name.toLowerCase())

    // Every paragraph draws, wide and narrow, and reads to a screen reader.
    for (let step = 0; step < page.paras.length; step++) {
      g.introStep = step
      g.introAll = true
      for (const compact of [false, true]) expect(() => draw(g, compact)).not.toThrow()
      expect(screenReaderPage(g)?.paragraphs?.[0]).toBe(page.paras[step].text)
    }

    g.key('Tab') // skip the story -> Eridu
    expect([g.mode, g.depth, g.p.cls]).toEqual(['play', 0, cls])
    expect(g.p.weapon?.id).toBe(def.weapon)
    expect(g.p.ranged?.id ?? null).toBe(def.ranged ?? null)
    if (def.ammo) expect(g.p.inv.some(it => it.id === def.ammo && it.qty === (def.ammoQty ?? 20))).toBe(true)
    for (const compact of [false, true]) expect(() => draw(g, compact)).not.toThrow()

    // The pack and the fire menu open with whatever the kit put in the ranged slot.
    expect(g.rangedStatus()).not.toMatch(/undefined|NaN/)
    expect(() => g.rearm()).not.toThrow()
    g.key('i')
    for (const compact of [false, true]) expect(() => draw(g, compact)).not.toThrow()
    g.key('Escape')
    g.key('f')
    for (const compact of [false, true]) expect(() => draw(g, compact)).not.toThrow()
  })
})
