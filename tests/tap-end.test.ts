import { describe, expect, it } from 'vitest'
import { watchTapEnd } from '../src/tapEnd'

function setup() {
  const canvas = new EventTarget()
  const tap = watchTapEnd(canvas)
  const send = (type: string, cancelable = true) => {
    const event = new Event(type, { cancelable })
    canvas.dispatchEvent(event)
    return event
  }
  /** One finger's tap as the browser delivers it: down, the lift the game acts on, then the touch. */
  const finger = (done: boolean, pointerType = 'touch') => {
    send('pointerdown')
    tap.acted(pointerType, done)
    return send('touchend')
  }
  return { tap, send, finger }
}

describe("a finger's tap on the terminal", () => {
  it('ends with the lift when it pressed a drawn control or changed the screen', () => {
    const h = setup()
    // Refusing the touch is what keeps the late mouse press and click from being sent at all.
    expect(h.finger(true).defaultPrevented).toBe(true)
  })
  it("keeps the browser's own handling when the game did nothing with it", () => {
    const h = setup()
    expect(h.finger(false).defaultPrevented).toBe(false)
  })
  it('refuses one lift only: the next tap starts fresh', () => {
    const h = setup()
    expect(h.finger(true).defaultPrevented).toBe(true)
    expect(h.send('touchend').defaultPrevented).toBe(false)
    expect(h.finger(false).defaultPrevented).toBe(false)
    expect(h.finger(true).defaultPrevented).toBe(true)
  })
  it('forgets a lift whose touch never came when the next contact begins or is cancelled', () => {
    for (const next of ['pointerdown', 'pointercancel']) {
      const h = setup()
      h.tap.acted('touch', true)
      h.send(next)
      expect(h.send('touchend').defaultPrevented).toBe(false)
    }
  })
  it('leaves a mouse and a pen alone: their press comes before the lift', () => {
    const h = setup()
    expect(h.finger(true, 'mouse').defaultPrevented).toBe(false)
    expect(h.finger(true, 'pen').defaultPrevented).toBe(false)
  })
  it('does not try to refuse a lift the browser has already committed', () => {
    const h = setup()
    h.send('pointerdown')
    h.tap.acted('touch', true)
    expect(h.send('touchend', false).defaultPrevented).toBe(false)
    // And that lift is spent: the one after it is not refused in its place.
    expect(h.send('touchend').defaultPrevented).toBe(false)
  })
})
