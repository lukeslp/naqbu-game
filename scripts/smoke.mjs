// End-to-end smoke test: builds must already exist in dist/ (`pnpm build`).
// Serves dist/, boots Naqbu in headless Chromium, plays real keyboard turns,
// descends, opens the inventory, verifies death and victory screens, fails on any console
// error, and writes screenshots to ./shots/.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { saveChecks } from './save-checks.mjs'
import { settingsSemantics, storySemantics, phoneStoryControls, historySemantics } from './screen-reader-checks.mjs'
import { mobileUsabilityChecks } from './mobile-checks.mjs'
import { waitGameFrame, terminalTarget, terminalKey, revealTerminalKey, characterToStory } from './browser-game-controls.mjs'

// SMOKE_PORT names the port when another check already holds the usual range.
const port = Number(process.env.SMOKE_PORT) || 4300 + Math.floor(Math.random() * 500)
const url = `http://127.0.0.1:${port}/`
const out = process.env.SHOTS_DIR ?? 'shots'
mkdirSync(out, { recursive: true })
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: false })
let browser
/** Requests the game made for anything but its own page's files (there must be none). */
const offOrigin = []
const guard = setTimeout(() => fail('timed out'), 1_500_000)

function cleanup() {
  clearTimeout(guard)
  try { server.kill('SIGTERM') } catch {}
}

async function fail(msg) {
  console.error(`smoke: FAIL - ${msg}`)
  await browser?.close().catch(() => {})
  cleanup()
  process.exit(1)
}

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await new Promise(r => setTimeout(r, 250))
  }
  throw new Error('preview server did not start')
}

async function openGame(context, errors) {
  const page = await context.newPage()
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(String(e.stack ?? e)))
  page.on('response', r => r.status() >= 400 && errors.push(`HTTP ${r.status()} ${r.url()}`))
  // Keep test runs out of the live analytics (and off the network).
  await page.route('https://stats.dr.eamer.dev/**', r => r.fulfill({ body: '', contentType: 'text/javascript' }))
  // The game is offline: it asks nothing of any server. Every request that is not for this page's
  // own files is counted, and the run fails on the first one (checked where the browser closes).
  page.on('request', r => {
    const u = new URL(r.url())
    if (/^(data|blob|about):$/.test(u.protocol) || u.href.startsWith('https://stats.dr.eamer.dev/')) return
    if (u.origin !== new URL(url).origin || u.pathname.includes('/api/')) offOrigin.push(r.url())
  })
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 })
  await page.waitForFunction(() => window.__umbral?.game, null, { timeout: 120_000 })
  await page.waitForTimeout(900)
  // The title settles out of a sheet of script for a few seconds; screenshots want the page.
  await page.evaluate(() => window.__umbral.fx?.snap())
  return page
}

const state = page => page.evaluate(() => {
  const { game } = window.__umbral
  return { mode: game.mode, depth: game.depth, turns: game.p?.turns ?? 0, x: game.p?.x, y: game.p?.y, hp: game.p?.hp }
})

/** Skip the slow scramble transition so screenshots under software GL are representative. */
const settle = async (page, ms = 1200) => {
  await waitGameFrame(page)
  await page.waitForTimeout(400)
  await page.evaluate(() => { window.__umbral.scene.transition = 0 })
  await page.waitForTimeout(ms)
}

// ── Portrait phone acceptance checks (390x844, touch) ──────────────────────────────────
// Numbered as in the phone-controls audit: A1 grid, A2 targets, A4 stairs, A5 aiming, A7 bottom
// close, A8 store tabs, A9 log, A10 calm and cues, A11 zoom, A12 fixed strip, A13 dialog focus,
// A14 Back, A15 settings rows, plus a keyboard press on a pad button (audit B2).
const until = (page, fn, arg, what) =>
  page.waitForFunction(fn, arg, { timeout: 20_000 }).catch(async () => {
    const context = await page.evaluate(() => ({ mode: window.__umbral?.game?.mode, focused: document.activeElement?.outerHTML?.slice(0, 400) }))
    throw new Error(`${what ?? fn.toString()}: ${JSON.stringify(context)}`)
  })
const modeIs = (page, mode, what) => until(page, m => window.__umbral.game.mode === m, mode, what ?? `mode never became ${mode}`)
const fresh = (page, cls = 'warrior') => page.evaluate(cls => {
  const { game, processEvents } = window.__umbral
  game.classChoice = cls
  game.newGame('Thumb', undefined, { inherit: false })
  game.setHints(false)
  game.changeLevel(1, 'down')
  processEvents()
  game.lv.monsters.length = 0
  game.lv.items = game.lv.items.filter(i => i.x !== game.p.x || i.y !== game.p.y)
  game.updateFov()
}, cls)

