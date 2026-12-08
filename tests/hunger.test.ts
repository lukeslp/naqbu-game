import { describe, expect, it } from 'vitest'
import { FOOD_MAX, Game, HUNGRY, MEAL, mealWords, type Meta } from '../src/game/game'
import { T } from '../src/game/types'

const meta = (): Meta => ({ deaths: 0, wins: 0, lastName: '' })
function play(): Game {
  const g = new Game(meta())
  g.nextSeed = 'hunger-in-meals'
  g.key('Enter')
  for (const c of 'Hungry') g.key(c)
  g.key('Enter')
  g.key('Tab') // skip the story -> Eridu
  g.changeLevel(1, 'down')
  g.lv.monsters.length = 0
  // These checks measure a whole rest. Noticing a secret door correctly interrupts one.
  for (let i = 0; i < g.lv.tiles.length; i++) if (g.lv.tiles[i] === T.SECRET) g.lv.tiles[i] = T.WALL
  g.events.length = 0
  return g
}
const rest = (g: Game) => {
  g.key('R')
  for (let i = 0; i < 500 && g.auto; i++) g.autoStep()
}

describe('hunger in meals', () => {
  it('a ration is a meal, and you hold three', () => {
    expect(FOOD_MAX).toBe(3 * MEAL)
    expect(mealWords(MEAL)).toBe('a meal')
    expect(mealWords(MEAL / 2)).toBe('half a meal')
    expect(mealWords(1500)).toBe('half a meal')
    expect(mealWords(MEAL * 2.5)).toBe('two and a half meals')
    expect(mealWords(FOOD_MAX)).toBe('three meals')
    expect(mealWords(100)).toBe('hardly a bite')
  })

  it('healing eats: resting from nearly dead costs about half a meal more than the time alone', () => {
    const g = play()
    g.p.food = FOOD_MAX
    g.p.hp = 1
    const t0 = g.p.turns
    rest(g)
    expect(g.p.hp).toBe(g.p.mhp)
    const turns = g.p.turns - t0
    const eaten = FOOD_MAX - g.p.food
    // Time (a point a turn) plus healing (half a meal for the whole of your health).
    expect(eaten - turns).toBeGreaterThan(MEAL * 0.4)
    expect(eaten - turns).toBeLessThan(MEAL * 0.6)
    expect(g.msgs.at(-1)!.text).toMatch(/^You feel rested after \d+ turns; it cost .*meal/)
  })

  it('a rest stops when you get hungry, and will not start when you are weak', () => {
    const g = play()
    g.p.food = HUNGRY + 40
    g.p.hp = 1
    rest(g)
    expect(g.auto).toBeNull()
    expect(g.p.food).toBeLessThanOrEqual(HUNGRY)
    expect(g.p.food).toBeGreaterThan(HUNGRY - 100)
    expect(g.msgs.some(m => m.text.startsWith('You stop resting after'))).toBe(true)
    g.p.food = 250
    g.key('R')
    expect(g.auto).toBeNull()
    expect(g.msgs.at(-1)!.text).toContain('too hungry to rest')
  })
})
