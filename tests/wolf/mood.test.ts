import { describe, expect, it } from 'vitest'
import { MOOD, dose, moodLevel, moodTurn, newMood, push, steadiness } from '../../src/game/mood'

const FULL = 7000
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

function run(meds: number, turns: number) {
  const s = newMood(rand)
  const seen = new Set<number>()
  for (let t = 0; t < turns; t++) seen.add(moodTurn(s, meds, FULL))
  return { s, seen }
}

describe('the mood', () => {
  it('stays level when well medicated, and swings to both ends without', () => {
    expect([...run(FULL, 4000).seen].sort()).toEqual([3])
    const wild = [...run(0, 4000).seen].sort()
    expect(wild).toContain(1)
    expect(wild).toContain(5)
    expect(steadiness(FULL, FULL)).toBe(1)
    expect(steadiness(0, FULL)).toBe(0)
  })

  it('is pushed by what you do, and a dose pulls it back toward level', () => {
    const s = newMood(rand)
    s.mood = 3
    for (let k = 0; k < 6; k++) push(s, 0.45)
    for (let t = 0; t < 200; t++) moodTurn(s, FULL, FULL)
    expect(moodLevel(s)).toBeGreaterThanOrEqual(4)
    const before = s.mood
    dose(s)
    expect(Math.abs(s.mood - 3)).toBeLessThan(Math.abs(before - 3) * (1 - MOOD.dose) + 1e-9)
  })
})