async function phoneChecks(page, out) {
  const W = 390
  const H = 844
  await fresh(page)
  await settle(page, 600)
  // Mode changes reach the phone controls on the next rendered frame. Software GL can take
  // longer than the wall-clock settling delay, especially just after leaving the pack.
  await until(page, () => document.body.classList.contains('m-ingame') && !document.body.classList.contains('on-narrow') && [...document.querySelectorAll('.m-controls button')].some(b => b.offsetParent !== null), null, 'A1: play controls never appeared after leaving the pack')

  // A1: fifteen controls in play; the grid is Fire, Read, Quaff, Rest, Pack, More.
  const grid = async () => page.evaluate(() => {
    const vis = [...document.querySelectorAll('.m-controls button')].filter(b => b.offsetParent !== null)
    return { count: vis.length, acts: [...document.querySelectorAll('.m-acts button')].map(b => b.getAttribute('aria-label')) }
  })
  let g = await grid()
  if (g.count !== 15) throw new Error(`A1: expected 15 controls in play, found ${g.count}`)
  if (!/^Fire,Read,Quaff,(Rest|Pray),Pack,More$/.test(g.acts.join())) throw new Error(`A1: grid is ${g.acts.join()}`)

  // A2: every control at least 44x44, on screen, overlapping nothing.
  const targets = async () => page.evaluate(([W, H]) => {
    const els = [...document.querySelectorAll('.m-controls button, .m-chip button')].filter(b => b.offsetParent !== null)
    const r = els.map(b => b.getBoundingClientRect())
    const bad = []
    r.forEach((a, i) => {
      const name = els[i].getAttribute('aria-label')
      if (a.width < 44 || a.height < 44) bad.push(`${name} is ${Math.round(a.width)}x${Math.round(a.height)}`)
      if (a.left < 0 || a.top < 0 || a.right > W || a.bottom > H) bad.push(`${name} is off screen`)
      r.forEach((b, j) => { if (j > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) bad.push(`${name} overlaps ${els[j].getAttribute('aria-label')}`) })
    })
    return bad
  }, [W, H])
  let bad = await targets()
  if (bad.length) throw new Error(`A2: ${bad.join('; ')}`)

  // A12: the status strip keeps its height when long messages pile up.
  const hud0 = await page.evaluate(() => document.querySelector('.m-hud').offsetHeight)
  await page.evaluate(() => { const { game } = window.__umbral; for (let i = 0; i < 4; i++) game.say('A very long message about the dust of Kur and the old clay walls that goes on and on past the edge.') })
  await page.waitForTimeout(400)
  const hud1 = await page.evaluate(() => document.querySelector('.m-hud').offsetHeight)
  if (hud0 !== hud1 || hud1 > 90) throw new Error(`A12: status strip went from ${hud0} to ${hud1}px`)

  // B2: a keyboard (or switch, or screen reader) press on a pad button moves the player.
  await page.evaluate(() => {
    const { game } = window.__umbral
    // Clear a step to the right, so the press has somewhere to go.
    const DIRS = [[1, 0, 'Right'], [-1, 0, 'Left'], [0, 1, 'Down'], [0, -1, 'Up']]
    window.__step = DIRS.find(([dx, dy]) => [2, 4].includes(game.lv.tiles[(game.p.y + dy) * game.lv.w + game.p.x + dx]))?.[2] ?? 'Right'
  })
  const stepName = await page.evaluate(() => window.__step)
  let t0 = (await state(page)).turns
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: stepName, exact: true }).focus()
  await page.keyboard.press('Enter')
  await until(page, t => window.__umbral.game.p.turns > t, t0, 'B2: Enter on a focused pad button did nothing')

  // A9: tapping the messages opens the log.
  await page.locator('.m-msgs').tap()
  await modeIs(page, 'history', 'A9: tapping the messages did not open the log')
  const closeAt = async what => {
    const target = await terminalTarget(page, 'Escape')
    if (!/Close|Leave|Back|Done/.test(target.label) || target.row < target.menuRows - 6 || target.width < 44 || target.height < 44 || target.y >= H)
      throw new Error(`A7: ${what} has no usable terminal footer: ${JSON.stringify(target)}`)
    return { tap: () => terminalKey(page, 'Escape') }
  }
  await (await closeAt('the log')).tap()
  await modeIs(page, 'play')
  await historySemantics(page, page.locator('.m-msgs'))

  // A13: Pack opens as narrow text, named for screen readers with focus inside; an item's line
  // chooses it and the bar offers what to do; closing returns focus to Pack.
  await page.getByRole('button', { name: 'Pack', exact: true }).focus()
  await page.keyboard.press('Enter')
  await modeIs(page, 'inv')
  await until(page, () => {
    const s = document.querySelector('section[aria-labelledby="m-sr-menu-title"]')
    const h = document.getElementById('m-sr-menu-title')
    return s && !s.hidden && h?.textContent === 'Pack' && s.contains(document.activeElement) && s.querySelectorAll('button[data-key]').length > 0
  }, null, 'A13: the pack is not named for screen readers with focus inside')
  if (await page.locator('.m-hud').isVisible()) throw new Error('A13: the status strip shows over the pack')
  await terminalKey(page, await page.evaluate(() => window.__umbral.game.menuTaps.find(t => t.key.startsWith('#')).key))
  await until(page, () => !!window.__umbral.game.packChoice, null, 'A13: tapping an item line did not choose it')
  await terminalTarget(page, 'about')
  await page.screenshot({ path: `${out}/12-portrait-pack-text.png`, timeout: 120_000 })
  await terminalKey(page, 'about')
  await modeIs(page, 'info', 'A13: About did not describe the item')
  await terminalKey(page, 'Escape')
  await modeIs(page, 'inv', 'A13: Back from an item did not return to the pack')
  // The tap on Close ends when the finger lifts. A mouse press and click sent after it would
  // reach whatever lay under the finger by then: when a frame fell in between they took focus
  // from Pack again, which failed this check now and then, or pressed Read on a small phone.
  await page.evaluate(() => {
    const late = window.__lateTap = { seen: [], stop: new AbortController() }
    for (const type of ['mousedown', 'mouseup', 'click'])
      document.addEventListener(type, e => late.seen.push(`${type} on ${e.target.getAttribute?.('aria-label') ?? e.target.id ?? e.target.tagName}`), { capture: true, signal: late.stop.signal })
  })
  await (await closeAt('the pack')).tap()
  await modeIs(page, 'play')
  await until(page, () => document.activeElement?.getAttribute('aria-label') === 'Pack', null, 'A13: focus did not return to Pack')
  const lateTap = await page.evaluate(() => { window.__lateTap.stop.abort(); return window.__lateTap.seen })
  if (lateTap.length) throw new Error(`A13: the tap on Close was told a second time: ${lateTap.join(', ')}`)

  // A14: Android Back closes the sheet and stays on the page.
  await page.getByRole('button', { name: 'Pack', exact: true }).tap()
  await modeIs(page, 'inv')
  await until(page, () => history.state?.umbral === 'overlay', null, 'A14: opening the pack left nothing for Back to close')
  await page.goBack({ timeout: 5_000 }).catch(() => {})
  await modeIs(page, 'play', 'A14: Back did not close the pack')
  if (!(await page.evaluate(() => !!window.__umbral))) throw new Error('A14: Back left the page')

  // A5: aiming offers Nearest only with something to hit, and Cancel; Cancel spends nothing; Fire
  // twice shoots the nearest. A rat is placed in a clear, lit line first, so there is a target.
  await page.evaluate(() => {
    const { game, monsters } = window.__umbral
    game.p.ranged = game.makeItem('sling')
    game.addToInv(game.makeItem('ironshot', 20))
    const lv = game.lv
    for (let dx = 1; dx <= 3; dx++) {
      const i = game.p.y * lv.w + game.p.x + dx
      lv.tiles[i] = 2
      lv.lit[i] = 1
    }
    const rat = game.spawn(monsters.get('rat'), game.p.x + 3, game.p.y, false)
    rat.energy = -999
    game.updateFov()
  })
  t0 = (await state(page)).turns
  await page.getByRole('button', { name: 'Fire', exact: true }).tap()
  await modeIs(page, 'dir', 'A5: Fire did not start aiming')
  await page.getByRole('button', { name: 'Cancel', exact: true }).waitFor({ state: 'visible', timeout: 20_000 })
  // The pad's center is Nearest; the Fire button has become Cancel.
  if ((await page.locator('.m-pad .wait').getAttribute('aria-label')) !== 'Nearest') throw new Error('A5: the pad center is not labeled Nearest while aiming')
  bad = await targets()
  if (bad.length) throw new Error(`A2 (aiming): ${bad.join('; ')}`)
  await page.screenshot({ path: `${out}/13-portrait-aim.png`, timeout: 120_000 })
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: 'Cancel', exact: true }).tap()
  await modeIs(page, 'play', 'A5: Cancel did not stop aiming')
  if ((await state(page)).turns !== t0) throw new Error('A5: Cancel spent a turn')
  await page.evaluate(() => {
    const { game, monsters } = window.__umbral
    const def = [...monsters.values()].find(d => !d.flags?.includes('unique') && !d.flags?.includes('boss'))
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = game.p.x + dx
      const y = game.p.y + dy
      if (![2, 4].includes(game.lv.tiles[y * game.lv.w + x])) continue
      const m = game.spawn(def, x, y, false)
      m.hp = 999
      game.updateFov()
      if (game.canSee(x, y)) return
      game.lv.monsters.pop()
    }
  })
  t0 = (await state(page)).turns
  await page.getByRole('button', { name: 'Fire', exact: true }).tap()
  await modeIs(page, 'dir')
  // While aiming, Fire has become Cancel; the pad's center shoots the nearest.
  await until(page, () => document.querySelector('.m-pad .wait')?.getAttribute('aria-label') === 'Nearest', null, 'A5: the pad center does not offer the nearest monster')
  await page.locator('.m-pad .wait').tap()
  await until(page, t => window.__umbral.game.p.turns === t + 1 && window.__umbral.game.mode === 'play', t0, 'A5: Fire, then the center, did not shoot the nearest monster')
  await page.evaluate(() => { window.__umbral.game.lv.monsters.length = 0 })

  // A4: stepping onto stairs offers them as a button, not a sheet; the pad still works.
  const dirName = { '1,0': 'Right', '-1,0': 'Left', '0,1': 'Down', '0,-1': 'Up', '1,1': 'Down right', '-1,-1': 'Up left', '1,-1': 'Up right', '-1,1': 'Down left' }
  const [onto, off] = await page.evaluate(() => {
    const { game } = window.__umbral
    const [sx, sy] = game.lv.down[0]
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) {
      const x = sx + dx
      const y = sy + dy
      if (![2, 4].includes(game.lv.tiles[y * game.lv.w + x])) continue
      game.p.x = x
      game.p.y = y
      game.updateFov()
      return [`${-dx},${-dy}`, `${dx},${dy}`]
    }
    throw new Error('no floor next to the stairs')
  })
  await page.waitForTimeout(500)
  const depth0 = (await state(page)).depth
  t0 = (await state(page)).turns
  await page.getByRole('button', { name: dirName[onto], exact: true }).tap()
  // A named Descend button above the actions, and the pad's center does the same (it does what 5 does).
  const chip = page.locator('.m-chip button')
  await chip.waitFor({ state: 'visible', timeout: 20_000 }).catch(() => { throw new Error('A4: no Descend button on the stairs') })
  const chipLabel = await chip.getAttribute('aria-label')
  if (!/Descend to \d+ ft/.test(chipLabel)) throw new Error(`A4: the stairs button does not say Descend (it says "${chipLabel}"; depth ${(await state(page)).depth})`)
  if (await page.locator('.m-sheet').isVisible()) throw new Error('A4: the stairs opened a sheet')
  if (!(await page.locator('.m-pad').isVisible())) throw new Error('A4: the pad is hidden on the stairs')
  if (!/Descend to \d+ ft/.test(await page.locator('.m-pad .wait').getAttribute('aria-label'))) throw new Error('A4: the pad center does not offer the stairs')
  bad = await targets()
  if (bad.length) throw new Error(`A2 (stairs): ${bad.join('; ')}`)
  await page.screenshot({ path: `${out}/14-portrait-stairs.png`, timeout: 120_000 })
  await page.getByRole('button', { name: dirName[off], exact: true }).tap()
  await until(page, t => window.__umbral.game.p.turns === t + 2, t0, 'A4: a pad step off the stairs did not move the player')
  await chip.waitFor({ state: 'hidden', timeout: 20_000 }).catch(() => { throw new Error('A4: the stairs button stayed after stepping off') })
  await page.getByRole('button', { name: dirName[onto], exact: true }).tap()
  await chip.waitFor({ state: 'visible', timeout: 20_000 }).catch(() => { throw new Error('A4: no Descend button after stepping back on') })
  await page.waitForTimeout(400)
  await chip.tap()
  await until(page, d => window.__umbral.game.depth === d + 1, depth0, 'A4: the Descend button did not go down')
  await settle(page, 400)

  // A3, A10, A11: More holds help, zoom, display toggles and save-and-quit.
  await page.getByRole('button', { name: 'More', exact: true }).tap()
  await modeIs(page, 'more')
  for (const key of ['?', 'more:zoom:out', 'more:zoom:in', 'more:pref:calm', 'more:pref:cues', 'more:save']) {
    await revealTerminalKey(page, key)
    const target = await terminalTarget(page, key)
    if (target.width < 44 || target.height < 44 || !target.label) throw new Error(`A3: More has no usable ${key}: ${JSON.stringify(target)}`)
  }
  await page.screenshot({ path: `${out}/15-portrait-more.png`, timeout: 120_000 })
  await (await closeAt('More')).tap()
  // Measure the map while it is visible. More is a whole terminal reader, not a map overlay.
  const span0 = await page.evaluate(() => {
    const { scene } = window.__umbral
    return scene.pick(innerWidth * 0.9, innerHeight / 2)[0] - scene.pick(innerWidth * 0.1, innerHeight / 2)[0]
  })
  const moreAction = async key => {
    if ((await state(page)).mode !== 'more') await page.getByRole('button', { name: 'More', exact: true }).tap()
    await modeIs(page, 'more')
    await revealTerminalKey(page, key)
    await terminalKey(page, key)
  }
  await moreAction('more:zoom:in')
  await until(page, () => localStorage.getItem('umbral-phone-zoom-v1') === '30', null, 'A11: Zoom in did not save')
  await moreAction('more:zoom:out')
  await moreAction('more:zoom:out')
  await until(page, () => localStorage.getItem('umbral-phone-zoom-v1') === '38', null, 'A11: Zoom out did not save')
  await (await closeAt('More')).tap()
  await until(page, s => {
    const { scene } = window.__umbral
    return scene.pick(innerWidth * 0.9, innerHeight / 2)[0] - scene.pick(innerWidth * 0.1, innerHeight / 2)[0] > s
  }, span0, 'A11: the map did not show more columns after Zoom out')
  const calm0 = await page.evaluate(() => window.__umbral.scene.intensity)
  await moreAction('more:pref:calm')
  await until(page, c => window.__umbral.scene.intensity !== c, calm0, 'A10: Reduced motion and effects did not change the visuals')
  const calm1 = await page.evaluate(() => window.__umbral.scene.intensity)
  if (![1, 0.35].includes(calm1)) throw new Error(`A10: calm intensity is ${calm1}`)
  await until(page, on => document.querySelector('.sr-screen button[data-key="more:pref:calm"]')?.textContent.includes(on ? ': On' : ': Off'), calm1 === 0.35, 'A10: Reduced motion and effects does not say whether it is on')
  // Cue labels start on; the button turns them off, and on again.
  const cues0 = await page.evaluate(() => window.__umbral.game.prefs.cues)
  await moreAction('more:pref:cues')
  await until(page, c => window.__umbral.game.prefs.cues === !c, cues0, 'A10: Event labels did not switch')
  if (cues0) {
    await moreAction('more:pref:cues')
    await until(page, () => window.__umbral.game.prefs.cues === true, null, 'A10: Event labels did not turn back on')
  }
  await (await closeAt('More')).tap()
  await page.evaluate(() => { const { game, processEvents } = window.__umbral; game.emit({ t: 'cue', text: 'Upgrade found', tone: 'good' }); processEvents() })
  await until(page, () => !!document.querySelector('.cue.on'), null, 'A10: no visual cue label showed')

  await page.evaluate(() => {
    const { game, processEvents } = window.__umbral
    game.changeLevel(0, 'up')
    processEvents()
    game.storeN = 1
    game.storeSell = false
    game.mode = 'store'
  })
  // A8: the shop is narrow text; its bar switches between buying and selling.
  await terminalKey(page, 'Tab')
  await until(page, () => window.__umbral.game.storeSell === true, null, 'A8: Buy / Sell did not switch to selling')
  await terminalKey(page, 'Tab')
  await until(page, () => window.__umbral.game.storeSell === false, null, 'A8: Buy / Sell did not switch back to buying')
  await page.screenshot({ path: `${out}/16-portrait-store.png`, timeout: 120_000 })
  await (await closeAt('the store')).tap()
  await modeIs(page, 'play')

  // A7: Help closes at the bottom; an āšipu's spells do too, and slot 1 is Cast (A1).
  await page.evaluate(() => { window.__umbral.game.mode = 'help' })
  await (await closeAt('help')).tap()
  await modeIs(page, 'play')
  await fresh(page, 'asipu')
  await settle(page, 400)
  await until(page, () => document.querySelector('.m-acts button')?.getAttribute('aria-label') === 'Cast', null, "A1: an āšipu's first action is not Cast")
  // One incantation known: Cast speaks it at once (here it asks for a direction; Escape drops it).
  const beforeCast = (await state(page)).turns
  await page.getByRole('button', { name: 'Cast', exact: true }).tap()
  await until(page, t => window.__umbral.game.mode === 'dir' && !!window.__umbral.game.pendingSpell && window.__umbral.game.p.turns === t, beforeCast, 'Cast with one incantation did not aim it without spending a turn')
  await page.evaluate(() => { const { game, processEvents } = window.__umbral; if (game.mode === 'dir') game.key('Escape'); game.p.lvl = 9; processEvents() })
  await modeIs(page, 'play')
  // Several known: Cast opens the list, which closes at the bottom.
  await page.getByRole('button', { name: 'Cast', exact: true }).tap()
  await modeIs(page, 'spells')
  await (await closeAt('the incantations')).tap()
  await modeIs(page, 'play')
  await page.locator('.m-msgs').tap()
  await modeIs(page, 'history', 'A9: an āšipu cannot open the log')
  await (await closeAt('the log')).tap()

  // A10: calm survives a reload. A15: Settings exposes every choice, value and working control.
  await page.reload()
  await page.waitForFunction(() => window.__umbral?.game, null, { timeout: 120_000 })
  if ((await page.evaluate(() => window.__umbral.scene.intensity)) !== calm1) throw new Error('A10: calm did not survive a reload')
  await terminalKey(page, 'S')
  await modeIs(page, 'settings')
  await closeAt('settings')
  await settingsSemantics(page)
  await page.screenshot({ path: `${out}/17-portrait-settings.png`, timeout: 120_000 })
  await mobileUsabilityChecks(page, out)
}

