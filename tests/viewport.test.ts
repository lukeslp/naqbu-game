import { afterEach, describe, expect, it, vi } from 'vitest'
import { watchViewport } from '../src/viewport'

class Contact extends Event {
  pointerId: number
  detail: number
  constructor(type: string, pointerId: number, detail = 1) {
    super(type, { cancelable: true })
    this.pointerId = pointerId
    this.detail = detail
  }
}

function setup() {
  const win = Object.assign(new EventTarget(), { screen: { orientation: new EventTarget() }, visualViewport: new EventTarget() })
  const doc = new EventTarget(), pending = new Map<number, FrameRequestCallback>()
  let id = 0
  vi.stubGlobal('window', win); vi.stubGlobal('document', doc); vi.stubGlobal('PointerEvent', Contact)
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { pending.set(++id, fn); return id })
  vi.stubGlobal('cancelAnimationFrame', (n: number) => pending.delete(n))
  const cancel = vi.fn(), layout = vi.fn()
  watchViewport(cancel, layout)
  const contact = (type: string, id: number, detail = 1) => {
    const event = new Contact(type, id, detail); win.dispatchEvent(event); return event
  }
  const frame = () => { const callbacks = [...pending.values()]; pending.clear(); callbacks.forEach(fn => fn(0)) }
  return { win, doc, cancel, layout, contact, frame }
}
afterEach(() => vi.unstubAllGlobals())

describe('contacts across a changing viewport', () => {
  it('cancels immediately and measures after both settling frames', () => {
    const h = setup()
    h.win.dispatchEvent(new Event('orientationchange'))
    expect(h.cancel).toHaveBeenCalledOnce()
    expect(h.layout).not.toHaveBeenCalled()
    h.frame(); expect(h.layout).toHaveBeenCalledTimes(1)
    h.frame(); expect(h.layout).toHaveBeenCalledTimes(2)
  })
  it('rejects the old release and click even when a second finger has started a fresh contact', () => {
    const h = setup()
    h.contact('pointerdown', 1)
    h.win.dispatchEvent(new Event('resize'))
    h.contact('pointerdown', 2)
    expect(h.contact('pointerup', 1).defaultPrevented).toBe(true)
    expect(h.contact('click', 1).defaultPrevented).toBe(true)
    expect(h.contact('pointerup', 2).defaultPrevented).toBe(false)
    expect(h.contact('click', 2).defaultPrevented).toBe(false)
  })
  it('retains keyboard and switch clicks and allows the next fresh contact', () => {
    const h = setup()
    h.contact('pointerdown', 1)
    h.win.dispatchEvent(new Event('orientationchange'))
    expect(h.contact('click', -1, 0).defaultPrevented).toBe(false)
    h.contact('pointerdown', 1)
    expect(h.contact('pointerup', 1).defaultPrevented).toBe(false)
    expect(h.contact('click', 1).defaultPrevented).toBe(false)
  })
  it('also handles visual viewport changes and app suspension/resume', () => {
    const h = setup()
    h.win.visualViewport.dispatchEvent(new Event('resize'))
    h.win.visualViewport.dispatchEvent(new Event('scroll'))
    h.doc.dispatchEvent(new Event('visibilitychange'))
    h.win.dispatchEvent(new Event('pageshow'))
    expect(h.cancel).toHaveBeenCalledTimes(4)
    h.frame(); h.frame()
    expect(h.layout).toHaveBeenCalledTimes(2)
  })
})
