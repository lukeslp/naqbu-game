import { watchFold } from './duo'

/**
 * End old contacts when the installed window changes shape, then measure its settled layout. With
 * `surface` (the game canvas), any change in its laid-out size measures again too: iOS can finish
 * a rotation, and report the new size, well after the events that announce it.
 */
export function watchViewport(cancel: () => void, layout: () => void, surface?: Element): void {
  const held = new Set<number>()
  const cancelled = new Set<number>()
  let staleClick = false
  let frame = 0
  let late: ReturnType<typeof setTimeout> | undefined
  const changed = () => {
    for (const id of held) cancelled.add(id)
    if (held.size) staleClick = true
    held.clear()
    cancel()
    cancelAnimationFrame(frame)
    clearTimeout(late)
    // Orientation can arrive before the viewport dimensions and safe-area insets do.
    frame = requestAnimationFrame(() => {
      layout()
      frame = requestAnimationFrame(layout)
    })
    // And once more when a rotation's animation has surely settled.
    late = setTimeout(layout, 400)
  }
  if (surface && typeof ResizeObserver !== 'undefined') {
    let size = ''
    new ResizeObserver(entries => {
      const box = entries[entries.length - 1].contentRect
      const now = `${Math.round(box.width)}x${Math.round(box.height)}`
      if (size && now !== size) changed()
      size = now
    }).observe(surface)
  }
  window.addEventListener('pointerdown', e => {
    held.add(e.pointerId)
    cancelled.delete(e.pointerId)
    staleClick = false
  }, true)
  window.addEventListener('pointerup', e => {
    held.delete(e.pointerId)
    if (!cancelled.has(e.pointerId)) return
    staleClick = true
    e.preventDefault()
    e.stopImmediatePropagation()
  }, true)
  window.addEventListener('pointercancel', e => { held.delete(e.pointerId); cancelled.delete(e.pointerId) }, true)
  window.addEventListener('click', e => {
    // Native keyboard/switch clicks remain available without a fresh pointer contact.
    const stale = e instanceof PointerEvent && e.pointerId >= 0 ? cancelled.delete(e.pointerId) : staleClick
    if (!stale || e.detail === 0) return
    e.preventDefault()
    e.stopImmediatePropagation()
  }, true)
  for (const event of ['resize', 'orientationchange', 'pageshow']) window.addEventListener(event, changed)
  window.screen.orientation?.addEventListener('change', changed)
  window.visualViewport?.addEventListener('resize', changed)
  window.visualViewport?.addEventListener('scroll', changed)
  window.addEventListener('blur', changed)
  // iPhone Duo: folding or unfolding moves the crease without always resizing the window.
  watchFold(changed)
  document.addEventListener('visibilitychange', changed)
}
