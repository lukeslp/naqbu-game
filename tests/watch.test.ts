import { describe, expect, it, vi } from 'vitest'
import { Rng } from '../src/core/rng'
import { Game } from '../src/game/game'
import { createBot, createWatchClock } from '../src/watch'

describe('Ambient pacing', () => {
  it('paces walking and decisions on one clock, without catching up after a delayed frame', () => {
    const step = vi.fn().mockReturnValueOnce(35).mockReturnValue(300)
    const clock = createWatchClock(step, () => 0.5)
    expect(clock.tick(0, true)).toBe(false)
    expect(clock.tick(700, true)).toBe(true)
    expect(clock.tick(879, true)).toBe(false)
    expect(clock.tick(880, true)).toBe(true)
    expect(clock.tick(1879, true)).toBe(false)
    expect(clock.tick(20_000, true)).toBe(true)
    expect(clock.tick(20_000, true)).toBe(false)
    expect(step).toHaveBeenCalledTimes(3)
  })

  it('holds every action while inactive, then gives the returning viewer time to settle', () => {
    const step = vi.fn(() => 35)
    const clock = createWatchClock(step, () => 0.5)
    clock.tick(0, true)
    clock.tick(700, true)
    clock.tick(800, false)
    clock.tick(50_000, false)
    expect(step).toHaveBeenCalledTimes(1)
    expect(clock.tick(60_000, true)).toBe(false)
    expect(clock.tick(60_699, true)).toBe(false)
    expect(clock.tick(60_700, true)).toBe(true)
    // Visibility events reset even if the browser supplies no frames while hidden.
    clock.reset()
    expect(clock.tick(90_000, true)).toBe(false)
    expect(step).toHaveBeenCalledTimes(2)
  })

  it('varies bounded intervals, sometimes pauses, and honors the host pace', () => {
    const rng = new Rng(123)
    const times: number[] = []
    let now = 0
    const clock = createWatchClock(() => { times.push(now); return 260 }, () => rng.next())
    for (; now < 90_000; now++) clock.tick(now, true)
    const intervals = times.slice(1).map((t, i) => t - times[i])
    expect(Math.min(...intervals)).toBeGreaterThanOrEqual(260 / 0.3 * 0.8)
    expect(Math.max(...intervals)).toBeLessThanOrEqual(260 / 0.3 * 1.2 + 800 + 1)
    expect(Math.max(...intervals)).toBeGreaterThan(260 / 0.3 * 1.2)
    expect(new Set(intervals).size).toBeGreaterThan(20)
    const speed = 260 / (intervals.reduce((sum, ms) => sum + ms, 0) / intervals.length)
    expect(speed).toBeGreaterThan(0.25)
    expect(speed).toBeLessThan(0.33)
    const faster = createWatchClock(() => 300, () => 0.5)
    faster.tick(0, true, 2)
    expect(faster.tick(350, true, 2)).toBe(true)
    expect(faster.tick(849, true, 2)).toBe(false)
    expect(faster.tick(850, true, 2)).toBe(true)
  })

  it('shows one resting turn at a time without changing the outcome or gameplay RNG', () => {
    const make = () => {
      const g = new Game({ deaths: 0, wins: 0, lastName: '' })
      g.newGame('Watcher', 'watch-rest', { inherit: false })
      g.lv.monsters.length = 0
      g.p.hp = 1
      g.key('R')
      return g
    }
    const watched = make()
    const player = make()
    const bot = createBot(watched, () => { throw new Error('Unexpected new run') })
    const clock = createWatchClock(bot.step, () => 0.5)
    clock.tick(0, true)
    for (let n = 0; n < 8; n++) {
      expect(clock.tick(700 + n * 180, true)).toBe(true)
      expect(watched.p.turns).toBe(n + 1)
    }
    player.autoStep()
    expect(watched.p).toEqual(player.p)
    expect(watched.rng.state).toBe(player.rng.state)
  })
})
