import '../../src/game/packs/apply'
import { describe, expect, it } from 'vitest'
import { placeArrival } from '../../src/anim/arrivals'
import { WOLF } from '../../src/game/pack'

describe('arrivals in Selfawarewolf', () => {
  it('does not play the gates or the road', () => {
    expect(WOLF).toBe(true)
    expect(placeArrival(3, 40, 12)).toBeNull()
    expect(placeArrival(4, 40, 12)).toBeNull()
    expect(placeArrival(2, 40, 12)).toBeNull()
  })
})
