// First: lays the build's game pack over the data before anything reads it (Naqbu has none).
import './game/packs/apply'
import { mountTutorialTip } from './tutorialUi'
import './styles/main.css'
import { COLS, F, ROWS, Term, textHook, glyphHtml, POTION_GLYPH, SCROLL_GLYPH } from './core/term'
import { SLOT_COUNT, clearRun, deleteSlot, loadMeta, loadRun, loadSettings, readSlot, replaceSaves, saveMeta, saveRun, saveSettings, writeSlot } from './core/save'
import { SAVE_FILE_MAX_BYTES, makeSaveFile, readSaveFile, saveFileName } from './core/savefile'
import { isSaveData } from './game/persist'
import { cloneData } from './core/clone'
import { Synth } from './fx/audio'
import { themeFor } from './game/data/levels'
import { MONSTER_BY_ID } from './game/data/monsters'
import { C, Game, TITLE_CHOICE, TITLE_KEYS_ROW, titleKeys } from './game/game'
import { MESSAGE_HINT, TITLE_FOOT_LINKS, TITLE_LICENSE, drawGame, settleTitle, titleLinkRow, titleLinkX, townSparks } from './game/view'
import { createTerminal, sceneEvent } from './runtime'
import { FxLayer, type CellFx } from './anim/layer'
import { formSheet } from './anim/sheet'
import { LOOK_REGION, lookFx, type LookDef, type LookEnv } from './anim/look-kit'
import { LOOKS as DEPTH_LOOKS } from './anim/looks'
import { necklace } from './anim/looks-necklace'
import { LOOKS as SCREEN_GRADES } from './render/looks'
import { arriveStyle, placeStyle } from './game/style'
import { litMask } from './game/lit'
import { createMobStyles } from './anim/mobstyles'
import { itemShape } from './anim/item-shapes'
import { objectFrame } from './anim/object-frame'
import { ITEM_BY_ID } from './game/data/items'
import { decodeText } from './anim/decode'
import { TEXT_STYLE_BY_LABEL } from './anim/textfx'
import { WOLF } from './game/pack'
import { MapZoom, ZOOM_KEY, doubleTap, firstMarshFocusUntil, firstMarshFrame, openFloor, wheelPixels, type Tap } from './zoom'
import { moodNow, moodSource } from './game/moodtext'
import { createSanity } from './fx/sanity'
import { placeArrival } from './anim/arrivals'
import { inkFx, sunSweepFx } from './anim/clockfx'
import { SPELLBOOK } from './anim/spells-book'
import { playFlourish } from './anim/spell-flourish'
import { FRAME_MORPH, isTablet, MENU_MORPH, menuPresentation, menuSnapshot, menuTransition, SPLIT_FLAP } from './menuTransitions'

const SPELL_BY_LABEL = new Map(SPELLBOOK.map(s => [s.label, s]))

/**
 * Depth emblems, once shown turning in a small frame on each descent. None now: arriving is the
 * floor's own letter morph, and at 200 ft a road on the map (anim/arrivals.ts). The
 * framed object is kept for upgrades.
 */
const LEVEL_EMBLEMS: Record<number, string> = {}

/** Screens where the map shows, so a place's look is worn. */
const PLACE_MODES = new Set(['play', 'dir', 'stairs'])
/** How far a screen grade replaces the colors: enough to set the mood, not enough to hide a monster's color. */
const GRADE_MIX = 0.6
/** Selfawarewolf: the screen grade for each mood, low to high, and how strongly it takes the screen. */
const MOOD_GRADES = ['ink', 'basalt', 'none', 'sunset', 'carnelian']
const MOOD_GRADE_MIX = [0.85, 0.6, 0.6, 0.55, 0.75]
/** Selfawarewolf: racing, swells come soon and often (seconds). */
const WOLF_SWELL = { first: [6, 14] as const, between: [14, 30] as const }
import { fireGlyph, menuRowsForFold, mountPortraitControls, pixelIcon, quickUse } from './mobile'
import { mountTitleMenu } from './titleMenu'
import { mountScreenReader } from './screenReader'
import { watchTapEnd } from './tapEnd'
import { createBot, createHostBridge, createWatchClock, readLaunch } from './watch'
import { captionRows, createAttract } from './attract'
import { APP_STORE, EMBEDDED, SAVED_HERE, SHELL, STORE_BUILD, TEST_HANDLE } from './channel'
import { SWELL } from './render/swell'
import { refreshApp } from './refreshApp'
import { watchForUpdates } from './updateCheck'
import { watchViewport } from './viewport'
import { bannerLayout } from './banner'
import { createLiveRegions } from './liveRegions'

function hash(i: number): number {
  const s = Math.sin(i * 12.9898) * 43758.5453
  return s - Math.floor(s)
}

/** Sound is off for now; the synth stays in place so it can come back by flipping this. */
const AUDIO_ENABLED = false

