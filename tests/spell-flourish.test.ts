import { describe, expect, it } from 'vitest'
import { CHARSET } from '../src/core/term'
import { SPELLBOOK } from '../src/anim/spells-book'
import { SPELL_FLOURISH, playFlourish, spiralMarks } from '../src/anim/spell-flourish'

describe('spell flourishes', () => {
  it('belong to real spells and draw only marks the font has (never letters or digits)', () => {
    for (const [label, f] of Object.entries(SPELL_FLOURISH)) {
      expect(SPELLBOOK.some(s => s.label === label), label).toBe(true)
      if (!f.spiral) continue
      for (const ch of f.spiral.glyphs) {
        expect(CHARSET.includes(ch), `${label}: ${ch}`).toBe(true)
        expect(ch, label).not.toMatch(/[\p{L}\p{N}]/u)
      }
    }
  })

  it('lays a spiral out from the center, or in from the rim, in order', () => {
    const out = spiralMarks({ glyphs: '·', color: 0, arms: 2, turns: 1, reach: 6, dir: 'out', seconds: 1, count: 20 })
    expect(out).toHaveLength(20)
    const dist = (m: { ox: number; oy: number }) => Math.hypot(m.ox, m.oy * 2)
    expect(dist(out[0])).toBeLessThan(dist(out[out.length - 1]))
    expect(out[0].delay).toBeLessThan(out[out.length - 1].delay)
    const inward = spiralMarks({ glyphs: '·', color: 0, arms: 2, turns: 1, reach: 6, dir: 'in', seconds: 1, count: 20 })
    expect(dist(inward[0])).toBeGreaterThan(dist(inward[inward.length - 1]))
  })

  it('plays a lens and particles through the renderer, and nothing for a spell without one', () => {
    const calls = { lens: 0, particles: 0 }
    const scene = { pulseLens: () => calls.lens++, particle: () => calls.particles++ }
    expect(playFlourish(scene, 'Namburbi (swirl)', 40, 15)).toBe(true)
    expect(calls.lens).toBe(1)
    expect(calls.particles).toBeGreaterThan(10)
    expect(playFlourish(scene, 'Frost', 40, 15)).toBe(false)
  })
})
