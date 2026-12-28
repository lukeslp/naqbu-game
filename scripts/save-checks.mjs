import assert from 'node:assert/strict'

/** Real browser storage and input checks; the regular smoke covers rendering before these run. */
export async function saveChecks(browser, url) {
  const errors = []
  const open = async (options = {}, seed = {}, search = '') => {
    const context = await browser.newContext(options)
    await context.addInitScript(seed => {
      for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, JSON.stringify(value))
    }, seed)
    await context.route('**/*', route => {
      const u = new URL(route.request().url())
      if (u.origin !== new URL(url).origin) return route.fulfill({ status: 200, body: '' })
      // The game is offline: a request for a score service would be a fault.
      if (u.pathname.includes('/api/')) { errors.push(`Unexpected request: ${u.href}`); return route.abort() }
      return route.continue()
    })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(String(error)))
    await page.goto(url + search, { waitUntil: 'domcontentloaded', timeout: 120_000 })
    await page.waitForFunction(() => !!window.__umbral, null, { timeout: 120_000 })
    // Keep this lifecycle check quick on software GL. The game loop, input and storage stay real.
    await page.evaluate(() => { const u = window.__umbral; u.scene.render = () => {}; u.fx.stop('screen'); u.scene.snapMorph() })
    return { context, page }
  }
  const start = async (page, name) => page.evaluate(name => {
    const { game: g, processEvents } = window.__umbral
    g.key('n'); if (g.retireAsk) g.key('confirm'); processEvents()
    if (g.mode !== 'name') throw new Error('Save fixture did not enter character creation')
    for (const step of g.nameSteps()) {
      if (g.nameStepId !== step) throw new Error(`Save fixture skipped character page ${step}`)
      if (step === 'name') g.nameBuf = name
      g.key('Enter'); processEvents()
    }
    if (g.mode !== 'intro') throw new Error('Save fixture did not reach the story after naming the hero')
    g.key('Tab'); processEvents()
    if (g.mode !== 'play' || g.p.name !== name) throw new Error('Save fixture did not start the named hero')
    g.lv.monsters.length = 0
  }, name)
  const importFile = async (page, file) => {
    await page.evaluate(() => { const u = window.__umbral; u.game.mode = 'settings'; u.processEvents() })
    await page.waitForFunction(() => document.body.classList.contains('on-settings'))
    await page.evaluate(() => document.activeElement.blur())
    const chooser = page.waitForEvent('filechooser')
    // Drive Settings through the game host while exercising the real native file picker.
    await page.evaluate(() => { const u = window.__umbral; u.game.key('8'); u.processEvents() })
    await (await chooser).setFiles({ name: 'saved.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  }
  const { context, page } = await open()
  let savedRun
  try {
    await page.keyboard.press('Tab')
    assert.deepEqual(await page.evaluate(() => ({ title: window.__umbral.game.mode === 'title', focused: document.activeElement.matches('a, button') })), { title: true, focused: true }, 'Tab must focus a title control without starting a run')
    await page.evaluate(() => document.activeElement.blur())
    await start(page, 'KeepMe')
    const file = await page.evaluate(() => {
      const u = window.__umbral, g = u.game
      g.key('x', false, true); u.processEvents(); u.fx.stop('screen')
      const before = [localStorage.getItem('umbral.run.v1'), localStorage.getItem('umbral.meta.v1')]
      const t = u.fxNow()
      // The idle title goes straight into its demo.
      u.attract.tick(t + 31_000)
      if (u.attract.stage !== 'demo') throw new Error('The title demo did not start')
      window.dispatchEvent(new PageTransitionEvent('pagehide'))
      if (JSON.stringify(before) !== JSON.stringify([localStorage.getItem('umbral.run.v1'), localStorage.getItem('umbral.meta.v1')])) throw new Error('Demo changed the save')
      u.attract.poke(t + 38_001)
      window.dispatchEvent(new PageTransitionEvent('pagehide'))
      if (JSON.stringify(before) !== JSON.stringify([localStorage.getItem('umbral.run.v1'), localStorage.getItem('umbral.meta.v1')])) throw new Error('Waking the title changed the save')
      const run = JSON.parse(before[0]); run.p.name = 'Imported'; run.summary = 'Imported run'
      return { format: 'naqbu-save', version: 1, run, meta: { deaths: 5, wins: 0, lastName: 'Imported' } }
    })
    page.on('dialog', dialog => dialog.accept())
    await importFile(page, file)
    await page.waitForFunction(() => window.__umbral.game.mode === 'title' && JSON.parse(localStorage.getItem('umbral.run.v1'))?.p.name === 'Imported')
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide'))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('umbral.run.v1')).p.name), 'Imported', 'Imported hero must survive pagehide')
    // Continue the imported run, then refuse a malformed replacement without losing it.
    savedRun = file.run
    await page.evaluate(() => { const u = window.__umbral; u.game.key('c'); u.processEvents() })
    const stale = await context.newPage()
    await stale.goto(url)
    await stale.waitForFunction(() => !!window.__umbral)
    const turns = await stale.evaluate(() => { const u = window.__umbral; u.game.key('c'); u.processEvents(); return u.game.p.turns })
    await page.evaluate(() => { const u = window.__umbral; u.game.key('.'); u.game.key('s', false, true); u.processEvents() })
    const slots = () => page.evaluate(() => [localStorage.getItem('umbral.run.v1'), localStorage.getItem('umbral.meta.v1')])
    const advanced = await slots()
    assert.ok(JSON.parse(advanced[0]).p.turns > turns)
    await stale.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide'))
      const u = window.__umbral
      u.game.hurt(1e9, 'a test'); u.processEvents()
    })
    await stale.close()
    assert.deepEqual(await slots(), advanced, 'A stale pagehide and death must preserve the newer run and family')
    const before = await page.evaluate(() => localStorage.getItem('umbral.run.v1'))
    await importFile(page, { ...file, run: { ...file.run, lv: { ...file.run.lv, tiles: 'not base64!' } } })
    await page.waitForTimeout(100)
    assert.equal(await page.evaluate(() => localStorage.getItem('umbral.run.v1')), before, 'Malformed file must preserve the old slot')
    // A failed write leaves the live game available; pagehide may still save that same hero.
    await page.evaluate(() => {
      const set = Storage.prototype.setItem
      window.__restoreStorage = () => { Storage.prototype.setItem = set }
      Storage.prototype.setItem = function (key, value) {
        if (key === 'umbral.run.v1') throw new DOMException('Full', 'QuotaExceededError')
        return set.call(this, key, value)
      }
    })
    await importFile(page, { ...file, meta: { ...file.meta, lastName: 'Failed' } })
    await page.waitForTimeout(100)
    assert.equal(await page.evaluate(() => window.__umbral.game.meta.lastName), 'Imported')
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('umbral.meta.v1')).lastName), 'Imported')
    await page.evaluate(() => {
      const u = window.__umbral; u.game.mode = 'play'; u.processEvents()
      u.game.key('x', false, true); u.processEvents()
    })
    assert.equal(await page.evaluate(() => window.__umbral.game.mode), 'play', 'Failed Save and Quit must keep the living run open')
    await page.evaluate(() => window.__restoreStorage())
    await importFile(page, { ...file, run: null })
    await page.waitForFunction(() => window.__umbral.game.mode === 'title' && localStorage.getItem('umbral.run.v1') === null)
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
    assert.equal(await page.evaluate(() => localStorage.getItem('umbral.run.v1')), null, 'Character-only import must not resurrect the previous hero')
  } finally { await context.close() }

  const motion = await open({ reducedMotion: 'reduce' }, { 'umbral.settings.v1': { muted: true, calm: false } })
  try {
    const effective = () => motion.page.evaluate(() => ({ calm: window.__umbral.fx.calm, intensity: window.__umbral.scene.intensity }))
    assert.deepEqual(await effective(), { calm: true, intensity: 0.35 })
    await motion.page.emulateMedia({ reducedMotion: 'no-preference' })
    await motion.page.waitForFunction(() => !window.__umbral.fx.calm && window.__umbral.scene.intensity === 1).catch(async error => {
      throw new Error(`${error.message}: ${JSON.stringify(await motion.page.evaluate(() => ({ os: matchMedia('(prefers-reduced-motion: reduce)').matches, prefs: window.__umbral.game.prefs, effective: window.__umbral.game.calm, fx: window.__umbral.fx.calm, intensity: window.__umbral.scene.intensity })))}`)
    })
    await motion.page.evaluate(() => {
      // The renderer is paused in this check, so keep an active morph until the preference changes.
      const scene = window.__umbral.scene
      scene.morphT = 0.2
      scene.morphLen = 4
    })
    await motion.page.emulateMedia({ reducedMotion: 'reduce' })
    await motion.page.waitForFunction(() => window.__umbral.fx.calm && window.__umbral.scene.intensity === 0.35 && window.__umbral.scene.morphT === 1)
  } finally { await motion.context.close() }

  const originalMeta = { deaths: 4, wins: 2, lastName: 'Family', estate: { name: 'Family', gold: 200, xp: 100, lvl: 4 } }
  const occupied = await open({}, { 'umbral.run.v1': savedRun }, '?mode=ambient')
  try {
    let prompts = 0
    occupied.page.on('dialog', dialog => { prompts++; return dialog.dismiss() })
    for (const key of ['Shift', 'Control', 'Alt', 'Meta', 'Control+f', 'F2', 'Tab']) await occupied.page.keyboard.press(key)
    assert.equal(prompts, 0)
    await occupied.page.keyboard.press('ArrowRight')
    assert.equal(prompts, 1)
    await occupied.page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
    assert.deepEqual(await occupied.page.evaluate(() => JSON.parse(localStorage.getItem('umbral.run.v1'))), savedRun)
  } finally { await occupied.context.close() }
  const ambient = await open({}, { 'umbral.meta.v1': originalMeta }, '?mode=ambient')
  try {
    await ambient.page.evaluate(() => {
      const u = window.__umbral, g = u.game
      g.hurt(1e9, 'a test'); u.processEvents()
      g.newGame('Demo restart', undefined, { inherit: false }); u.processEvents()
      window.dispatchEvent(new PageTransitionEvent('pagehide'))
    })
    assert.equal(await ambient.page.evaluate(() => localStorage.getItem('umbral.run.v1')), null, 'Ambient restart must never save')
    assert.deepEqual(await ambient.page.evaluate(() => JSON.parse(localStorage.getItem('umbral.meta.v1'))), originalMeta)
    await ambient.page.keyboard.press('Control+s')
    assert.deepEqual(await ambient.page.evaluate(() => window.__umbral.game.meta), originalMeta, 'Taking over must discard demo deaths and estate changes')
    assert.ok(await ambient.page.evaluate(() => localStorage.getItem('umbral.run.v1')), 'The human takeover can now save')
  } finally { await ambient.context.close() }
  assert.deepEqual(errors, [], 'No page errors in save and motion checks')
  console.log('smoke: save ownership, imports, storage failures, watch takeover, Tab and reduced motion passed')
}