async function boot(): Promise<void> {
  const ui = document.getElementById('ui') as HTMLElement
  const terminal = await createTerminal(document.getElementById('game') as HTMLCanvasElement)
  if (!terminal) {
    // Say what went wrong and what to try, and offer the pages that work without it.
    const offered = (() => { try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false } })()
    // A downloaded app has no other browser to suggest and no field guide beside it.
    ui.innerHTML = SHELL ? `<div class="fatal" role="alert"><div>
      <h1>Naqbu cannot draw here</h1>
      <p>Naqbu draws its terminal with the system's web view, and it would not start here.</p>
      <p>${APP_STORE ? 'Updating to the latest iOS or iPadOS often helps.' : "Updating the system's web view (on Android: Android System WebView, in the Play Store) often helps."}${STORE_BUILD ? '' : ' The game also plays in a browser at naqbu.com.'}</p>
    </div></div>` : `<div class="fatal" role="alert"><div>
      <h1>Naqbu cannot draw here</h1>
      <p>${offered ? 'This browser has WebGL2, but it would not start the terminal.' : 'Naqbu draws its terminal with WebGL2, and this browser did not offer it.'}</p>
      <ul>
        <li>In Firefox, turn on hardware acceleration (Settings, Performance) and check that about:support shows WebGL 2 as available. Updating the graphics driver often helps.</li>
        <li>A recent Chrome, Edge or Safari, on a computer or a phone, also works.</li>
      </ul>
    </div></div>`
    return
  }
  // The terminal's canvas: a fresh one when the plain terminal had to replace the first.
  const { scene, canvas } = terminal
  // Installed or in a tab, the game keeps working offline after one visit online. Not in the itch
  // build, which another site serves (src/service-worker.js).
  if (import.meta.env.PROD && !EMBEDDED && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => { /* the game plays the same without it */ })
  }
  // Character effects drawn over the terminal (for now, the title page forming out of its sheet).
  const fx = new FxLayer()
  const meta = loadMeta()
  const settings = loadSettings()
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)')
  let hostReducedMotion = false
  const reduced = () => motionQuery.matches || hostReducedMotion
  const quiet = () => settings.calm || settings.cleanDisplay === true || reduced()
  const game = new Game(meta)
  // The settings screen changes these in place; 'prefs' events apply and save them.
  game.prefs = settings
  const term = new Term()
  const audio = new Synth()
  audio.setMuted(!AUDIO_ENABLED || settings.muted)
  const applyMotion = () => {
    game.reducedMotion = reduced()
    scene.cleanDisplay = settings.cleanDisplay === true
    scene.intensity = quiet() ? 0.35 : 1
    fx.calm = quiet()
    if (quiet()) {
      if (settings.cleanDisplay) fx.stop()
      scene.snapMorph()
    }
  }
  // Water swells change the view only. The renderer never relocates actual loot.
  let swellLevel = false
  let nextSwell = -1
  /** The swell's countdown, paused off the map (a menu, a prompt): ms left, and the level it was for. */
  let swellLeft = -1
  let swellLevelId: unknown = null
  applyMotion()
  motionQuery.addEventListener('change', applyMotion)
  let reveal = -1
  /** The first Reed Marsh arrival borrows a closer frame for its reveal, never the saved zoom. */
  let firstMarshFocus = -1
  /**
   * The effects clock, in milliseconds: it moves with each frame by at most a tenth of a second, so
   * a stall (the first frames compiling the shaders, a phone waking a background tab) never skips an
   * effect or the title's opening. Effects, the title and the arrival reveal all keep this time.
   */
  let fxNow = 0
  // ?seed=… replays a run; ?mode=ambient plays one by itself (see watch.ts).
  const launch = readLaunch(location.search)
  const from = new URLSearchParams(location.search).get('from')
  const ambientFromTitle = launch.watch && !launch.chrome && from === 'title'
  const ambientReturn = !launch.watch && from === 'ambient'
  if (ambientReturn) {
    const url = new URL(location.href)
    url.searchParams.delete('from')
    history.replaceState(history.state, '', url)
    settleTitle(fxNow)
  }
  const ambientPage = (watch: boolean) => {
    const url = new URL(location.href)
    for (const key of ['mode', 'chrome', 'from']) url.searchParams.delete(key)
    if (watch) { url.searchParams.set('mode', 'ambient'); url.searchParams.set('chrome', '0'); url.searchParams.set('from', 'title') }
    else url.searchParams.set('from', 'ambient')
    return url.href
  }
  if (launch.seed && !launch.watch) game.nextSeed = launch.seed
  /** A watching run never saves and never counts toward the player's deaths or wins. */
  let watching = launch.watch
  const watchMeta = launch.watch ? JSON.stringify(meta) : null
  let lastMode = game.mode
  // The title page settles out of a still field of script, once, when the game opens (it starts on
  // the first frame, so loading does not eat it). A key finishes it and still counts; calm visuals
  // and a reduced-motion system setting skip it.
  /**
   * A turning object in a small frame near the hero, once round and then holding, for a few
   * seconds after `delay`. An upgrade passes its tier, so the frame takes that color. It is
   * dropped while a monster is in view, so it never covers a fight; any key ends it.
   */
  // Where the frame went while it plays: a zoomed desktop widens its view to keep all of it in sight.
  let framedBox: { x0: number; y0: number; x1: number; y1: number } | null = null
  /** The frame now playing, so a tap on it can put it away (and not walk to the map under it). */
  let frameFx: CellFx | null = null
  /** Whether the last frame showed it, so its arrival and departure can morph. */
  let frameWasUp = false
  const showObject = (shape: string, title: string, caption: string, delay: number, tier?: number) => {
    framedBox = null
    fx.play(frameFx = objectFrame({
      shape, title, caption, delay, tier, aspect: terminal.atlas.aspect,
      quiet: () => !!game.lv && !game.lv.monsters.some(m => m.hp > 0 && !game.isTameDog(m) && game.monsterVisible(m)),
      hero: () => (game.lv ? { x: game.cellX(game.p.x), y: game.cellY(game.p.y) } : null),
      // Inside what is on screen: a phone's window of the map, or a zoomed desktop.
      view: () => scene.visibleCells(),
      placed: r => (framedBox = r),
      emit: (x, y, p) => scene.particle(x, y, p),
    }), fxNow)
  }

  // Depth looks from the lab, worn in the game: one per depth, and Eridu's grows with your level.
  const lookById = new Map<string, LookDef>([...DEPTH_LOOKS.map(l => [l.id, l] as [string, LookDef]), ['necklace', necklace()]])
  const lookEnv: LookEnv = {
    tune: () => ({ strength: 0.42, speed: 1, particles: 1, reach: 9 }),
    hero: () => (game.lv ? [game.cellX(game.p.x), game.cellY(game.p.y)] : null),
    emit: (x, y, p) => scene.particle(x, y, p),
    active: () => PLACE_MODES.has(game.mode),
  }
  /** The mode the last frame drew, so a change of screen can morph from it. */
  let frameMode = game.mode
  /** The menu page actually drawn, after the renderer has fitted its item pages. */
  let menuShown = menuSnapshot(game)
  /** The picture the last frame left, so a reading screen can morph from it once its box is drawn. */
  const shownBefore = { glyph: new Float32Array(term.glyph.length), color: new Float32Array(term.color.length) }
  /** The story paragraph the screen shows, so turning the page morphs to the next. */
  let introStepShown = 0
  let lookId = ''
  /** The cells in the hero's light, for Dumuzi's dream. */
  const litCells = new Uint8Array(COLS * ROWS)
  let mobsOn = false
  let sheetPending = game.mode === 'title' && !watching && !quiet() && !ambientReturn
  let titleFlipPending = ambientReturn && !quiet()
  let banner = ''
  let bannerUntil = 0

  /** The screen a notice was said on, and until when it shows whatever screen follows. */
  let bannerMode = game.mode
  let bannerBrief = 0
  /** Says a notice to a screen reader too (set once the live regions exist, further down). */
  let sayNotice = (_text: string) => {}
  /** Empties what a screen reader was last told, once a run has been restored. */
  let saidRestored = () => {}
  const note = (s: string) => {
    banner = s
    sayNotice(s)
    bannerBrief = fxNow + 1600
    // Long enough to read while the player stays on that screen: a failed load explains itself
    // in a sentence or two.
    bannerUntil = fxNow + Math.max(1600, s.length * 55)
    bannerMode = game.mode
  }
  /** The notice on the last rows in view, wrapped to the columns in view (src/banner.ts). */
  const drawBanner = () => {
    const { x0, x1, top, lines } = bannerLayout(banner, scene.visibleCells())
    // More than one row: clear them first, so the words are not tangled with a frame or the log.
    if (lines.length > 1) term.fill(x0, top, x1 - x0, lines.length)
    lines.forEach((line, i) => term.text(Math.max(0, x1 - line.length), top + i, line, 0x9fe8b0, F.UI))
  }

  // ── Save files (Settings 7 and 8): the game and the character, out to a file and back ──
  const exportSaves = (live = false) => {
    // A living hero is exported as it stands now: the autosave can be a few turns behind.
    const living = ownsRun() && !!game.p && !!game.lv && game.p.hp > 0
    if (live && !living) {
      game.lessonNotice = 'This run cannot be exported here.'
      return
    }
    const current = living ? game.serialize() : null
    if (live && !isSaveData(current)) { game.lessonNotice = 'Export failed. Keep this game open.'; return }
    const snapshot = isSaveData(current) ? current : loadRun()
    const file = makeSaveFile(snapshot, meta, new Date())
    const text = JSON.stringify(file)
    // The Android app's page cannot download a file, so the app is handed it and asks where to keep
    // it (shells/android). Everywhere else the browser downloads it.
    const shell = (window as unknown as { NaqbuShell?: { saveFile(name: string, text: string): void } }).NaqbuShell
    if (shell) {
      shell.saveFile(saveFileName(file), text)
      if (live) game.lessonNotice = 'Choose where to keep the file.'
      note(file.run ? `Saving a copy: ${file.run.p.name} and family record` : 'Saving a copy: family record (no run under way)')
      return
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = saveFileName(file)
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    if (live) game.lessonNotice = 'Download started. Keep the file.'
    note(file.run ? `Download started: ${file.run.p.name}, ${file.run.lv.depth ? `${file.run.lv.depth * 50} ft` : 'town'}, and family record` : 'Download started: family record (no run under way)')
  }
  /**
   * Put a read save (a file, or a slot) in place of the run and family record in this browser:
   * restore the whole descent in a test game first, ask when `ask` (a file; a slot has asked
   * already), then replace both together. True when it was loaded.
   */
  const applySave = (read: Extract<ReturnType<typeof readSaveFile>, { ok: true }>, ask: boolean): boolean => {
    try {
      if (read.run) new Game(cloneData(read.meta)).restore(cloneData(read.run))
    } catch {
      note('That saved run could not be restored. Your saved game has not changed.')
      return false
    } finally {
      // A test restoration must not become the source of Selfawarewolf's changing words.
      if (WOLF) moodSource(() => game.moodLv())
    }
    if (ask && !confirm(`Load ${read.summary}?\n\nThis replaces the run and the record (deaths, wins, the estate) saved ${SAVED_HERE}.`)) return false
    const result = replaceSaves(read.run, read.meta)
    if (result !== 'saved') {
      note(result === 'failed' ? `The load failed: ${SHELL ? 'the app' : 'this browser'} could not keep the file. Your saved game has not changed.` : 'The load failed and the family record could not be put back. Keep your save file and try loading it again.')
      return false
    }
    ownedRunId = null
    game.auto = null
    game.events.length = 0
    if (game.mode !== 'saves') game.mode = 'title'
    for (const k of Object.keys(meta)) delete (meta as unknown as Record<string, unknown>)[k]
    Object.assign(meta, read.meta)
    processEvents()
    refreshSaved()
    saidRestored()
    return true
  }
  /**
   * Save slots (the title's Saves screen): each holds what an export file holds, the run and the
   * family record, in this browser. Loading one goes through the same checks as loading a file.
   */
  const readSlots = () => {
    game.slots = Array.from({ length: SLOT_COUNT }, (_, i) => {
      const text = readSlot(i + 1)
      if (!text) return null
      const read = readSaveFile(text)
      let savedAt = ''
      try { savedAt = String((JSON.parse(text) as { exportedAt?: unknown }).exportedAt ?? '') } catch { /* shown without a time */ }
      return { summary: read.ok ? read.summary : 'An unreadable save', savedAt }
    })
  }
  const slotAction = (op: 'slots' | 'slot-save' | 'slot-load' | 'slot-delete', n: number) => {
    if (op === 'slot-save' && n >= 1) {
      if (ownsRun() && game.p && game.p.hp > 0) persist()
      const file = makeSaveFile(loadRun(), meta, new Date())
      game.slotNotice = writeSlot(n, JSON.stringify(file))
        ? `Saved to slot ${n}: ${file.run ? `${file.run.p.name}, and the family record` : 'the family record'}.`
        : `${SHELL ? 'There is' : 'This browser has'} no room for the save. Export it as a file instead, in Settings.`
    } else if (op === 'slot-load' && n >= 1) {
      const text = readSlot(n)
      const read = text ? readSaveFile(text) : null
      if (!read || !read.ok) game.slotNotice = 'That slot could not be read. Nothing has changed.'
      else if (applySave(read, false)) {
        game.slotNotice = `Loaded slot ${n}.${read.run ? ' Continue, on the title, plays it.' : ''}`
        game.slotOpen = null
      } else game.slotNotice = 'That slot could not be loaded. Nothing has changed.'
    } else if (op === 'slot-delete' && n >= 1) {
      deleteSlot(n)
      game.slotNotice = `Slot ${n} is empty now.`
      game.slotOpen = null
    }
    readSlots()
  }
  const loadSaves = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/json,.json'
    // iOS (Safari and the iPhone app) tells a picked file only to a field that is in the page.
    input.hidden = true
    document.body.append(input)
    input.addEventListener('cancel', () => input.remove())
    input.addEventListener('change', async () => {
      const f = input.files?.[0]
      input.remove()
      if (!f) return
      let text: string
      try { text = f.size > SAVE_FILE_MAX_BYTES ? '' : await f.text() } catch {
        note('That file could not be read. Your saved game has not changed.')
        return
      }
      const read = f.size > SAVE_FILE_MAX_BYTES ? { ok: false as const, why: 'That file is too large to be a Naqbu save.' } : readSaveFile(text)
      if (!read.ok) {
        note(read.why)
        return
      }
      if (applySave(read, true)) note(read.run ? 'game and character loaded' : 'character loaded')
    })
    input.click()
  }

  // ── Persistence: one autosave slot that survives reloads ─────────────────────────────
  const refreshSaved = () => {
    const d = loadRun()
    game.savedSummary = isSaveData(d) ? d.summary : null
  }
  let lastSavedTurn = -1
  /** Only the player's current descent may write the run slot. Title demos never own it. */
  let ownedRunId: string | null = null
  const ownsRun = () => !watching && ownedRunId !== null && ownedRunId === game.runId
  const persist = (): boolean => {
    if (!ownsRun() || !game.p || !game.lv || game.p.hp <= 0) return false
    const saved = saveRun(game.serialize())
    if (saved) lastSavedTurn = game.p.turns
    return saved
  }
  /** Follows a link as a tap on one would, so the browser or the app decides what opens it. */
  const openLink = (href: string) => {
    const a = document.createElement('a')
    a.href = href
    if (/^https?:/.test(href)) { a.target = '_blank'; a.rel = 'noopener' }
    a.hidden = true
    document.body.append(a)
    a.click()
    a.remove()
  }
  let refreshing = false
  const refresh = async (auto = false) => {
    if (refreshing || watching) return
    refreshing = true
    try {
      await refreshApp({
        url: location.href, fetch: window.fetch.bind(window), packaged: SHELL,
        save: () => !ownsRun() || persist(),
        notice: text => { game.refreshNotice = text },
        navigate: url => location.replace(url),
        // Opened on its own from the title: if the player has moved on meanwhile, leave them be.
        proceed: auto ? () => game.mode === 'title' : undefined,
      })
    } finally { refreshing = false }
  }
  refreshSaved()
  // A newer build is live: on the title, open it now (the run is saved first, as Refresh App
  // does); in a run, say so once and leave it to Refresh App, so play is never cut short.
  // A build served elsewhere (itch, a downloaded app) is replaced whole, never refreshed from here,
  // and itch's copy carries no release.json to ask.
  if (import.meta.env.PROD && !watching && !EMBEDDED) watchForUpdates({
    build: __BUILD__,
    fetch: window.fetch.bind(window),
    onNewer: () => {
      if (game.mode === 'title') void refresh(true)
      else game.say('A newer version of the game is ready. Refresh App (in More, or Settings) opens it, and keeps your run.', C.ui)
    },
  })
  // A new game over a saved run retires it: the game reads it to pass its estate on.
  game.savedRun = () => {
    const d = loadRun()
    return isSaveData(d) ? d : null
  }
  /**
   * Saving can fail (a private window, or storage full). Say so once per session, or every time
   * the player asked for the save, rather than letting a run silently fail to survive a reload.
   */
  let saveWarned = false
  const saveFailed = (asked: boolean) => {
    if (saveWarned && !asked) return
    saveWarned = true
    game.sys(SHELL ? 'The save failed: the app could not keep your run (storage may be full). It will not survive a restart.' : 'The save failed: this browser is not keeping your run (a private window, or storage is full). It will not survive a reload.')
  }
  /**
   * A run has ended, in death or victory: write down what it leaves (the death or the win, the
   * estate and the house), and only then clear the run it came from. If the record cannot be kept,
   * the saved run stays, so a reload finds the hero's last save and not an empty slot with nothing
   * passed on; the end screen and the log say so.
   */
  const endRun = () => {
    ownedRunId = null
    if (saveMeta(meta)) {
      clearRun()
      game.savedSummary = null
      return
    }
    const why = SHELL ? 'The family record was not saved (storage may be full).' : 'The family record was not saved (a private window, or storage is full).'
    game.endNotice = `${why} ${isSaveData(loadRun()) ? 'Your last save was kept.' : `It will not survive a ${SHELL ? 'restart' : 'reload'}.`}`
    game.sys(game.endNotice)
  }
  const onHide = () => {
    persist()
  }
  window.addEventListener('pagehide', onHide)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && onHide())
  // ── Announcements: messages for screen readers, and optional visual cues ─────────────
  const live = (politeness: 'polite' | 'assertive') => {
    const el = document.createElement('div')
    el.className = 'sr-only'
    el.setAttribute('aria-live', politeness)
    el.setAttribute('role', politeness === 'assertive' ? 'alert' : 'log')
    ui.append(el)
    return el
  }
  const srLog = live('polite')
  const srAlert = live('assertive')
  // A new hero, another run taken up, or the same run restored: "You died" and an old low-health
  // warning were said to the last one, and a screen reader must not hear them now (src/liveRegions.ts).
  const said = createLiveRegions(srLog, srAlert)
  const announceMessages = () => said.messages(game.runId, game.msgs)
  sayNotice = text => said.notice(text)
  saidRestored = () => said.restored(game.runId)
  const cueEl = document.createElement('div')
  cueEl.className = 'cue'
  cueEl.setAttribute('aria-hidden', 'true')
  ui.append(cueEl)
  let cueTimer = 0
  const showCue = (text: string, tone: string) => {
    if (tone !== 'good') said.alert(text)
    if (!settings.cues) return
    cueEl.textContent = text
    cueEl.dataset.tone = tone
    cueEl.classList.add('on')
    clearTimeout(cueTimer)
    cueTimer = window.setTimeout(() => cueEl.classList.remove('on'), 1700)
  }

  // From the clocks (anim/clockfx.ts), in the places they suit. Each takes the map's effect slot
  // only when no spell is playing there, so a spell is never cut short.
  /** Places with water in them: 100 ft's seeps, the River Hubur, the Waters of Death, the Abzu. */
  const WATER_DEPTHS = new Set([2, 5, 8, 10])
  /** When Šamaš next passes below at 300 ft, the Path of the Sun (effects clock, ms), or -1. */
  let samasAt = -1
  const spill = (x: number, y: number, ink: 'bitumen' | 'blood') => {
    if (quiet() || fx.playing('map') || !game.lv) return
    fx.play(inkFx({ cx: game.cellX(x), cy: game.cellY(y), seed: Math.floor(Math.random() * 1e6), ink }), fxNow)
  }

  const processEvents = () => {
    // Drain until empty: handling one event can queue more (restoring a save queues the level
    // arrival), and those must run now, not on the next keystroke.
    for (let e = game.events.shift(); e; e = game.events.shift()) {
      sceneEvent(scene, game, e)
      switch (e.t) {
        case 'save':
          if (ownsRun() && !persist()) {
            // A failed Save and Quit leaves the living hero open so the player can try again.
            if (game.mode === 'title') game.mode = 'play'
            saveFailed(!e.quiet)
          }
          break
        case 'load': {
          const d = loadRun()
          try {
            if (!isSaveData(d)) throw new Error('Damaged save')
            game.restore(d)
            ownedRunId = watching ? null : game.runId
            lastSavedTurn = game.p.turns
            // The run kept from before may be the one whose end was just announced.
            saidRestored()
          } catch {
            ownedRunId = null
            game.mode = 'title'
            game.savedSummary = null
            note(`That saved run could not be restored. It has been kept ${SAVED_HERE}.`)
          }
          break
        }
        case 'level':
          // Šamaš crosses the Path of the Sun as you arrive, once the place has settled (after
          // its emblem, when one turns).
          samasAt = e.depth === 6 ? fxNow + (e.first || e.via === 'down' ? 6500 : 2200) : -1
          // Going down a stair, the new level builds itself out of the old one's letters, each floor
          // its own way (style.ts arrive: a raster at 50 ft, a ripple at 100 ft, an implosion at
          // 500 ft...); recalled to town or back, they wind slowly in a spiral.
          // Calm and reduced motion keep the plain transition.
          if (e.via === 'down' || e.via === 'recall') {
            if (!quiet()) {
              scene.beginMorph(term, e.via === 'down' ? 1.2 : 2.8, e.via === 'down' ? arriveStyle(e.depth) : 'spiral')
            } else scene.levelTransition()
          }
          lastSavedTurn = -1
          audio.setChaos(themeFor(e.depth).chaos)
          if (e.depth === 1 && e.first && !quiet()) reveal = fxNow
          // A player's first descent gets a closer look at the Reed Marsh while its walls draw in.
          // It is a frame only: demos, restores and Selfawarewolf keep their own camera rules.
          firstMarshFocus = firstMarshFocusUntil(e.depth, e.first, e.via ?? '', ownsRun(), WOLF, quiet(), fxNow)
          // The road draws itself out at 200 ft on first arrival and each descent.
          // The Seven Gates have no overlay; no depth turns an emblem now.
          {
            const mark = e.first || e.via === 'down'
            const arrival = mark && game.lv ? placeArrival(e.depth, game.cellX(game.p.x), game.cellY(game.p.y)) : null
            if (arrival) fx.play(arrival, fxNow)
            else if (mark && LEVEL_EMBLEMS[e.depth]) showObject(LEVEL_EMBLEMS[e.depth], themeFor(e.depth).title, `${e.depth * 50} ft`, 1.6)
          }
          break
        case 'sound': audio.play(e.id); break
        case 'saves':
          if (e.op === 'export' || e.op === 'export-live') exportSaves(e.op === 'export-live')
          else if (e.op === 'load') loadSaves()
          else slotAction(e.op, e.slot ?? 0)
          break
        case 'refresh':
          void refresh()
          break
        case 'link':
          // A real link, followed as a tap on one would be: the privacy page opens outside the game.
          openLink(e.href)
          break
        case 'prefs':
          applyMotion()
          saveSettings(settings)
          if (!watching) saveMeta(meta)
          break
        case 'note':
          try { localStorage.setItem('selfawarewolf-note-v1', '1') } catch { /* remembered for this visit */ }
          break
        case 'zoom':
          if (document.body.classList.contains('portrait-touch')) mobile.zoom(e.step)
          else { const p = playerCell(); if (p) { zoom.wheel(e.step * 150, p.x, p.y, p); saveZoom() } }
          break
        case 'meta':
          if (ownsRun()) saveMeta(meta)
          break
        case 'cue': showCue(e.text, e.tone); break
        case 'upgrade': {
          // The new piece turns once in a small frame near you, in the color of its tier, then holds.
          const def = ITEM_BY_ID.get(e.id)
          const shape = def ? itemShape(def) : null
          if (shape) showObject(shape, 'Upgrade', e.name, 0, e.tier)
          break
        }

        case 'kill':
          // On the water levels the dead leave a cloud of ink in the black water.
          if (WATER_DEPTHS.has(game.depth)) spill(e.x, e.y, 'bitumen')
          break
        case 'hurt':
          // A heavy blow there, and your blood spreads on the current.
          if (WATER_DEPTHS.has(game.depth) && e.amount >= 1 / 6 && game.mode === 'play') spill(game.p.x, game.p.y, 'blood')
          break
        case 'identify':
          // The name settles out of unfamiliar script on the message line.
          fx.play(decodeText({ text: e.text, color: e.color }), fxNow)
          break
        case 'textfx': {
          // A message with its own text style from the lab (game.styled names which).
          const style = TEXT_STYLE_BY_LABEL.get(e.style)
          if (style) fx.play(style.make({ text: e.text, seed: Math.floor(Math.random() * 1e6) }), fxNow)
          break
        }
        case 'spell': {
          // The spell's look on the map, from the lab's spellbook; calm draws nothing.
          const info = SPELL_BY_LABEL.get(e.spell)
          if (info && game.lv) {
            const from = e.fx !== undefined && e.fy !== undefined ? { fromX: game.cellX(e.fx), fromY: game.cellY(e.fy) } : {}
            // A spell's power (0..1, a stronger potion) widens it and, near the top, turns it up.
            const power = e.power === undefined ? {} : { reach: 0.6 + 0.7 * e.power, strong: e.power >= 0.66 }
            fx.play(info.make({ cx: game.cellX(e.x), cy: game.cellY(e.y), ...from, ...power, seed: Math.floor(Math.random() * 1e6) }), fxNow)
            // Above the letters: a brief lens on the glass and a spiral of marks (anim/spell-flourish.ts).
            if (!quiet()) playFlourish(scene, e.spell, game.cellX(e.x), game.cellY(e.y))
          }
          break
        }
        case 'boss':
          audio.play('roar')
          break
        case 'die':
          audio.play('die')
          if (watching) break
          endRun()
          break
        case 'continue':
          // Go on after a victory: this tab owns the run again and keeps it, and the family record
          // (the victory's estate cleared, since this hero lives on) is written with it.
          if (watching) break
          ownedRunId = game.runId
          saveMeta(meta)
          persist()
          break
        case 'win':
          audio.setChaos(0)
          audio.play('win')
          if (watching) break
          endRun()
          break
      }
    }
    if (game.mode !== lastMode) {
      if (game.mode === 'title') {
        ownedRunId = null
        refreshSaved()
        audio.setChaos(0)
        scene.setTheme(themeFor(0))
      }
      // A run begins: from the name screen, or the tombstone's heir stepping out of the family home.
      if (!watching && (lastMode === 'name' || lastMode === 'intro' || lastMode === 'dead') && game.mode === 'play') {
        meta.lastName = game.p.name
        saveMeta(meta)
        ownedRunId = game.runId
        if (!persist()) saveFailed(false)
      }
      lastMode = game.mode
    }
    // Autosave every few turns and whenever the level changes (turn counter jumps are fine).
    if (ownsRun() && game.mode === 'play' && (lastSavedTurn < 0 || game.p.turns - lastSavedTurn >= 5 || game.p.turns < lastSavedTurn) && !persist()) saveFailed(false)
    game.tutorialOwner = ownsRun()
    if (game.p) announceMessages()
  }

  /** Reduced motion and event labels: flipped from a key, Settings or the phone's More. */
  const togglePref = (name: 'calm' | 'cues' | 'hints' | 'cleanDisplay') => {
    if (name === 'hints') { game.setHints(settings.hints === false); processEvents(); return }
    settings[name] = !settings[name]
    applyMotion()
    saveSettings(settings)
    if (name === 'calm') note(reduced() ? 'Reduced motion and effects: On (system setting)' : settings.calm ? 'Reduced motion and effects: On' : 'Reduced motion and effects: Off')
    if (name === 'cues') note(settings.cues ? 'Event labels: On' : 'Event labels: Off')
  }

  const finePointer = matchMedia('(pointer: fine)')
  const portraitQuery = matchMedia('(pointer: coarse)')
  /** A mouse or a trackpad, rather than a portrait phone. */
  const desktop = () => finePointer.matches && !portraitQuery.matches
  const onMap = () => game.mode === 'play' || game.mode === 'dir' || game.mode === 'stairs' || game.mode === 'look'
  const zoom = new MapZoom((() => {
    try { return localStorage.getItem(ZOOM_KEY) } catch { return null }
  })())
  const saveZoom = () => {
    try { localStorage.setItem(ZOOM_KEY, zoom.stored()) } catch { /* private mode keeps the zoom for this visit */ }
  }
  const playerCell = () => (game.p ? { x: game.cellX(game.mode === 'look' ? game.lookX : game.p.x), y: game.cellY(game.mode === 'look' ? game.lookY : game.p.y) } : null)

  const settleInput = () => {
    // Finish the old picture before acting; the same input still chooses its destination.
    fx.snap('arrival')
    if (fx.playing('screen') || isTablet(game.mode) || game.mode === 'look') fx.snap()
    scene.stopMarginSheet()
    scene.snapMorph()
  }
  const press = (k: string, shift = false, ctrl = false) => {
    if (k === 'name:focus') { titleMenu.focusName(); return }
    if (game.mode === 'title' && k.toUpperCase() === 'A') { location.assign(ambientPage(true)); return }
    if (firstMarshFocus >= 0 && onMap()) firstMarshFocus = -1
    settleInput()
    if (game.mode === 'play' || game.mode === 'title') {
      if (k === 'V' && game.mode === 'play') return togglePref('cues')
      if (k === 'F') return togglePref('calm')
    }
    // 0 returns the whole screen. A shop uses 0 to buy, and a name can contain it, so only on the map.
    if (k === '0' && desktop() && onMap()) {
      zoom.reset()
      saveZoom()
      return
    }
    game.key(k, shift, ctrl)
    processEvents()
  }

  // The first-visit note uses the same terminal as the rest of the game.
  if (WOLF && !watching) {
    try { if (localStorage.getItem('selfawarewolf-note-v1') !== '1') game.mode = 'note' } catch { game.mode = 'note' }
  }

  window.addEventListener('keydown', e => {
    audio.unlock()
    // A key during attract mode only wakes the screen.
    if (attract.poke(fxNow)) {
      e.preventDefault()
      return
    }
    if (watching) {
      if (!launch.chrome) {
        if (ambientFromTitle && e.key === 'Escape') { e.preventDefault(); location.replace(ambientPage(false)) }
        return
      }
      takeOver()
    }
    if (e.metaKey || e.altKey) return
    // A modifier on its own is not a key press (Shift alone used to start a new game).
    if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock', 'Fn'].includes(e.key)) return
    if (e.ctrlKey && !['p', 's', 'x'].includes(e.key.toLowerCase())) return
    const k = e.key
    // A focused page control (a sheet row, a title button) handles its own Enter and Space,
    // and a text field keeps every key; the game does not see them twice.
    const target = e.target instanceof Element ? e.target : null
    if (target?.closest('#ui input, #ui textarea')) return
    if (target?.closest('.name-panel') && ['PageUp', 'PageDown', 'Home', 'End'].includes(k)) return
    if ((k === 'Enter' || k === ' ') && target?.closest('#ui button, #ui a, #ui summary')) return
    // Page controls keep native focus navigation. Inside the desktop game Tab still changes menus.
    if (k === 'Tab' && (game.mode === 'title' || game.mode === 'name' || game.mode === 'history' || game.mode === 'lesson' || document.body.classList.contains('portrait-touch') || target?.closest('#ui button, #ui a, #ui summary, #ui .sr-screen'))) return
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab', 'Backspace', 'PageUp', 'PageDown', 'Home', 'End'].includes(k) || e.ctrlKey) e.preventDefault()
    press(k, e.shiftKey, e.ctrlKey)
  })

  // The existing Messages command also works as a native desktop button.
  const logButton = document.createElement('button')
  logButton.type = 'button'
  logButton.hidden = true
  logButton.className = 'log-open'
  logButton.textContent = MESSAGE_HINT.text
  logButton.setAttribute('aria-label', 'Messages')
  logButton.addEventListener('click', () => { audio.unlock(); press('M') })
  ui.append(logButton)
  const placeLogButton = () => {
    logButton.hidden = game.mode !== 'play' || !desktop() || watching || attract.stage !== 'off'
    if (logButton.hidden) return
    const left = scene.cellToScreen(MESSAGE_HINT.x - 0.5, MESSAGE_HINT.row)
    const right = scene.cellToScreen(MESSAGE_HINT.x + MESSAGE_HINT.text.length - 0.5, MESSAGE_HINT.row)
    const below = scene.cellToScreen(MESSAGE_HINT.x, MESSAGE_HINT.row + 1)
    const height = Math.max(32, Math.abs(below.y - left.y))
    // A zoom can move the command row off screen; its button must leave the Tab order too.
    logButton.hidden = left.x < 0 || right.x > innerWidth || left.y - height / 2 < 0 || left.y + height / 2 > innerHeight
    if (logButton.hidden) return
    Object.assign(logButton.style, { left: `${left.x}px`, top: `${left.y - height / 2}px`, width: `${right.x - left.x}px`, height: `${height}px` })
  }

  // Touch rail: the keyboard-only verbs as buttons, shown on coarse pointers during play.
  const rail = (side: string, keys: [string, string, string][]) => {
    const el = document.createElement('nav')
    el.className = `touch-rail ${side}`
    el.setAttribute('aria-label', side === 'left' ? 'Actions' : 'Items')
    for (const [k, glyph, label] of keys) {
      const b = document.createElement('button')
      b.type = 'button'
      b.setAttribute('aria-label', label)
      if (k === 'M') b.dataset.role = 'log'
      if (k === 'p') {
        // Only with the Gods and shrines variant and a god of your own (set each frame below).
        b.dataset.role = 'pray'
        b.hidden = true
      }
      b.innerHTML = `<b aria-hidden="true">${glyph.startsWith('<svg') ? glyph : glyphHtml(glyph)}</b><small aria-hidden="true">${label}</small>`
      b.dataset.key = k
      b.addEventListener('click', () => {
        audio.unlock()
        const key = b.dataset.key!
        // Quaff, read and cast use a lone choice at once, as on a portrait phone.
        if (key === 'q' || key === 'r' || key === 'c') quickUse(game, press, key)
        else press(key)
      })
      el.append(b)
    }
    ui.append(el)
  }
  // Stairs ask when you stop on them, so they need no button.
  rail('left', [['g', 'g', 'get'], ['d', 'd', 'drop'], ['R', 'R', 'rest'], ['s', '.', 'wait'], ['p', '☼', 'pray'], ['M', 'M', 'log'], ['?', '?', 'help']])
  rail('right', [['i', pixelIcon('pack'), 'pack'], ['q', POTION_GLYPH, 'quaff'], ['r', SCROLL_GLYPH, 'read'], ['E', ITEM_BY_ID.get('ration')!.glyph, 'eat'], ['w', '|', 'wield'], ['f', '}', 'fire'], ['x', 'x', 'use'], ['F', '≈', 'Reduced motion and effects']])
  // The title's controls: Continue and New game on touch screens, and Settings; on
  // portrait phones, a name field and class buttons too.
  // The name field sits over the terminal's name box once the screen has settled.
  const nameRect = (x0: number, x1: number, row: number) => {
    if (scene.morphing) return null
    const a = scene.cellToScreen(x0 - 0.5, row), b = scene.cellToScreen(x1 - 0.5, row)
    const h = Math.abs(scene.cellToScreen(x0, row + 1).y - a.y) * 1.5
    return { left: a.x, top: a.y - h / 2, width: b.x - a.x, height: h }
  }
  const titleMenu = mountTitleMenu(ui, game, k => {
    audio.unlock()
    press(k)
  }, nameRect)
  const screenReader = mountScreenReader(ui, game, k => {
    audio.unlock()
    press(k)
  })
  // Portrait phones get their own layout: a framed map, a status strip and a movement pad.
  const mobile = mountPortraitControls(ui, game, scene, {
    press,
    run: fn => {
      settleInput()
      fn()
      processEvents()
    },
    unlock: () => audio.unlock(),
    togglePref,
    framedBox: () => (fx.current('box') === frameFx ? framedBox : null),
    firstMarshFocus: () => firstMarshFocus >= fxNow,
  })

  const tutorialTip = mountTutorialTip(ui, game, press)

  // A tap acts when the finger lifts, and only if it did not move or turn into a pinch, so
  // zooming the map on a phone never sends the player walking. On a desktop the same movement
  // pans a zoomed view; a short click still travels, attacks or uses a menu.
  let down: { x: number; y: number; id: number; button: number } | null = null
  let lastTap: Tap | null = null
  // A finger's tap on a drawn control ends when it lifts; the browser's late mouse press is refused.
  const tap = watchTapEnd(canvas)
  watchViewport(() => {
    down = null
    lastTap = null
    zoom.release()
    canvas.style.cursor = ''
    mobile.cancelGestures()
    if (game.auto) game.disturb()
  }, () => {
    scene.resize()
    mobile.update()
  }, canvas)
  const dragPx = 12
  const cellScale = () => {
    const o = scene.cellToScreen(40, 15)
    const c = scene.cellToScreen(41, 15)
    const r = scene.cellToScreen(40, 16)
    return { x: c.x - o.x, y: r.y - o.y }
  }
  canvas.addEventListener('pointerdown', e => {
    audio.unlock()
    if (firstMarshFocus >= 0 && onMap()) firstMarshFocus = -1
    down = { x: e.clientX, y: e.clientY, id: e.pointerId, button: e.button }
    if (e.button !== 0 || !desktop() || !onMap()) return
    const p = playerCell()
    if (!p) return
    const s = cellScale()
    zoom.grasp(e.clientX, e.clientY, s.x, s.y, p)
    try { canvas.setPointerCapture(e.pointerId) } catch { /* the pointer can still pan inside the glass */ }
  })
  canvas.addEventListener('pointermove', e => {
    // The title's key line lights the word under the mouse.
    if (game.mode === 'title' && desktop()) {
      const cell = scene.pick(e.clientX, e.clientY)
      const span = cell && cell[1] === TITLE_KEYS_ROW ? titleKeys().spans.find(s => cell[0] >= s.x0 && cell[0] < s.x1) : undefined
      game.titleHover = span?.key ?? null
      canvas.style.cursor = span || (cell && cell[1] === TITLE_CHOICE.row && game.savedSummary) ? 'pointer' : ''
    }
    if (!down || down.id !== e.pointerId || down.button !== 0) return
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) <= dragPx) return
    if (watching || !desktop() || !onMap() || !game.p) return
    const p = playerCell()
    if (!p) return
    if (zoom.dragTo(e.clientX, e.clientY, p)) canvas.style.cursor = 'grabbing'
  })
  canvas.addEventListener('pointercancel', () => {
    down = null
    lastTap = null
    zoom.release()
    canvas.style.cursor = ''
  })
  canvas.addEventListener('pointerup', e => {
    const start = down
    down = null
    const dragged = zoom.dragging || (!!start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > dragPx)
    zoom.release()
    canvas.style.cursor = ''
    try { canvas.releasePointerCapture(e.pointerId) } catch { /* it was never captured */ }
    if (dragged) lastTap = null
    if (!start || start.id !== e.pointerId || mobile.pinching() || dragged) return
    if (watching) {
      if (!launch.chrome) {
        if (ambientFromTitle) location.replace(ambientPage(false))
        return
      }
      takeOver()
    }
    settleInput()
    const cell = scene.pick(e.clientX, e.clientY)
    if (!cell) {
      processEvents()
      return
    }
    const [col, row] = cell
    // A tap or click on the upgrade frame puts it away; the map under it does not take the tap.
    const box = framedBox && frameFx && fx.current('box') === frameFx ? framedBox : null
    if (game.mode === 'play' && box && col >= box.x0 && col < box.x1 && row >= box.y0 && row < box.y1) {
      fx.stop('box')
      frameFx = null
      lastTap = null
      return
    }
    const now = performance.now()
    // A second click on the same empty floor returns the whole screen, and stops travel the first click started.
    if (game.mode === 'play' && doubleTap(lastTap, col, row, now) && desktop() && zoom.cols < COLS) {
      game.disturb()
      zoom.reset()
      saveZoom()
      lastTap = null
      return
    }
    lastTap = { t: now, col, row, empty: openFloor(game, col, row) }
    const menuHit = game.menuTaps?.find(t => t.row === row && (t.x0 === undefined || col >= t.x0) && (t.x1 === undefined || col < t.x1))
    if (menuHit?.key === 'name:focus') { titleMenu.focusName(); return }
    if (game.mode === 'name' && menuHit && document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    if (menuHit?.key === 'A' && game.mode === 'title') return press('A')
    const screen = game.mode
    game.click(col, row)
    processEvents()
    tap.acted(e.pointerType, !!menuHit || game.mode !== screen)
  })
  // The wheel zooms toward the cursor. A trackpad pinch arrives as the same gesture, and the page stays put.
  window.addEventListener('wheel', e => {
    if (!desktop()) return
    e.preventDefault()
    const tag = e.target instanceof Element ? e.target.tagName : ''
    if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SUMMARY' || tag === 'SELECT') return
    if (game.mode === 'history' || game.menuPages) {
      if (e.deltaY) press(e.deltaY < 0 ? 'PageUp' : 'PageDown')
      return
    }
    if (!onMap() || !game.p) return
    const at = scene.cellAt(e.clientX, e.clientY)
    if (!at) return
    const p = playerCell()
    if (!p) return
    if (firstMarshFocus >= 0) firstMarshFocus = -1
    if (zoom.wheel(wheelPixels(e.deltaY, e.deltaMode, window.innerHeight), at.x, at.y, p)) saveZoom()
  }, { capture: true, passive: false })
  // Only the map owns pinch gestures. Text and controls retain the browser's zoom recovery.
  canvas.addEventListener('gesturestart', e => e.preventDefault(), { passive: false })
  canvas.addEventListener('gesturechange', e => e.preventDefault(), { passive: false })

  // ── Watch mode ────────────────────────────────────────────────────────────────────────
  let hostActive = true
  let density = 1
  const bot = createBot(game, seed => {
    game.newGame(bot.name(), seed, { inherit: false })
    processEvents()
  })
  const watchClock = createWatchClock(bot.step)
  const takeOver = () => {
    if (watchMeta) {
      for (const k of Object.keys(meta)) delete (meta as unknown as Record<string, unknown>)[k]
      Object.assign(meta, JSON.parse(watchMeta))
    }
    watching = false
    document.body.classList.remove('watching', 'no-chrome')
    ownedRunId = game.p && game.mode === 'play' ? game.runId : null
    audio.setMuted(!AUDIO_ENABLED || settings.muted)
    game.sys('You take over the descent.')
  }
  if (launch.watch) {
    document.body.classList.add('watching')
    if (!launch.chrome) document.body.classList.add('no-chrome')
    let hostSeed: string | null = launch.seed
    createHostBridge(state => {
      hostActive = state.active
      if (!hostActive) watchClock.reset()
      density = state.density
      audio.setMuted(!AUDIO_ENABLED || state.muted || settings.muted)
      hostReducedMotion = state.reducedMotion
      applyMotion()
      if (state.seed && state.seed !== hostSeed) {
        hostSeed = state.seed
        watchClock.reset()
        game.newGame(bot.name(), state.seed, { inherit: false })
        processEvents()
      }
    }, { muted: true, seed: launch.seed })
    game.newGame(bot.name(), launch.seed ?? undefined, { inherit: false })
    processEvents()
  }

  // ── Attract mode (src/attract.ts): short demos while the title sits idle ─
  /** The player's own state, put back when a demo ends: nothing a demo does is kept. */
  let kept: { meta: string; nextSeed: string | null; cls: typeof game.classChoice; god: typeof game.godChoice } | null = null
  // The title's footer links are drawn in the terminal; real links lie over them, so a
  // keyboard and a screen reader can follow them too.
  const titleLinks = TITLE_FOOT_LINKS.filter(line => line.href).map((line): { a: HTMLElement; line: typeof line } => {
    // In a downloaded app the license is a page of the game, with Back on it: followed as a link,
    // the text file would take the game's place in the window and an iPhone has no way back.
    if (SHELL && !WOLF && line === TITLE_LICENSE) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'title-link title-key'
      button.textContent = line.text
      button.addEventListener('click', () => press('title:license'))
      ui.append(button)
      return { a: button, line }
    }
    const a = document.createElement('a')
    a.className = 'title-link'
    a.href = line.href
    a.textContent = line.text
    if (/^https?:/.test(line.href)) {
      a.target = '_blank'
      a.rel = 'noopener'
    }
    ui.append(a)
    return { a, line }
  })
  const placeTitleLinks = () => {
    const show = game.mode === 'title' && attract.stage === 'off'
    for (const { a, line } of titleLinks) {
      a.hidden = !show
      if (!show) continue
      const n = [...line.text].length
      const x0 = titleLinkX(line)
      const row = titleLinkRow(line, document.body.classList.contains('portrait-touch'), game.menuRows)
      if (row < 0) { a.hidden = true; continue }
      const p0 = scene.cellToScreen(x0, row)
      const p1 = scene.cellToScreen(x0 + n - 1, row)
      const below = scene.cellToScreen(x0, row + 1)
      const w = n > 1 ? (p1.x - p0.x) / (n - 1) : 10
      const h = Math.max(12, below.y - p0.y)
      a.style.left = `${p0.x - w / 2}px`
      a.style.top = `${p0.y - h / 2}px`
      a.style.width = `${p1.x - p0.x + w}px`
      a.style.height = `${h}px`
    }
  }
  const attractLabel = document.createElement('div')
  attractLabel.className = 'attract-label'
  attractLabel.setAttribute('aria-hidden', 'true')
  ui.append(attractLabel)
  // Selfawarewolf's episodes at the ends of the mood (fx/sanity.ts); never in calm or reduced motion.
  // Selfawarewolf: whatever reaches the screen with a mood mark still in it reads in the mood you are in.
  if (WOLF) textHook.fn = moodNow
  const sanity = WOLF ? createSanity({ game, scene, fx, ui, canvas, quiet: () => quiet(), now: () => fxNow }) : null
  const attract = createAttract({
    allowed: () => game.mode === 'title' && !watching && !quiet() && !document.hidden && !fx.playing('screen'),
    demo: depth => {
      document.body.classList.add('attract', 'no-chrome')
      kept = { meta: JSON.stringify(meta), nextSeed: game.nextSeed, cls: game.classChoice, god: game.godChoice }
      watching = true
      ownedRunId = null
      game.newGame(bot.name(), undefined, { inherit: false })
      game.changeLevel(depth, 'down')
      game.mode = 'play'
      processEvents()
    },
    step: () => {
      if (game.mode === 'dead' || game.mode === 'won') return false
      // The demo's hero is kept on its feet and fed, the way the lab keeps its own.
      if (game.p.hp < game.p.mhp * 0.5) game.p.hp = game.p.mhp
      game.p.food = Math.max(game.p.food, 4000)
      const ms = bot.act()
      processEvents()
      return ms
    },
    title: () => {
      if (kept) {
        for (const k of Object.keys(meta)) delete (meta as unknown as Record<string, unknown>)[k]
        Object.assign(meta, JSON.parse(kept.meta))
        game.nextSeed = kept.nextSeed
        game.classChoice = kept.cls
        game.godChoice = kept.god
        kept = null
      }
      watching = launch.watch
      game.auto = null
      // The demo's own effects (an emblem turning, a spell, a decoding line) go with it.
      for (const region of ['box', 'map', 'message', 'screen'] as const) fx.stop(region)
      document.body.classList.remove('attract', 'no-chrome')
      if (!quiet()) scene.beginMorph(term, SPLIT_FLAP.seconds, SPLIT_FLAP.style, SPLIT_FLAP.ease)
      game.mode = 'title'
      settleTitle(fxNow)
      processEvents()
    },
  }, { idle: new URLSearchParams(location.search).has('attract') ? 3 : undefined })
  // A tap or click during attract mode only wakes the screen (the canvas never sees it); moving
  // the mouse just keeps the title from going idle.
  window.addEventListener('pointerdown', e => {
    if (!attract.poke(fxNow)) return
    e.stopPropagation()
    e.preventDefault()
  }, { capture: true })
  window.addEventListener('pointermove', () => attract.nudge(fxNow))

  let castShown = false
  let prayShown = false
  let fireShown = '}'
  let last = performance.now()
  let autoAcc = 0
  const frame = (wall: number) => {
    // Some browsers defer media-query change events; the next frame still honors the setting.
    if (game.reducedMotion !== reduced() || fx.calm !== quiet()) applyMotion()
    const dt = Math.max(0, Math.min(0.1, (wall - last) / 1000))
    last = wall
    fxNow += dt * 1000
    const now = fxNow
    if (firstMarshFocus >= 0 && (now >= firstMarshFocus || game.depth !== 1 || !onMap())) firstMarshFocus = -1
    attract.tick(now)
    if (launch.watch && watching) {
      autoAcc = 0
      if (watchClock.tick(wall, hostActive && !document.hidden, density)) processEvents()
    } else if (game.auto) {
      autoAcc += dt
      while (autoAcc > 0.035 && game.auto) {
        autoAcc -= 0.035
        game.autoStep()
        processEvents()
      }
    } else autoAcc = 0
    const portraitNow = portraitQuery.matches
    game.touchHints = portraitNow
    game.menuRows = portraitNow ? menuRowsForFold(innerWidth, innerHeight) : 30
    document.body.classList.toggle('portrait-touch', portraitNow)
    const previousMode = frameMode
    // Capture the title or map control before drawing hides it for the new screen.
    screenReader.rememberOpener()
    shownBefore.glyph.set(term.glyph)
    shownBefore.color.set(term.color)
    // Rare screens arrive as a letter morph from the screen before (the term still holds it): a
    // tombstone, and the town as a run begins. Calm visuals cut instead.
    if (game.mode !== frameMode) {
      lastTap = null
      const from = frameMode
      frameMode = game.mode
      const rare = (from === 'play' && game.mode === 'dead') || (from === 'name' && game.mode === 'play') || (from === 'dead' && game.mode === 'play') || (from === 'name' && game.mode === 'intro') || (from === 'dead' && game.mode === 'intro') || (from === 'intro' && game.mode === 'play')
      const still = quiet()
      if (rare && !still) scene.beginMorph(term, game.mode === 'dead' ? 1.6 : 1.1)
      // Victory: you come back up out of the deep. The Abzu's letters float off like smoke and the
      // victory screen rises into place from below (the lab's "Rise"), slowly.
      if (from === 'play' && game.mode === 'won' && !still) scene.beginMorph(term, 2.4, 'rise')
    }
    if (titleFlipPending) {
      titleFlipPending = false
      if (!quiet()) scene.beginMorph(term, SPLIT_FLAP.seconds, SPLIT_FLAP.style, SPLIT_FLAP.ease)
    }
    // The story turns a page like the first levels arrive: forward as the reed marsh draws itself,
    // a row at a time; back, its changed letters fade quickly. Calm visuals cut instead.
    if (game.mode === 'intro' && game.introStep !== introStepShown) {
      const forward = game.introStep > introStepShown
      introStepShown = game.introStep
      if (!quiet()) scene.beginMorph(term, forward ? 0.9 : MENU_MORPH.page.seconds, forward ? 'raster' : MENU_MORPH.page.style)
    } else if (game.mode !== 'intro') introStepShown = 0
    if (samasAt >= 0 && now >= samasAt && game.mode === 'play') {
      if (game.depth !== 6 || quiet()) samasAt = -1
      else if (!fx.playing('map')) {
        samasAt = -1
        fx.play(sunSweepFx({ cx: game.cellX(game.p.x), cy: game.cellY(game.p.y), seed: Math.floor(Math.random() * 1e6), emit: (x, y, p) => scene.particle(x, y, p) }), now)
      }
    }
    drawGame(term, game, settings.cleanDisplay ? 0 : now, portraitNow)
    const captionFoot = captionRows(attract.stage, document.body.classList.contains('portrait-touch'))
    if (captionFoot) term.fill(0, ROWS - captionFoot, COLS, captionFoot)
    // Reading screens and boxes change once drawn, when their box is known: a box over the map
    // fades inside its edges only; unchanged letters never join the morph (menuTransitions.ts).
    const drawnMenu = menuSnapshot(game)
    const tablet = menuTransition(menuShown, drawnMenu, quiet())
    if (tablet) scene.beginMorph(shownBefore, tablet.seconds, tablet.style, tablet.ease, tablet)
    menuShown = drawnMenu
    placeTitleLinks()
    const label = attract.stage === 'off' ? '' : `DEMO · ${themeFor(attract.depth).title} · ${attract.depth * 50} ft|${matchMedia('(pointer: coarse)').matches ? 'TAP TO PLAY' : 'PRESS ANY KEY'}`
    if (label !== attractLabel.dataset.text) {
      attractLabel.dataset.text = label
      const [what, prompt] = label.split('|')
      attractLabel.innerHTML = label ? `<span>${what}</span><b>${prompt}</b>` : ''
    }
    // Each place's own look: its depth's floor-and-wall look and a screen grade (game/style.ts).
    const style = PLACE_MODES.has(game.mode) && game.lv ? placeStyle(game.depth, game.p.lvl) : null
    scene.sandFloor = style?.look === 'sand'
    const wantLook = settings.cleanDisplay ? '' : style?.look ?? ''
    if (wantLook !== lookId) {
      lookId = wantLook
      const def = lookById.get(wantLook)
      if (def) fx.play(lookFx(def, lookEnv), now)
      else fx.stop(LOOK_REGION)
    }
    // Every monster's own style from the lab (anim/mobstyles.ts): a tint or pulse on its letter,
    // marks on the floor and walls it passes, a few particles. Only while the map is on screen.
    if ((!!style && !settings.cleanDisplay) !== mobsOn) {
      mobsOn = !!style && !settings.cleanDisplay
      if (mobsOn) fx.play(createMobStyles(game, scene), now)
      else fx.stop('mobs')
    }
    // The town's wisps and bubbles: particles rising off the roofs, never in place of a floor letter.
    if (style && game.mode === 'play') {
      for (const sp of townSparks(game)) {
        if (Math.random() > sp.rate * dt) continue
        scene.particle(sp.x + Math.floor(Math.random() * sp.w), sp.y, { glyph: sp.glyph, color: sp.color, life: 2.2 + Math.random(), vx: (Math.random() - 0.5) * 0.3, vy: -(0.5 + Math.random() * 0.3), scale: 0.8 })
      }
    }
    // Selfawarewolf: the mood grades the screen, not the place (grey low, warm high, the place's own level).
    const lv = game.moodLv()
    const grade = WOLF && style ? MOOD_GRADES[lv - 1] : style?.grade
    scene.tuning.look = style ? Math.max(0, SCREEN_GRADES.findIndex(l => l.id === grade)) : 0
    scene.tuning.lookMix = WOLF ? MOOD_GRADE_MIX[lv - 1] : GRADE_MIX
    // Its renderer theme: Dumuzi's dream at 150, 350 and 500 ft.
    // Parallax only on the water levels: the mouse's sway, a phone's tilt, and tipping the map.
    // A gentle drift where the place has one (100 ft), and a swell now and then on the heavy water levels.
    // Selfawarewolf: up, the view drifts; racing, it swells often; at either end, Dumuzi's dream.
    scene.drift = (WOLF ? lv === 4 && !!style : style?.drift) && game.mode === 'play' ? 1 : 0
    // A swell now and then, not often, on the heavy water levels (never in calm; paused off the map).
    const swellHere = (WOLF ? lv === 5 && !!style && game.depth > 0 : !!style?.swell) && game.mode === 'play' && !quiet()
    const swellTimes = WOLF ? WOLF_SWELL : SWELL
    // A new level starts the wait afresh; a menu or a prompt only pauses it.
    if (game.lv !== swellLevelId) {
      swellLevelId = game.lv
      swellLeft = -1
      if (swellLevel) nextSwell = now + 1000 * (swellTimes.first[0] + Math.random() * (swellTimes.first[1] - swellTimes.first[0]))
    }
    if (swellHere !== swellLevel) {
      swellLevel = swellHere
      if (swellHere) nextSwell = now + (swellLeft >= 0 ? swellLeft : 1000 * (swellTimes.first[0] + Math.random() * (swellTimes.first[1] - swellTimes.first[0])))
      else {
        swellLeft = nextSwell >= 0 ? Math.max(0, nextSwell - now) : -1
        nextSwell = -1
      }
    }
    if (swellLevel && nextSwell >= 0 && now >= nextSwell) {
      const amp = 0.45 + Math.random() * 0.55
      if (scene.startSwell({ amp, angle: Math.random() * Math.PI, heavy: amp >= SWELL.heavy })) {
        nextSwell = now + 1000 * (SWELL.seconds + swellTimes.between[0] + Math.random() * (swellTimes.between[1] - swellTimes.between[0]))
      }
    }
    scene.themes.relief = style?.theme === 'relief'
    scene.themes.dream = WOLF ? !!style && game.depth > 0 && (lv === 1 || lv === 5) : style?.theme === 'dream'
    sanity?.tick(now, lv)
    if (scene.themes.dream) scene.setLitMask(litMask(game, litCells))
    if (sheetPending) {
      sheetPending = false
      if (game.mode === 'title') {
        fx.play(formSheet(), now)
        if (!quiet()) scene.startMarginSheet()
      }
    }
    fx.calm = quiet()
    // A title button (New game, Settings) can leave the title mid-form; the sheet goes with it.
    if (game.mode !== 'title' && fx.playing('screen')) fx.snap()
    if (game.mode !== 'title' || quiet()) scene.stopMarginSheet()
    if (settings.cleanDisplay) fx.stop()
    else fx.draw(term, now)
    // The upgrade frame comes and goes inside its own edges, from and back into the map under it.
    const frameUp = frameFx !== null && framedBox !== null && fx.current('box') === frameFx
    if (frameUp !== frameWasUp && framedBox && !quiet() && !scene.morphing) {
      const m = frameUp ? FRAME_MORPH.open : FRAME_MORPH.close
      scene.beginMorph(shownBefore, m.seconds, m.style, m.ease, { rect: framedBox })
    }
    frameWasUp = frameUp
    // The title fits the whole terminal in the window, like every other screen. Filling the window
    // instead cropped its foot (the credits and links) on wide, short windows.
    scene.cover = false
    // The title's glass fills the whole window, so its edges match the terminal in the middle;
    // every other screen keeps the terminal's own glass.
    scene.fillGlass = game.mode === 'title'
    if (banner && now < bannerUntil && (now < bannerBrief || game.mode === bannerMode)) drawBanner()
    // "The walls render in slowly": first arrival at 50 ft fades the map in, cell by cell.
    if (quiet()) reveal = -1
    if (reveal >= 0) {
      const t = (now - reveal) / 1000
      if (t > 4) reveal = -1
      else
        for (let i = 0; i < term.alpha.length; i++) {
          if (!(term.flags[i] & F.MAP)) continue
          const row = Math.floor(i / 80)
          term.alpha[i] *= Math.max(0, Math.min(1, (t * 0.9 - hash(i) * 1.6 - row * 0.03) * 3))
        }
    }
    document.body.classList.toggle('playing', game.mode === 'play' || game.mode === 'dir' || game.mode === 'stairs' || game.mode === 'look')
    document.body.classList.toggle('on-title', game.mode === 'title')
    document.body.classList.toggle('on-name', game.mode === 'name')
    document.body.classList.toggle('on-intro', game.mode === 'intro')
    game.touchHints = document.body.classList.contains('portrait-touch')
    document.body.classList.toggle('on-end', game.mode === 'dead' || game.mode === 'won')
    document.body.classList.toggle('on-settings', game.mode === 'settings')
    tutorialTip.update(!watching && attract.stage === 'off' && !fx.playing('arrival') && !scene.morphing && !cueEl.classList.contains('on'))
    mobile.update()
    // Under the status strip on a phone; on a folded Duo the strip is below or beside the crease, so
    // the cue keeps its own place over the map.
    const folded = document.body.classList.contains('duo-laptop') || document.body.classList.contains('duo-book')
    const hud = portraitNow && game.mode === 'play' && !folded ? ui.querySelector<HTMLElement>('.m-hud') : null
    cueEl.style.top = hud ? `${hud.getBoundingClientRect().bottom + 8}px` : ''
    // A desktop zoomed into the map frames that window. Every other screen stays the whole terminal.
    if (desktop() && onMap() && game.p) {
      const col = game.cellX(game.mode === 'look' ? game.lookX : game.p.x)
      const row = game.cellY(game.mode === 'look' ? game.lookY : game.p.y)
      // Do not call zoom.step while the opening owns the frame: that would alter a remembered
      // frame before the player has chosen to move, pan or zoom.
      const framed = firstMarshFocus >= now ? firstMarshFrame(zoom.cols < 80 ? zoom.frame : null, col, row) : zoom.step(col, row)
      // While a frame plays near the hero, a view zoomed closer than the frame widens to hold it.
      let box = fx.playing('box') ? framedBox : null
      const tips = game.tutorialVisible ? game.menuTaps?.filter(t => t.key === 'tip:read' || t.key === 'tip:skip') ?? [] : []
      if (tips.length) {
        const tip = { x0: Math.min(...tips.map(t => t.x0 ?? 0)), x1: Math.max(...tips.map(t => t.x1 ?? 80)), y0: Math.min(...tips.map(t => t.row)) - 1, y1: Math.max(...tips.map(t => t.row)) + 1 }
        box = box ? { x0: Math.min(box.x0, tip.x0), x1: Math.max(box.x1, tip.x1), y0: Math.min(box.y0, tip.y0), y1: Math.max(box.y1, tip.y1) } : tip
      }
      const inset = { top: 0, bottom: 0 }
      if (framed && box) scene.setFrame({ x0: Math.min(framed.x0, box.x0 - 1), y0: Math.min(framed.y0, box.y0 - 1), x1: Math.max(framed.x1, box.x1 + 1), y1: Math.max(framed.y1, box.y1 + 1) }, inset)
      else if (framed) scene.setFrame({ ...framed }, inset)
    }
    // Tablet targets stay still, including the frame that returns from a tablet to the map.
    scene.tabletDisplay = isTablet(game.mode)
    // Fit a phone's new object before drawing it; gliding from a tight map zoom clips its edges.
    const phoneObject = portraitNow && framedBox !== null && fx.current('box') === frameFx
    scene.cutMotion = quiet() || isTablet(game.mode) || isTablet(previousMode) || game.mode === 'look' || zoom.dragging || mobile.dragging() || phoneObject
    titleMenu.update()
    // An āšipu's Log button becomes Cast (the log stays on M and in the help).
    const asipu = game.p?.cls === 'asipu'
    // The rail's fire button shows the letter of what it would fire.
    const fireAs = fireGlyph(game)
    if (fireAs !== fireShown) {
      fireShown = fireAs
      for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-key="f"] b')) b.textContent = fireAs
    }
    const canPray = !!(game.meta.gods && game.p?.god)
    if (canPray !== prayShown) {
      prayShown = canPray
      for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-role="pray"]')) b.hidden = !canPray
    }
    if (asipu !== castShown) {
      castShown = asipu
      for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-role="log"]')) {
        b.dataset.key = asipu ? 'c' : 'M'
        b.setAttribute('aria-label', asipu ? 'Cast' : 'Log')
        b.innerHTML = asipu ? '<b>✶</b><small>cast</small>' : '<b>M</b><small>log</small>'
      }
    }
    scene.render(term, menuPresentation(game.mode, game.presentation()), dt, now / 1000)
    // Show the opening control before returning focus to it.
    placeLogButton()
    screenReader.update(!watching && attract.stage === 'off')
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  // Handle for the headless scripts (smoke, era tour, social card). A store's app carries none:
  // only a build made on purpose for a check (VITE_NAQBU_HANDLE, which the stamp records and the
  // iOS archive refuses) keeps it there.
  if (!STORE_BUILD || TEST_HANDLE) (window as unknown as { __umbral: unknown }).__umbral = { game, scene, fx, processEvents, monsters: MONSTER_BY_ID, fxNow: () => fxNow, attract, sanity, framedBox: () => (fx.current('box') === frameFx ? framedBox : null), menuMorph: MENU_MORPH, frameMorph: FRAME_MORPH, showObject }
}

void boot()
