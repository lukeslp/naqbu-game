/**
 * Hidden semantic controls for the title, name, story and end screens. Their visible words
 * and hit targets are drawn in the terminal. The native name field supplies the mobile
 * keyboard; no HTML card or button is painted over the game.
 */
import { CLASSES } from './game/data/classes'
import type { Game } from './game/game'
import { NAME_HEADINGS, kitGuidance, kitName, kitSupplies, seedLine } from './game/view'
import { PERSONAL_GODS, WORSHIP_NOTE } from './game/data/gods'
import { WOLF } from './game/pack'
import { moodText } from './game/moodtext'
import { WOLF_ENDINGS, WOLF_EPITAPHS } from './game/packs/wolf/world'
import './styles/character.css'
import './styles/title.css'

const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!)

/** Name characters the game accepts, at most 12. */
export function cleanName(s: string): string {
  return [...s].filter(ch => /[\w '-]/.test(ch)).join('').slice(0, 12)
}

/**
 * Making a character, page by page (class, gear, a god, the name), with the same controls for a
 * mouse, a keyboard, a screen reader or a touch screen. Only the current page's section shows.
 */
export function characterForm(): string {
  return '<h2 id="np-title"></h2><p class="np-progress"></p>' +
    '<section class="np-step" data-step="class">' +
    `<div class="classes" role="group" aria-label="Class" aria-describedby="np-class-help">${Object.values(CLASSES).map(c => `<button type="button" data-cls="${c.id}" aria-pressed="false">${esc(c.name)}</button>`).join('')}</div>` +
    '<p id="np-class-help" class="blurb" aria-live="polite"></p></section>' +
    '<section class="np-step" data-step="kit">' +
    '<div class="kits" role="group" aria-label="Starting gear" aria-describedby="np-kit-help np-supplies"><button type="button" data-kit="0" aria-pressed="true"></button><button type="button" data-kit="1" aria-pressed="false"></button></div>' +
    '<p id="np-kit-help" class="kit-help" aria-live="polite"></p><p id="np-supplies" class="supplies"></p></section>' +
    (WOLF ? '' : '<section class="np-step" data-step="god">' +
      `<div class="gods" role="group" aria-label="Personal god"><button type="button" data-god="none" aria-pressed="true"><b>No god</b><small>${esc(WORSHIP_NOTE)}</small></button>` +
      `${PERSONAL_GODS.map(god => `<button type="button" data-god="${god.id}" aria-pressed="false"><b>${esc(god.name)}</b><small>${esc(god.domain)}. ${esc(god.gift)}</small><small>Prayer: ${esc(god.prayer)}</small></button>`).join('')}</div></section>`) +
    '<section class="np-step" data-step="name"><label for="np-name">Your name</label>' +
    '<input id="np-name" name="name" maxlength="12" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go" placeholder="Wanderer" aria-describedby="np-name-help">' +
    '<button type="button" class="roll" data-key="name:roll">Roll a name</button>' +
    '<p id="np-name-help" class="name-help">Leave blank to be Wanderer.</p></section>' +
    '<div class="go"><button type="submit" class="begin">Next</button><button type="button" class="back">Back</button></div>'
}

/** Where a block of terminal cells lies on the page, in CSS pixels, or null while the screen is changing. */
export type CellRect = (x0: number, x1: number, row: number) => { left: number; top: number; width: number; height: number } | null

export function mountTitleMenu(ui: HTMLElement, game: Game, press: (key: string) => void, cellRect?: CellRect) {
  const menu = document.createElement('nav')
  menu.className = 'title-menu'
  menu.setAttribute('aria-label', 'Title')
  menu.innerHTML =
    '<div class="t-main"><button type="button" class="t-continue lead">Continue<small></small></button><button type="button" class="t-new">New game</button></div>' +
    '<div class="t-secondary"><button type="button" class="t-settings" data-key="S">settings</button>' +
    (WOLF ? '<button type="button" class="t-journal" data-key="L">journal</button>' : '<button type="button" class="t-guide" data-key="G">item guide</button>') +
    '<button type="button" class="t-ambient" data-key="A">ambient</button>' +
    '<button type="button" class="t-saves" data-key="V">saves</button></div>'
  const cont = menu.querySelector('.t-continue') as HTMLButtonElement
  const contNote = cont.querySelector('small') as HTMLElement
  const fresh = menu.querySelector('.t-new') as HTMLButtonElement
  cont.addEventListener('click', () => press('c'))
  fresh.addEventListener('click', () => press(game.savedSummary ? 'n' : 'Enter'))
  for (const button of menu.querySelectorAll<HTMLButtonElement>('.t-secondary button')) button.addEventListener('click', () => press(button.dataset.key!))

  // ── Character creation ────────────────────────────────────────────────────────────────
  const form = document.createElement('form')
  form.className = 'name-panel character-panel'
  form.setAttribute('aria-labelledby', 'np-title')
  form.innerHTML = characterForm()
  const input = form.querySelector('input') as HTMLInputElement
  // The name is typed into a real, visible field laid over the terminal's name box. iOS Safari
  // will not type into a field inside the clipped semantic form, so the input lives outside it.
  const nameField = document.createElement('div')
  nameField.className = 'name-field'
  nameField.append(input)
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); input.blur(); press('Escape'); return }
    if (e.key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      game.nameBuf = cleanName(input.value)
      input.blur()
      press('Enter')
    }
  })
  input.addEventListener('focus', () => { game.menuFocus = 'name:focus' })
  input.addEventListener('blur', () => { if (game.menuFocus === 'name:focus') game.menuFocus = null })
  const placeName = () => {
    const rows = game.mode === 'name' ? (game.menuTaps ?? []).filter(t => t.key === 'name:focus') : []
    const box = rows.length && cellRect ? cellRect(rows[0].x0! + 1, rows[0].x1! - 1, rows[Math.floor(rows.length / 2)].row) : null
    nameField.style.display = box ? 'block' : 'none'
    if (!box) return
    const s = nameField.style
    s.left = `${box.left}px`
    s.top = `${box.top}px`
    s.width = `${box.width}px`
    s.height = `${box.height}px`
    s.setProperty('--name-size', `${Math.max(16, Math.round(box.height * 0.62))}px`)
  }
  const blurb = form.querySelector('.blurb') as HTMLElement
  const kitHelp = form.querySelector('.kit-help') as HTMLElement
  const supplies = form.querySelector('.supplies') as HTMLElement
  const classBtns = [...form.querySelectorAll<HTMLButtonElement>('[data-cls]')]
  input.addEventListener('input', () => {
    const clean = cleanName(input.value)
    if (clean !== input.value) input.value = clean
    game.nameBuf = clean
  })
  // Keep the complete form reachable above a software keyboard, including Begin and Back.
  const vv = window.visualViewport
  const keyboard = () => {
    form.style.setProperty('--character-height', `${vv?.height ?? innerHeight}px`)
    form.style.setProperty('--character-top', `${vv?.offsetTop ?? 0}px`)
  }
  vv?.addEventListener('resize', keyboard)
  vv?.addEventListener('scroll', keyboard)
  window.addEventListener('resize', keyboard)
  keyboard()
  for (const b of classBtns) b.addEventListener('click', () => press(`name:class:${b.dataset.cls}`))
  // Each class chooses between two pairs of weapons; provisions come with either.
  const kitBtns = [...form.querySelectorAll<HTMLButtonElement>('[data-kit]')]
  for (const b of kitBtns) b.addEventListener('click', () => press(`name:kit:${b.dataset.kit}`))
  let lastKit = ''
  // No god, or one of the personal gods: the same optional variant as Settings.
  const godBtns = [...form.querySelectorAll<HTMLButtonElement>('[data-god]')]
  for (const b of godBtns) b.addEventListener('click', () => press(`name:god:${b.dataset.god}`))
  form.querySelector<HTMLButtonElement>('.roll')!.addEventListener('click', () => press('name:roll'))
  const sections = [...form.querySelectorAll<HTMLElement>('[data-step]')]
  const heading = form.querySelector('#np-title') as HTMLElement
  const progress = form.querySelector('.np-progress') as HTMLElement
  const begin = form.querySelector('.begin') as HTMLButtonElement
  form.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); input.blur(); press('Escape'); return }
    // Digits in the input are part of the name. Choice arrows belong to the focused group.
    if (!(e.target instanceof HTMLButtonElement) || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
    const group = e.target.closest('[role="group"]')
    if (!group) return
    const buttons = [...group.querySelectorAll<HTMLButtonElement>('button:not([hidden])')]
    const step = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1
    const next = buttons[(buttons.indexOf(e.target) + step + buttons.length) % buttons.length]
    e.preventDefault()
    e.stopPropagation()
    next.focus()
    next.click()
  })
  ;(form.querySelector('.back') as HTMLButtonElement).addEventListener('click', () => press('Escape'))
  form.addEventListener('submit', e => {
    e.preventDefault()
    if (game.nameStepId === 'name') game.nameBuf = cleanName(input.value)
    press('Enter')
  })
  // ── The end of a run (portrait phones) ────────────────────────────────────────────────
  const end = document.createElement('section')
  end.className = 'end-panel'
  end.setAttribute('aria-labelledby', 'ep-title')
  end.innerHTML = `<h2 id="ep-title"></h2><div class="ep-lines"></div><div class="go"><button type="button" class="goon" hidden>Go on, below the Abzu</button><button type="button" class="heir" hidden>Your heir takes up the house</button>${WOLF ? '<button type="button" class="ep-journal">The journal</button>' : ''}<button type="button" class="again">Back to the title</button></div>`
  const endTitle = end.querySelector('h2') as HTMLElement
  const endLines = end.querySelector('.ep-lines') as HTMLElement
  const again = end.querySelector('.again') as HTMLButtonElement
  const heir = end.querySelector('.heir') as HTMLButtonElement
  end.querySelector<HTMLButtonElement>('.ep-journal')?.addEventListener('click', () => press('K'))
  again.addEventListener('click', () => press('Escape'))
  heir.addEventListener('click', () => press('Enter'))
  const goOn = end.querySelector('.goon') as HTMLButtonElement
  goOn.addEventListener('click', () => press('G'))
  // ── The story pages (portrait phones): Begin, and Back ──────────────────────────────────
  const intro = document.createElement('div')
  intro.className = 'intro-panel go'
  intro.innerHTML = '<button type="button" class="back">Back</button><button type="button" class="skip">Skip</button><button type="button" class="begin">Next</button>'
  const introBegin = intro.querySelector('.begin') as HTMLButtonElement
  const introSkip = intro.querySelector('.skip') as HTMLButtonElement
  // Back turns back a paragraph, and from the first leaves the page; Skip goes straight down.
  ;(intro.querySelector('.back') as HTMLButtonElement).addEventListener('click', () => press(game.introStep > 0 ? 'ArrowLeft' : 'Escape'))
  introSkip.addEventListener('click', () => press('Tab'))
  introBegin.addEventListener('click', () => press('Enter'))
  ui.append(menu, form, end, intro, nameField)
  // The terminal owns every visible word and target. These native controls remain available
  // to assistive technology and supply the phone keyboard without drawing another interface.
  const panels = [menu, form, end, intro]
  for (const panel of panels) {
    panel.classList.add('terminal-semantic')
    panel.style.cssText = 'position:fixed!important;width:1px!important;height:1px!important;left:50%!important;top:20%!important;padding:0!important;margin:0!important;overflow:hidden!important;clip-path:inset(50%)!important;opacity:0!important;pointer-events:none!important;'
    panel.addEventListener('focusin', event => {
      const target = event.target as HTMLElement
      const key = target === input ? 'name:focus' : target.dataset.cls ? `name:class:${target.dataset.cls}` : target.dataset.kit ? `name:kit:${target.dataset.kit}` : target.dataset.god ? `name:god:${target.dataset.god}` : target.dataset.key
      game.menuFocus = key ?? null
    })
    panel.addEventListener('focusout', event => { if (!panel.contains(event.relatedTarget as Node | null)) game.menuFocus = null })
  }
  cont.dataset.key = 'c'
  fresh.dataset.key = 'n'
  form.querySelector<HTMLElement>('.begin')!.dataset.key = 'Enter'
  form.querySelector<HTMLElement>('.back')!.dataset.key = 'Escape'
  introSkip.dataset.key = 'Tab'
  introBegin.dataset.key = 'Enter'
  const endJournal = end.querySelector<HTMLElement>('.ep-journal')
  if (endJournal) endJournal.dataset.key = 'K'
  again.dataset.key = 'Escape'
  heir.dataset.key = 'Enter'

  /** What the panel says: the epitaph, or the victory, with the run's numbers and its seed. */
  const endText = (): [string, string] => {
    const p = game.p
    const who = esc(p.name || 'Nobody')
    const nums = `<p class="sub">${p.turns} turns · ${p.kills} kills · ${p.gold} gold</p>`
    const seed = game.seed ? `<p class="sub">${esc(seedLine(String(game.seed)))}</p>` : ''
    if (WOLF) {
      // Selfawarewolf: the ending you reached, or the stone from her side.
      if (game.mode === 'won') {
        const said = game.ending === 'release' ? WOLF_ENDINGS.release : WOLF_ENDINGS.confront
        return [game.ending === 'release' ? 'You let her go' : 'You found them', said.map((l, i) => `<p>${esc(moodText(l, i === 0 ? game.endMood : 3))}</p>`).join('') + nums]
      }
      const stone = WOLF_EPITAPHS[game.depth] ?? WOLF_EPITAPHS[0] ?? []
      const line = stone.length ? stone[(p.turns + p.kills) % stone.length] : ''
      return [`Here lies ${who}`, `<p class="cause">${esc(moodText(line, 3))}</p><p class="sub">Stopped ${game.depth ? `at ${game.depth * 50} ft` : `on ${esc(game.townName())}`}.</p>${nums}`]
    }
    if (game.mode === 'won')
      return ['You have slain Enki', `<p>${who}, level ${p.lvl} ${esc(game.classDef.name)}, carries the me out of the deep water and home to Eridu.</p>${nums}${seed}`]
    const where = game.depth ? `at ${game.depth * 50} ft` : 'in Eridu'
    return [`Here lies ${who}`, `<p>The ${esc(game.classTitle())}, level ${p.lvl} ${esc(game.classDef.name)}.</p><p class="cause">Killed ${where} by ${esc(p.killedBy || 'the dark')}.</p>${nums}${seed}`]
  }

  let lastSummary: string | null | undefined
  let lastClass = ''
  let lastStep = ''
  let lastMode = ''
  let lastLines = ''
  return {
    /** Brings up the native keyboard without changing character choices. */
    focusName() {
      if (game.mode === 'name') input.focus()
    },
    update() {
      const mode = game.mode
      panels.forEach((panel, i) => {
        const active = i === 0 ? mode === 'title' : i === 1 ? mode === 'name' : i === 2 ? mode === 'dead' || mode === 'won' : mode === 'intro'
        panel.hidden = !active
        panel.style.setProperty('display', active ? 'block' : 'none', 'important')
      })
      if (lastMode === 'name' && mode !== 'name') input.blur()
      if (mode === 'title' && game.savedSummary !== lastSummary) {
        lastSummary = game.savedSummary
        cont.hidden = !lastSummary
        contNote.textContent = lastSummary ?? ''
        fresh.classList.toggle('lead', !lastSummary)
      }
      placeName()
      if (mode === 'name') {
        const step = game.nameStepId
        if (lastMode !== 'name' || step !== lastStep) {
          lastStep = step
          form.scrollTop = 0
          for (const section of sections) section.hidden = section.dataset.step !== step
          heading.textContent = NAME_HEADINGS[step]
          const steps = game.nameSteps()
          progress.textContent = steps.length > 1 ? `Page ${Math.min(game.nameStep, steps.length - 1) + 1} of ${steps.length}` : ''
          begin.textContent = game.nameStep >= steps.length - 1 ? 'Begin' : 'Next'
          if (step === 'name' && matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true })
          else if (step !== 'name' && document.activeElement === input) input.blur()
        }
        const god = game.nameChoice('god')
        for (const b of godBtns) {
          const chosen = String(b.dataset.god === god)
          if (b.getAttribute('aria-pressed') !== chosen) b.setAttribute('aria-pressed', chosen)
        }
        if (lastMode !== 'name' || (document.activeElement !== input && input.value !== game.nameBuf)) input.value = game.nameBuf
        if (game.classChoice !== lastClass) {
          lastClass = game.classChoice
          for (const b of classBtns) b.setAttribute('aria-pressed', String(b.dataset.cls === lastClass))
          const cls = CLASSES[game.classChoice]
          blurb.textContent = [cls.blurb, ...(!WOLF ? [cls.rangedPerk] : [])].join(' ')
        }
        const kitState = `${game.classChoice}|${game.kitChoice}`
        if (kitState !== lastKit) {
          lastKit = kitState
          const cls = CLASSES[game.classChoice]
          const kits = cls.kits
          const kit = kits[game.kitChoice] ?? kits[0]
          kitHelp.textContent = kitGuidance(cls, kit)
          supplies.textContent = `Included: ${kitSupplies(cls, kit)}`
          kitBtns.forEach((b, i) => {
            b.textContent = kits[i] ? kitName(kits[i]) : ''
            b.hidden = !kits[i]
            b.setAttribute('aria-pressed', String(i === game.kitChoice))
          })
        }
      }
      if (mode === 'intro') {
        intro.querySelector<HTMLElement>('.back')!.dataset.key = game.introStep ? 'ArrowLeft' : 'Escape'
        // Next until the last paragraph, which begins; Skip is not needed there.
        const last = game.introStep >= game.introPages() - 1
        const label = !last ? 'Next' : game.introKind === 'legacy' ? 'Your heir steps out' : 'Begin the descent'
        if (introBegin.textContent !== label) introBegin.textContent = label
        introSkip.hidden = last
      }
      if (mode === 'dead' || mode === 'won') {
        const [title, lines] = endText()
        if (endTitle.textContent !== title) endTitle.textContent = title
        // Compared with what was last written, not innerHTML (the browser rewrites that), so the live region speaks once.
        if (lines !== lastLines) endLines.innerHTML = lastLines = lines
        end.classList.toggle('won', mode === 'won')
        end.classList.toggle('heir-waits', game.heirWaiting)
        heir.hidden = !game.heirWaiting
        goOn.hidden = WOLF || game.mode !== 'won'
        // Keys are ignored for a moment after the end, so a held key does not skip it.
        again.disabled = heir.disabled = Date.now() - game.deathAt <= 1200
      }
      lastMode = mode
    },
  }
}
