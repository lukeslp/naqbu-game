/**
 * Selfawarewolf's sheet before you begin, shown once in this browser (as Chorus shows one for a game
 * with mood): the content note in the game's words, what the screen will do, and the choice to
 * begin as it is or with Calm on. Returns a function that says whether the sheet is still open.
 */
import { WOLF_TEXT } from '../game/packs/wolf/world'

const SEEN = 'selfawarewolf-note-v1'

export function showContentNote(ui: HTMLElement, calm: () => void): () => boolean {
  let seen = false
  try {
    seen = localStorage.getItem(SEEN) === '1'
  } catch {}
  if (seen) return () => false
  const back = document.createElement('div')
  back.className = 'content-note'
  back.style.cssText = 'position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.82)'
  const box = document.createElement('section')
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-modal', 'true')
  box.setAttribute('aria-labelledby', 'cn-title')
  box.style.cssText = 'max-width:34rem;padding:22px 24px;background:#0d1210;border:1px solid #3a4a40;border-radius:10px;color:#d8e4dc;font:16px/1.5 system-ui,sans-serif'
  box.innerHTML = `<h2 id="cn-title" style="margin:0 0 10px;font:600 20px/1.2 system-ui,sans-serif;color:#d8c8f0">Before you begin</h2><p style="margin:0 0 18px">${WOLF_TEXT.contentNote}</p><div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end"><button type="button" class="cn-calm" style="min-height:44px;padding:8px 16px;border-radius:8px;border:1px solid #3a4a40;background:transparent;color:#d8e4dc;font:inherit">Begin with Calm on</button><button type="button" class="cn-go" style="min-height:44px;padding:8px 18px;border-radius:8px;border:1px solid #9fe8b0;background:#16301f;color:#fff;font:inherit;font-weight:600">Begin</button></div>`
  back.append(box)
  ui.append(back)
  let open = true
  const close = (withCalm: boolean) => {
    if (withCalm) calm()
    try {
      localStorage.setItem(SEEN, '1')
    } catch {}
    open = false
    back.remove()
  }
  ;(box.querySelector('.cn-go') as HTMLButtonElement).addEventListener('click', () => close(false))
  ;(box.querySelector('.cn-calm') as HTMLButtonElement).addEventListener('click', () => close(true))
  // Focus stays on the sheet's buttons; Escape is the plain Begin.
  box.addEventListener('keydown', e => {
    if (e.key === 'Escape') close(false)
    if (e.key === 'Tab') {
      const bs = [...box.querySelectorAll('button')]
      const i = bs.indexOf(document.activeElement as HTMLButtonElement)
      e.preventDefault()
      bs[(i + (e.shiftKey ? bs.length - 1 : 1)) % bs.length].focus()
    }
  })
  window.setTimeout(() => (box.querySelector('.cn-go') as HTMLButtonElement).focus(), 50)
  return () => open
}
