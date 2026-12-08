/** Text and controls for screens whose visible words are drawn into the terminal. */
import type { Game } from './game/game'
import { WOLF_TEXT } from './game/packs/wolf/world'
import { WOLF } from './game/pack'
import { lessonScreen } from './game/tutorials'
import { historyPage, type HistoryLine } from './game/history'
import { describeSpot } from './game/look'
import { LICENSE_PAGE } from './license'
import { inheritanceNote, introPage, journalPage, savesPage } from './game/view'

export interface ScreenReaderAction {
  key: string
  label: string
  note?: string
  pressed?: boolean
}

export interface ScreenReaderPage {
  id: 'settings' | 'saves' | 'intro' | 'journal' | 'history' | 'explain' | 'lesson' | 'look' | 'lookinfo' | 'encounter' | 'more' | 'note'
  focusKey?: string
  title: string
  status: string
  paragraphs: string[]
  actions: ScreenReaderAction[]
  list?: string[]
  lines?: HistoryLine[]
}

/** The same values and words as the terminal, without truncation or letter effects. */
export function screenReaderPage(g: Game, compact = false): ScreenReaderPage | null {
  if (g.mode === 'more') return { id: 'more', title: 'More', status: g.refreshNotice, paragraphs: [], actions: [...g.moreActions(), { key: 'Escape', label: 'Close' }] }
  if (g.mode === 'note' && !WOLF) return { id: 'note', ...LICENSE_PAGE, status: '', actions: [{ key: 'Escape', label: 'Back' }] }
  if (g.mode === 'note') return { id: 'note', title: 'Before you begin', status: '', paragraphs: [WOLF_TEXT.contentNote], actions: [{ key: 'note:calm', label: 'Begin with reduced motion' }, { key: 'Enter', label: 'Begin' }] }
  if (g.mode === 'look' || g.mode === 'lookinfo') {
    const spot = describeSpot(g, g.lookX, g.lookY)
    return g.mode === 'look' ? {
      id: 'look', title: 'Look', status: `${spot.title}. Square ${g.lookX + 1}, ${g.lookY + 1}.`, paragraphs: [], focusKey: 'look:details',
      actions: [
        { key: 'look:previous', label: 'Previous' }, { key: 'look:next', label: 'Next' },
        { key: 'look:details', label: 'Details' }, { key: 'Escape', label: 'Close' },
      ],
    } : {
      id: 'lookinfo', title: spot.title, status: '', paragraphs: spot.paragraphs.length ? spot.paragraphs : ['There is nothing more to describe.'],
      actions: [{ key: 'Escape', label: 'Back to Look' }],
    }
  }
  if (g.mode === 'lesson') {
    const page = lessonScreen(g)
    return { id: 'lesson', ...page, status: [page.status, g.lessonNotice].filter(Boolean).join('. '), actions: page.actions }
  }
  if (g.mode === 'history') {
    const page = historyPage(g.msgs, g.historyTopic, g.historyScroll, compact, g.historyRows)
    return {
      id: g.historyTopic ? 'explain' : 'history', title: page.title,
      ...(g.historyBackKey && !g.historyTopic ? { focusKey: g.historyBackKey } : {}),
      status: g.historyTopic ? '' : `${g.msgs.length} messages. Lines ${page.offset + 1}-${Math.min(page.total, page.offset + page.lines.length)} of ${page.total}.`,
      paragraphs: page.paragraphs,
      ...(!g.historyTopic ? { list: g.msgs.map(m => m.text) } : {}),
      ...(compact && !g.historyTopic ? { lines: page.lines } : {}),
      actions: [
        ...(page.earlier ? [{ key: 'PageUp', label: 'Earlier messages' }] : []),
        ...page.choices,
        ...(page.later ? [{ key: 'PageDown', label: 'Later messages' }] : []),
        ...([{ key: 'Escape', label: g.historyTopic ? 'Back to messages' : 'Close messages' }]),
      ],
    }
  }
  if (g.mode === 'saves') {
    const page = savesPage(g)
    return { id: 'saves', title: page.title, status: page.status, paragraphs: page.paragraphs, actions: [...page.actions, { key: 'Escape', label: g.retireAsk ? 'No, keep this hero' : g.slotConfirm ? 'No' : g.slotOpen ? 'Back to the slots' : 'Close' }] }
  }
  if (g.mode === 'settings') return {
    id: 'settings', title: 'Settings', status: [`Page ${g.settingsPage + 1} of ${Math.ceil(g.settingsLines().length / g.settingsPageSize)}`, g.refreshNotice].filter(Boolean).join('. '),
    paragraphs: [inheritanceNote(g)].filter(Boolean),
    actions: [
      ...g.settingsLines().slice(g.settingsPage * g.settingsPageSize, (g.settingsPage + 1) * g.settingsPageSize).map(line => ({
        key: line.key,
        label: line.value ? `${line.label}: ${line.value}` : line.label,
        note: line.note,
        // Experience cycles through several amounts; it is not an on/off switch.
        pressed: line.key === '2' ? undefined : line.value === 'On' ? true : line.value === 'Off' ? false : undefined,
      })),
      ...([{ key: 'ArrowLeft', label: 'Previous page' }, { key: 'ArrowRight', label: 'Next page' }, { key: 'Escape', label: 'Done' }]),
    ],
  }
  if (g.mode === 'intro') {
    const page = introPage(g)
    const step = Math.min(g.introStep, page.paras.length - 1)
    const last = step === page.paras.length - 1
    return {
      id: 'intro', title: page.title, status: `Page ${step + 1} of ${page.paras.length}`,
      paragraphs: [page.paras[step].text],
      actions: [
        { key: step > 0 ? 'ArrowLeft' : 'Escape', label: 'Back' },
        ...(!last ? [{ key: 'Tab', label: 'Skip the story' }] : []),
        { key: 'Enter', label: !g.introAll ? 'Show the whole paragraph' : !last ? 'Next' : g.introKind === 'legacy' ? 'Your heir steps out' : 'Begin the descent' },
      ],
    }
  }
  if (g.mode === 'encounter') {
    const page = g.encounterPage()
    return { id: 'encounter', ...page, actions: page.actions }
  }
  if (g.mode === 'journal' && WOLF) {
    const page = journalPage(g)
    return {
      id: 'journal', title: page.title, status: `${page.entries.length} ${page.entries.length === 1 ? 'entry' : 'entries'}`,
      paragraphs: [page.intro, ...(!page.entries.length ? [page.empty] : [])],
      list: page.entries,
      actions: [{ key: 'Escape', label: 'Close the journal' }],
    }
  }
  return null
}

