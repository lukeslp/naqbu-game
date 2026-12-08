/**
 * The browser tells a finger's tap twice: the lift, which the game acts on, and a mouse press and
 * click a few milliseconds later, sent to whatever is under the finger by then. When a frame fell
 * between the two, the menu had already closed: the press took focus away from the control it had
 * just gone back to, and on a small phone Close also pressed Read, which had come back under the
 * finger. A tap that pressed a drawn control or changed the screen ends with the lift, so the
 * second telling is refused. Every other tap, and every mouse, keeps the browser's own handling.
 */
export function watchTapEnd(surface: EventTarget) {
  let ended = false
  const fresh = () => { ended = false }
  surface.addEventListener('pointerdown', fresh)
  surface.addEventListener('pointercancel', fresh)
  // The lift reaches the page as a pointer first and a touch second; refusing the touch is what
  // stops the mouse press and click that would follow it.
  surface.addEventListener('touchend', e => {
    if (ended && e.cancelable) e.preventDefault()
    ended = false
  })
  return {
    /** From the lift, once the game has acted on it: did it press a control or change the screen? */
    acted(pointerType: string, done: boolean) { ended = done && pointerType === 'touch' },
  }
}