try {
  await waitForServer()
  const args = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, channel: 'chrome' }))
  const errors = []
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  // Start with an older release cache. The first install must replace it before any reload.
  const first = await ctx.newPage()
  await first.goto(url + 'favicon.png')
  await first.evaluate(async () => { await caches.open('naqbu-previous') })
  await first.route('https://stats.dr.eamer.dev/**', r => r.fulfill({ body: '', contentType: 'text/javascript' }))
  await first.goto(url)
  await first.waitForFunction(async () => !!navigator.serviceWorker.controller && !await caches.has('naqbu-previous'))
  await first.close()
  await ctx.setOffline(true)
  const page = await openGame(ctx, errors)
  await ctx.setOffline(false)
  await page.screenshot({ path: `${out}/01-title.png`, timeout: 120_000 })
  if ((await state(page)).mode !== 'title') throw new Error('did not boot to the title screen')

  const titleSettings = page.getByRole('button', { name: 'settings', exact: true })
  const settingsExposed = await titleSettings.count() > 0
  if (settingsExposed) await titleSettings.focus()
  await page.keyboard.press(settingsExposed ? 'Enter' : 'S')
  await settingsSemantics(page)
  await page.keyboard.press('Escape')
  await modeIs(page, 'title')
  if (settingsExposed) await until(page, () => document.activeElement?.textContent?.trim() === 'settings')

  // Character creation and the town.
  await page.keyboard.press('n')
  // The Settings button held focus on the title. Wait until the character screen has drawn and
  // hidden it before typing; otherwise an immediate Enter still activates that old DOM button.
  await until(page, () => document.body.classList.contains('on-name'))
  await characterToStory(page, 'Smoke')
  // The story page comes first, then Eridu.
  if ((await state(page)).mode !== 'intro') throw new Error(`the story page did not follow character creation (${JSON.stringify(await state(page))})`)
  await storySemantics(page)
  // A paragraph at a time: Enter finishes the first, then turns each page, and on the last goes down.
  for (let i = 0; i < 12 && (await state(page)).mode === 'intro'; i++) await page.keyboard.press('Enter')
  await settle(page)
  let s = await state(page)
  if (s.mode !== 'play' || s.depth !== 0) throw new Error(`expected play in town, got ${s.mode} @ ${s.depth}`)

  // Real keyboard turns: at least one of these moves must succeed.
  const t0 = s.turns
  // A step can land in a shop doorway or on the stairs (the town is random); leave and go on.
  for (const k of ['h', 'j', 'k', 'l', 'y', 'u', 'b', 'n', 'ArrowLeft', 'ArrowRight']) {
    await page.keyboard.press(k)
    if ((await state(page)).mode !== 'play') await page.keyboard.press('Escape')
  }
  await page.waitForTimeout(300)
  s = await state(page)
  if (s.turns <= t0) throw new Error('keyboard movement did not take any turns')
  // Screen readers hear the game: new messages land in the polite live region.
  const spoken = await page.evaluate(() => document.querySelector('.sr-only[aria-live="polite"]')?.textContent ?? '')
  if (!spoken.trim()) throw new Error('no messages were announced to screen readers')
  await page.screenshot({ path: `${out}/02-town.png`, timeout: 120_000 })

  // Stand on the stairs and descend with '>'.
  await page.evaluate(() => {
    const { game } = window.__umbral
    const [x, y] = game.lv.down[0]
    game.p.x = x
    game.p.y = y
    game.updateFov()
  })
  await page.keyboard.press('>')
  await settle(page)
  s = await state(page)
  if (s.depth !== 1) throw new Error(`descend failed (depth ${s.depth}, mode ${s.mode})`)
  await page.screenshot({ path: `${out}/03-depth1.png`, timeout: 120_000 })
  await historySemantics(page, page.locator('.log-open'))

  await page.keyboard.press('i')
  await page.waitForTimeout(300)
  if ((await state(page)).mode !== 'inv') throw new Error('inventory did not open')
  await page.screenshot({ path: `${out}/04-inventory.png`, timeout: 120_000 })
  const menu = page.locator('section[aria-labelledby="m-sr-menu-title"]')
  if (!await menu.locator('h2:focus').count() || !await menu.locator('button[aria-pressed="true"]').count()) throw new Error('Inventory has no focused heading or selected tab')
  await page.keyboard.press('Tab')
  if (!await menu.locator('button:focus').count()) throw new Error('Tab did not reach a desktop inventory action')
  await menu.locator('button[data-key="2"]').focus()
  await page.keyboard.press('Enter')
  await menu.locator('button[data-key="2"][aria-pressed="true"]:focus').waitFor({ state: 'attached' })
  await page.keyboard.press('Escape')

  // Persistence: a reload keeps the run; the title offers Continue, which restores it exactly.
  for (const k of ['.', '.', '.', '.', '.', '.']) await page.keyboard.press(k)
  await page.waitForTimeout(200)
  const before = await state(page)
  await page.reload()
  await page.waitForFunction(() => window.__umbral?.game, null, { timeout: 120_000 })
  await page.waitForTimeout(600)
  const summary = await page.evaluate(() => window.__umbral.game.savedSummary)
  if (!summary || !summary.includes('Smoke')) throw new Error(`no saved run offered after reload (${summary})`)
  await page.screenshot({ path: `${out}/04b-continue.png`, timeout: 120_000 })
  await page.keyboard.press('c')
  // Nothing from the restore may be left queued for the next keystroke (it replayed the arrival).
  const leftover = await page.evaluate(() => window.__umbral.game.events.length)
  if (leftover) throw new Error(`continue left ${leftover} event(s) queued for the next key`)
  await settle(page, 600)
  const after = await state(page)
  if (after.mode !== 'play' || after.depth !== before.depth || after.x !== before.x || after.y !== before.y || after.turns < before.turns - 5)
    throw new Error(`restore mismatch: ${JSON.stringify(before)} vs ${JSON.stringify(after)}`)

  // Deep level rendering at full chaos.
  await page.evaluate(() => {
    const { game, processEvents } = window.__umbral
    game.changeLevel(9, 'down')
    processEvents()
  })
  await settle(page, 1500)
  await page.screenshot({ path: `${out}/05-depth9.png`, timeout: 120_000 })

  // Death through the real damage path.
  await page.evaluate(() => {
    const { game, processEvents } = window.__umbral
    game.hurt(99999, 'a smoke test')
    processEvents()
  })
  await page.waitForTimeout(800)
  if ((await state(page)).mode !== 'dead') throw new Error('death screen not reached')
  await page.screenshot({ path: `${out}/06-tomb.png`, timeout: 120_000 })

  // The heir: Tab reaches the action without starting the next of the line.
  await page.waitForFunction(() => Date.now() - window.__umbral.game.deathAt > 1300, null, { timeout: 20_000 })
  if (!await page.locator('#ep-title:focus').count()) throw new Error('death heading did not receive focus')
  await page.keyboard.press('Tab')
  if (!await page.locator('.heir:focus').count()) throw new Error('Tab did not reach the heir')
  await page.keyboard.press('x')
  // No question and no board: the key goes straight on.
  // A first death tells what passes on (the house stands), then the heir steps out.
  if ((await state(page)).mode !== 'intro') throw new Error('the first death did not show what passes on')
  for (let i = 0; i < 12 && (await state(page)).mode === 'intro'; i++) await page.keyboard.press('Enter')
  await page.waitForTimeout(400)
  const heir = await page.evaluate(() => window.__umbral.game.p.name)
  if ((await state(page)).mode !== 'play' || !heir.endsWith(' II')) throw new Error(`the heir did not take up the house (${heir})`)

  // Then win by slaying Enki through the real damage path.
  await page.evaluate(() => {
    const { game, processEvents } = window.__umbral
    game.changeLevel(10, 'down')
    const b = game.lv.monsters.find(m => m.def.id === 'enki')
    game.damageMonster(b, 999999)
    processEvents()
  })
  await page.waitForTimeout(1500)
  if ((await state(page)).mode !== 'won') throw new Error('victory screen not reached')
  await page.screenshot({ path: `${out}/07-won.png`, timeout: 120_000 })
  await page.keyboard.press('Tab')
  if (!await page.locator('.goon:focus').count() || (await state(page)).mode !== 'won') throw new Error('Tab dismissed victory or missed Go on')
  await page.keyboard.press('ArrowRight')
  if ((await state(page)).mode !== 'title') throw new Error('An arrow key did not dismiss victory')
  await ctx.close()

  // Small screens keep the terminal fully visible.
  const phone = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const phonePage = await openGame(phone, errors)
  await phonePage.screenshot({ path: `${out}/08-phone.png`, timeout: 120_000 })

  // A whole touch turn: title, four creation pages, story, then Quaff's food row.
  await terminalKey(phonePage, await phonePage.evaluate(() => window.__umbral.game.menuTaps.some(t => t.key === 'n') ? 'n' : 'Enter'))
  await phonePage.waitForFunction(() => window.__umbral.game.mode === 'name', null, { timeout: 20_000 })
  await characterToStory(phonePage, 'Landscape', { touch: true })
  if ((await state(phonePage)).mode !== 'intro') throw new Error('Begin did not start the story')
  // The story: each tap shows the rest of a paragraph or turns the page, and the last begins.
  for (let i = 0; i < 12 && (await state(phonePage)).mode !== 'play'; i++) await terminalKey(phonePage, 'Enter')
  await settle(phonePage)
  if ((await state(phonePage)).mode !== 'play') throw new Error('taps did not start a run')
  const eat = phonePage.getByRole('button', { name: 'Quaff', exact: true })
  if (!(await eat.isVisible())) throw new Error('touch actions are not visible on a coarse pointer')
  const qty = () => phonePage.evaluate(() => window.__umbral.game.p.inv.reduce((n, i) => n + i.qty, 0))
  const q0 = await qty()
  await eat.tap()
  if ((await state(phonePage)).mode !== 'inv') throw new Error('rail button did not open the inventory')
  const foodKey = await phonePage.evaluate(() => {
    const g = window.__umbral.game
    return g.invLetter(g.p.inv.find(i => i.kind === 'food'))
  })
  await revealTerminalKey(phonePage, foodKey)
  await terminalKey(phonePage, foodKey)
  await phonePage.waitForTimeout(200)
  if ((await qty()) !== q0 - 1) throw new Error('tapping an inventory row did not use the item')
  await phonePage.screenshot({ path: `${out}/09-phone-play.png`, timeout: 120_000 })
  // This phone has finished. Its software renderer must not compete with the portrait checks.
  await phone.close()
  const portrait = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const portraitPage = await openGame(portrait, errors)
  await terminalKey(portraitPage, await portraitPage.evaluate(() => window.__umbral.game.menuTaps.some(t => t.key === 'n') ? 'n' : 'Enter'))
  await characterToStory(portraitPage, 'Portrait', { touch: true })
  await phoneStoryControls(portraitPage)
  await settle(portraitPage)
  await portraitPage.screenshot({ path: `${out}/10-portrait.png`, timeout: 120_000 })
  // Portrait phones: the pad moves, Pack opens the list sheet, Close returns to the map.
  const pt0 = (await state(portraitPage)).turns
  await portraitPage.getByRole('button', { name: 'Right', exact: true }).tap()
  await portraitPage.getByRole('button', { name: 'Down', exact: true }).tap()
  await portraitPage.waitForTimeout(300)
  if ((await state(portraitPage)).turns <= pt0) throw new Error('portrait pad did not move the player')
  await portraitPage.getByRole('button', { name: 'Pack' }).tap()
  // The sheet is drawn by the frame loop, which software GL runs slowly: wait for it.
  await terminalTarget(portraitPage, 'Escape')
  await portraitPage.screenshot({ path: `${out}/11-portrait-pack.png`, timeout: 120_000 })
  await terminalKey(portraitPage, 'Escape')
  await portraitPage.waitForFunction(() => window.__umbral.game.mode === 'play', null, { timeout: 20_000 }).catch(() => { throw new Error('portrait pack sheet did not close') })
  await phoneChecks(portraitPage, out)
  await portrait.close()

  await saveChecks(browser, url)

  if (errors.length) throw new Error(`console errors:\n  ${errors.join('\n  ')}`)
  if (offOrigin.length) throw new Error(`the game asked for something off its own page:\n  ${offOrigin.join('\n  ')}`)
  console.log('smoke: no request left the page\'s own origin, through a death, an heir and a victory')
  await browser.close()
  cleanup()
  console.log(`smoke: OK - screenshots in ${out}/`)
} catch (err) {
  await fail(err?.stack ?? err?.message ?? String(err))
}