const esc = (s: string) => s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)

/** Keeps one semantic copy; the phone's existing visible navigation buttons remain in use. */
export function mountScreenReader(ui: HTMLElement, game: Game, press: (key: string) => void) {
  const screen = document.createElement('section')
  screen.className = 'sr-screen sr-only'
  screen.hidden = true
  screen.setAttribute('aria-labelledby', 'sr-screen-title')
  screen.innerHTML = '<h2 id="sr-screen-title" class="sr-only" tabindex="-1"></h2><p class="sr-screen-status sr-only" role="status" aria-atomic="true"></p><div class="sr-screen-body sr-only"></div><div class="sr-screen-actions"></div>'
  const heading = screen.querySelector('h2')!
  const status = screen.querySelector('.sr-screen-status')!
  const body = screen.querySelector('.sr-screen-body')!
  const actions = screen.querySelector('.sr-screen-actions')!
  ui.append(screen)
  screen.addEventListener('focusin', event => {
    game.menuFocus = (event.target as Element).closest<HTMLButtonElement>('button[data-key]')?.dataset.key ?? null
  })
  screen.addEventListener('focusout', () => { game.menuFocus = null })
  let previous: ScreenReaderPage | null = null
  let signature = ''
  let historyTop = 0
  let trigger: HTMLElement | null = null
  screen.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-key]')
    if (button && screen.contains(button)) press(button.dataset.key!)
  })
  const visible = (el: HTMLElement | null): el is HTMLElement => !!el?.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
  const focusGame = () => {
    const canvas = document.getElementById('game')
    if (!canvas) return
    canvas.tabIndex = -1
    canvas.focus({ preventScroll: true })
  }
  return {
    /** Capture before responsive layout hides the button that opened this screen. */
    rememberOpener() {
      const active = document.activeElement
      if (!previous && !trigger && active instanceof HTMLElement && active !== document.body && !screen.contains(active) && screenReaderPage(game, document.body.classList.contains('portrait-touch'))) trigger = active
    },
    /** Ambient and attract screens are never announced and never move the player's focus. */
    update(enabled = true) {
      const page = enabled ? screenReaderPage(game, document.body.classList.contains('portrait-touch')) : null
      const nextSignature = JSON.stringify(page)
      if (nextSignature === signature) return
      signature = nextSignature
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
      const focused = !!active && screen.contains(active)
      const key = focused ? active?.closest<HTMLButtonElement>('button[data-key]')?.dataset.key : undefined
      if (!page) {
        screen.hidden = true
        // Clicking a visible log row puts focus on the canvas/body, outside its semantic copy.
        const fromLog = (previous?.id === 'history' || previous?.id === 'explain' || previous?.id === 'lesson' || previous?.id === 'look' || previous?.id === 'lookinfo' || previous?.id === 'journal' || previous?.id === 'encounter') && (active === document.body || active?.id === 'game')
        if (enabled && previous && (focused || fromLog || active?.id === 'm-sr-menu-title' || active?.closest('.screen-bar, .intro-panel, .m-look-actions'))) {
          const key = trigger?.dataset.key
          const replacement = key ? [...ui.querySelectorAll<HTMLButtonElement>('button[data-key]')].find(button => button.dataset.key === key && !screen.contains(button) && visible(button)) : null
          if (visible(trigger)) trigger.focus({ preventScroll: true })
          else if (replacement) replacement.focus({ preventScroll: true })
          else focusGame()
        }
        trigger = null
        previous = null
        return
      }
      const entering = previous?.id !== page.id
      if (previous?.id === 'history' && page.id === 'explain') historyTop = body.scrollTop
      if (entering && !previous) trigger ??= active && active !== document.body && !focused ? active : null
      screen.hidden = false
      screen.dataset.mode = page.id
      if (['lookinfo', 'journal', 'encounter'].includes(page.id) || ((page.id === 'explain' || page.id === 'history') && document.body.classList.contains('portrait-touch'))) {
        body.setAttribute('tabindex', '0')
        body.setAttribute('role', 'region')
        body.setAttribute('aria-labelledby', 'sr-screen-title')
      } else {
        body.removeAttribute('tabindex')
        body.removeAttribute('role')
        body.removeAttribute('aria-labelledby')
      }
      if (heading.textContent !== page.title) heading.textContent = page.title
      // Story turns announce their paragraph; every other screen announces its status line.
      status.setAttribute('aria-live', page.id === 'intro' ? 'off' : 'polite')
      body.setAttribute('aria-live', page.id === 'intro' ? 'polite' : 'off')
      body.setAttribute('aria-atomic', 'true')
      let message = page.status
      if (page.id === 'settings' && previous?.id === 'settings' && page.status === previous.status) {
        const changed = page.actions.find(action => previous!.actions.find(old => old.key === action.key)?.label !== action.label)
        if (changed) message = changed.label
      }
      if (status.textContent !== message) status.textContent = message
      // The phone wraps each paragraph naturally, with a full-size Explain button beside its event.
      const log: string[] = []
      let paragraph: string[] = []
      let messageIndex: number | undefined
      const flush = () => { if (paragraph.length) log.push(`<p>${esc(paragraph.join(' '))}</p>`); paragraph = [] }
      for (const line of page.lines ?? []) {
        if (line.key) {
          flush()
          log.push(`<button type="button" class="history-explain" data-key="${esc(line.key)}">${esc(line.text.replace(/^\d+\) /, ''))}</button>`)
        } else {
          if (messageIndex !== line.message) flush()
          messageIndex = line.message
          paragraph.push(line.text)
        }
      }
      flush()
      const content = page.paragraphs.map(text => `<p>${esc(text)}</p>`).join('') +
        (page.lines ? log.join('') : page.list?.length ? `<ul>${page.list.map(text => `<li>${esc(text)}</li>`).join('')}</ul>` : '')
      const contentChanged = !previous || JSON.stringify([previous.paragraphs, previous.list, previous.lines]) !== JSON.stringify([page.paragraphs, page.list, page.lines])
      if (contentChanged) {
        body.innerHTML = content
        body.scrollTop = previous?.id === 'explain' && page.id === 'history' ? historyTop
          : entering && page.id === 'history' && page.lines ? body.scrollHeight : 0
      }
      if (!previous || JSON.stringify(previous.actions) !== JSON.stringify(page.actions)) {
        actions.innerHTML = page.actions.map((action, i) => {
          const noteId = `sr-screen-note-${i}`
          return `<button type="button" class="sr-only sr-screen-action" data-key="${esc(action.key)}"${action.pressed === undefined ? '' : ` aria-pressed="${action.pressed}"`}${action.note ? ` aria-describedby="${noteId}"` : ''}>${esc(action.label)}</button>${action.note ? `<p id="${noteId}" class="sr-only">${esc(action.note)}</p>` : ''}`
        }).join('')
      }
      if (!entering && focused && key) {
        const replacement = [...screen.querySelectorAll<HTMLButtonElement>('button')].find(button => button.dataset.key === key)
        ;(replacement ?? heading).focus({ preventScroll: true })
      }
      if (entering) {
        const back = page.focusKey ? [...screen.querySelectorAll<HTMLButtonElement>('button')].find(button => button.dataset.key === page.focusKey) : null
        if (['lookinfo', 'journal', 'encounter', 'more', 'note'].includes(page.id)) heading.focus({ preventScroll: true })
        else if (page.id === 'look' && previous?.id !== 'lookinfo') focusGame()
        else if (page.id === 'look') (back ?? document.querySelector<HTMLButtonElement>('.m-look-actions [data-key="look:details"]') ?? heading).focus({ preventScroll: true })
        else (back ?? heading).focus({ preventScroll: true })
      }
      previous = page
    },
  }
}
