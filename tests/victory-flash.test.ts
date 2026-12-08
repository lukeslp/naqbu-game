import { describe, expect, it } from 'vitest'
import type { Game } from '../src/game/game'
import type { GameEvent } from '../src/game/types'
import { FlashBudget } from '../src/render/flash'
import type { TerminalScene } from '../src/render/scene'
import { sceneEvent } from '../src/runtime'

/** A scene that keeps the real flash budget and records the flashes that got through. */
function fakeScene() {
  const budget = new FlashBudget()
  const flashes: number[] = []
  const scene = {
    burst() {}, hitSpark() {}, powerCycle() {}, setTheme() {}, hurtPulse() {}, bolt() {}, levelTransition() {},
    glitchPulse() { budget.take(1000) },
    flashPulse(v: number) { if (budget.take(1000)) flashes.push(v) },
  }
  return { scene: scene as unknown as TerminalScene, flashes }
}

describe('the victory flash', () => {
  it('still shows when the kill that wins the game comes in the same moment', () => {
    const { scene, flashes } = fakeScene()
    const game = { mode: 'won', cellX: (x: number) => x, cellY: (y: number) => y } as unknown as Game
    const kill = { t: 'kill', x: 5, y: 5, glyph: 'E', color: 0xffffff, big: true } as GameEvent
    sceneEvent(scene, game, kill)
    sceneEvent(scene, game, { t: 'win' } as GameEvent)
    expect(flashes).toEqual([0.6])
  })

  it('leaves a big kill its own flash while the game goes on', () => {
    const { scene, flashes } = fakeScene()
    const game = { mode: 'play', cellX: (x: number) => x, cellY: (y: number) => y } as unknown as Game
    sceneEvent(scene, game, { t: 'kill', x: 5, y: 5, glyph: 'D', color: 0xffffff, big: true } as GameEvent)
    expect(flashes).toEqual([0.3])
  })
})
