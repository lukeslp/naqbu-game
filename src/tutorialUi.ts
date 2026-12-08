import type { Game } from './game/game'
import { TIP_LABELS } from './game/tutorials'

/** The terminal draws this quiet invitation; hidden controls give it a semantic equivalent. */
export function mountTutorialTip(ui: HTMLElement, game: Game, press: (key: string) => void) {
  const tip = document.createElement('aside')
  tip.className = 'tutorial-tip-semantic sr-only'
  tip.hidden = true
  tip.setAttribute('aria-label', 'Optional tutorial')
  const read = document.createElement('button')
  read.type = 'button'
  read.dataset.key = 'tip:read'
  read.addEventListener('click', () => press('tip:read'))
  const skip = document.createElement('button')
  skip.type = 'button'
  skip.dataset.key = 'tip:skip'
  skip.textContent = 'Skip'
  skip.addEventListener('click', () => press('tip:skip'))
  const announcement = document.createElement('span')
  announcement.className = 'sr-only'
  announcement.setAttribute('role', 'status')
  tip.append(read, skip, announcement)
  for (const button of [read, skip]) {
    button.addEventListener('focus', () => { game.menuFocus = button.dataset.key! })
    button.addEventListener('blur', () => { if (game.menuFocus === button.dataset.key) game.menuFocus = null })
  }
  ui.append(tip)
  let shown = ''
  return {
    update(ready: boolean) {
      const topic = game.pendingTip
      const id = topic ? `${game.runId}:${topic}` : ''
      // Eridu's townsfolk are always in view and never a danger (reading spends no turns), so
      // they do not hold a tip back; otherwise town tips could only open inside a shop.
      const safe = !game.lv?.monsters.some(m => m.hp > 0 && !m.def.flags?.includes('friendly') && !m.def.flags?.includes('town') && !game.isTameDog(m) && game.monsterVisible(m))
      const portrait = document.body.classList.contains('portrait-touch')
      const eligible = game.mode === 'play' || game.mode === 'store' && !portrait
      const visible = !!id && eligible && (shown === id || ready && (game.mode === 'store' || safe))
      game.tutorialVisible = visible
      tip.hidden = !visible
      if (!visible || !topic) return
      read.textContent = `Tip: ${TIP_LABELS[topic]} · Read`
      if (shown !== id) { announcement.textContent = `Tip available: ${TIP_LABELS[topic]}. Read or skip when you wish.`; shown = id }
    },
  }
}
