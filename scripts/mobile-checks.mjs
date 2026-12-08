import assert from 'node:assert/strict'
import { terminalKey, waitGameFrame } from './browser-game-controls.mjs'

const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 30_000 })
const settle = async page => {
  const now = await page.evaluate(() => window.__umbral.fxNow())
  await until(page, t => window.__umbral.fxNow() >= t, now + 1400)
}
const action = (page, name) => page.locator('.m-acts').getByRole('button', { name, exact: true })
const chooseFirst = async page => {
  await until(page, () => window.__umbral.game.mode === 'inv' && window.__umbral.game.menuTaps?.some(t => t.label && t.key !== 'Tab'))
  await settle(page)
  const key = await page.evaluate(() => window.__umbral.game.menuTaps.find(t => t.label && /^[a-z]$/.test(t.key)).key)
  await terminalKey(page, key)
}

/** Actual phone hit areas, edge purchases, inventory availability and the terminal More pages. */
export async function mobileUsabilityChecks(page, out) {
  await page.evaluate(() => {
    const { game: g, processEvents } = window.__umbral
    g.meta.gods = false
    g.classChoice = 'warrior'
    g.newGame('Touch targets', 'mobile-targets', { inherit: false })
    g.lv.monsters.length = 0
    g.p.inv = []
    g.p.ranged = null
    processEvents()
  })
  await until(page, () => ['Fire', 'Read', 'Quaff'].every(name => document.querySelector(`.m-acts [aria-label="${name}"]`)?.disabled))
  await page.evaluate(() => {
    const g = window.__umbral.game
    g.p.inv.push(g.makeItem('clw'), g.makeItem('recall'))
    g.p.ranged = g.makeItem('sling')
    g.p.inv.push(g.makeItem('ironshot'))
  })
  await until(page, () => ['Fire', 'Read', 'Quaff'].every(name => document.querySelector(`.m-acts [aria-label="${name}"]`)?.disabled === false))
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.m-acts [aria-label="Quaff"]')).borderColor), await page.evaluate(() => getComputedStyle(document.querySelector('.m-acts [aria-label="Read"]')).borderColor))
  await action(page, 'Quaff').tap()
  await chooseFirst(page)
  await until(page, () => document.querySelector('.m-acts [aria-label="Quaff"]')?.disabled && window.__umbral.game.mode === 'play')
  await action(page, 'Read').tap()
  await chooseFirst(page)
  await until(page, () => document.querySelector('.m-acts [aria-label="Read"]')?.disabled && window.__umbral.game.mode === 'play')
  await action(page, 'Fire').tap()
  await until(page, () => window.__umbral.game.mode === 'dir' && document.querySelector('.m-acts [aria-label="Cancel"]')?.disabled === false)
  await page.locator('.m-pad [aria-label="Right"]').tap()
  await until(page, () => document.querySelector('.m-acts [aria-label="Fire"]')?.disabled && window.__umbral.game.mode === 'play')
  await page.evaluate(() => { const g = window.__umbral.game; g.p.recall = 0; g.p.inv.push(g.makeItem('clw'), g.makeItem('recall'), g.makeItem('ironshot')); g.meta.gods = true; g.p.god = 'suen' })
  await until(page, () => !!document.querySelector('.m-acts [aria-label="Pray"]'))
  await action(page, 'More').tap()
  await until(page, () => window.__umbral.game.mode === 'more' && document.querySelector('.sr-screen')?.dataset.mode === 'more')
  const sheet = page.locator('.sr-screen')
  const visibleActions = new Set()
  for (let count = 0; ; count++) {
    assert.ok(count < 40, 'More page traversal must finish')
    await waitGameFrame(page)
    for (const label of await page.evaluate(() => window.__umbral.game.menuTaps.filter(t => t.label).map(t => t.label.replace(/: (On|Off)$/, '')))) visibleActions.add(label)
    if (await page.evaluate(() => window.__umbral.game.menuPages?.next == null)) break
    const previous = await page.evaluate(() => window.__umbral.game.menuPages.page)
    await terminalKey(page, 'PageDown')
    await until(page, previous => window.__umbral.game.menuPages.page > previous, previous)
  }
  assert.ok(visibleActions.has('Rest'), 'More exposes Rest while prayer occupies the action rail')
  for (const name of ['Help', 'Item guide', 'Zoom out', 'Zoom in', 'Reduced motion and effects', 'Event labels', 'Save and quit']) {
    assert.ok(visibleActions.has(name), `More terminal pages: ${name}`)
    assert.equal(await sheet.getByRole('button', { name: new RegExp(`^${name}(?:: (On|Off))?$`) }).count(), 1, `More semantic action: ${name}`)
  }
  for (const name of ['Messages', 'Pray']) assert.equal(await sheet.getByRole('button', { name, exact: true }).count(), 0)
  assert.equal(await page.locator('.m-sheet').count(), 0, 'More has no duplicate visible DOM sheet')
  await page.screenshot({ path: `${out}/mobile-more.png`, timeout: 120_000 })
  await terminalKey(page, 'Escape')
  const turns = await page.evaluate(() => window.__umbral.game.p.turns)
  await action(page, 'Pray').tap()
  await until(page, t => !!document.querySelector('.m-acts [aria-label="Rest"]') && window.__umbral.game.p.turns === t + 1, turns)
  await page.screenshot({ path: `${out}/mobile-controls.png`, timeout: 120_000 })

  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => {
      const { game: g, processEvents } = window.__umbral
      g.mode = 'store'; g.storeN = 1; g.storeSell = false; g.menuScroll = 0
      g.p.gold = 10000
      g.p.inv = []
      g.town.stock[1] = ['ration', 'torch', 'lantern', 'clw', 'recall', 'softleather', 'sling', 'ironshot'].map(id => g.makeItem(id))
      processEvents()
    })
    await until(page, () => window.__umbral.game.menuPages?.total > 1 && window.__umbral.game.menuTaps?.some(t => t.key === 'PageDown'))
    await settle(page)
    const seen = []
    while (true) {
      const measured = await page.evaluate(() => {
        const { game: g, scene } = window.__umbral
        const cards = g.menuTaps.filter(t => t.label && /^\d$/.test(t.key)).map(t => {
          const rows = g.menuTaps.filter(other => other.key === t.key).map(other => other.row)
          const top = scene.cellToScreen(40, Math.min(...rows) - 0.5)
          const bottom = scene.cellToScreen(40, Math.max(...rows) + 0.5)
          return { key: t.key, height: bottom.y - top.y, top: top.y, bottom: bottom.y, label: t.label }
        })
        const keys = [...new Set(g.menuTaps.filter(t => ['PageUp', 'PageDown', '/', 'Escape'].includes(t.key)).map(t => t.key))]
        const buttons = keys.map(key => {
          const rows = g.menuTaps.filter(t => t.key === key)
          const first = rows[0], topRow = Math.min(...rows.map(t => t.row)), bottomRow = Math.max(...rows.map(t => t.row))
          const top = scene.cellToScreen(first.x0 - 0.5, topRow - 0.5)
          const bottom = scene.cellToScreen(first.x1 - 0.5, bottomRow + 0.5)
          return { key, x: top.x, right: bottom.x, top: top.y, bottom: bottom.y, width: bottom.x - top.x, height: bottom.y - top.y }
        })
        return { cards, buttons, barTop: Math.min(...buttons.map(b => b.top)), page: g.menuPages.page, next: g.menuPages.next }
      })
      assert.ok(measured.cards.length, 'each shop page has items')
      for (const card of measured.cards) {
        assert.ok(card.height >= 44, `${viewport.width}px: ${card.label} target is ${card.height}px`)
        assert.ok(card.top >= 0 && card.bottom < measured.barTop, 'item fits above the bar')
        assert.match(card.label, /\d+ gold/)
        seen.push(card.key)
      }
      for (const b of measured.buttons) assert.ok(b.width >= 44 && b.height >= 44 && b.x >= 0 && b.right <= viewport.width && b.bottom <= viewport.height, `bar target: ${JSON.stringify(b)}`)
      if (measured.page === 1) await page.screenshot({ path: `${out}/mobile-shop-${viewport.width}.png`, timeout: 120_000 })
      if (measured.next === null) break
      const next = page.locator('section[aria-labelledby="m-sr-menu-title"] button[data-key="PageDown"]')
      await next.focus()
      await page.keyboard.press('Enter')
      await until(page, p => window.__umbral.game.menuPages?.page > p, measured.page)
      await settle(page)
      const focused = await page.evaluate(() => ({ key: document.activeElement?.getAttribute('data-key'), heading: document.activeElement?.id === 'm-sr-menu-title', last: window.__umbral.game.menuPages.next === null }))
      assert.ok(focused.key === 'PageDown' || focused.last && focused.heading, 'paging retains its Next button or the last page heading when Next is gone')
      if (focused.heading) {
        await page.keyboard.press('Tab')
        assert.ok(await page.evaluate(() => document.activeElement?.matches('section[aria-labelledby="m-sr-menu-title"] button')), 'last page heading leads to a native control')
      }
    }
    assert.deepEqual(seen, ['1', '2', '3', '4', '5', '6', '7', '8'])
    await terminalKey(page, 'Tab')
    await until(page, () => window.__umbral.game.storeSell)
    await terminalKey(page, 'Tab')
    await until(page, () => !window.__umbral.game.storeSell && window.__umbral.game.menuPages?.page === 1)
    await settle(page)
    // Both the upper and lower edge of the ration card must buy the ration, not its neighbour.
    for (const edge of ['top', 'bottom']) {
      const before = await page.evaluate(edge => {
        const { game: g, scene } = window.__umbral
        const rows = g.menuTaps.filter(t => t.key === '1').map(t => t.row)
        const row = edge === 'top' ? Math.min(...rows) - 0.25 : Math.max(...rows) + 0.25
        const point = scene.cellToScreen(40, row)
        const label = g.menuTaps.find(t => t.key === '1' && t.label).label
        return { ...point, gold: g.p.gold, price: Number(/(\d+) gold/.exec(label)[1]), qty: g.p.inv.filter(i => i.id === 'ration').reduce((n, i) => n + i.qty, 0) }
      }, edge)
      await page.touchscreen.tap(before.x, before.y)
      await until(page, b => window.__umbral.game.p.gold === b.gold - b.price, before)
      assert.equal(await page.evaluate(() => window.__umbral.game.p.inv.filter(i => i.id === 'ration').reduce((n, i) => n + i.qty, 0)), before.qty + 1)
      await settle(page)
    }
    await terminalKey(page, 'Escape')
    await action(page, 'Pack').tap()
    await until(page, () => window.__umbral.game.mode === 'inv' && window.__umbral.game.menuTaps?.some(t => t.key.startsWith('#')))
    await settle(page)
    await page.screenshot({ path: `${out}/mobile-pack-${viewport.width}.png`, timeout: 120_000 })
    await terminalKey(page, 'Escape')
    console.log(`mobile: ${viewport.width}x${viewport.height} item targets and edge purchases passed`)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => {
    const { game: g, processEvents } = window.__umbral
    g.meta.gods = false; g.classChoice = 'asipu'; g.newGame('Spell reader', 'mobile-spells', { inherit: false })
    g.p.lvl = 9; g.p.sp = 0; processEvents()
  })
  await action(page, 'Cast').tap()
  await until(page, () => window.__umbral.game.mode === 'spells')
  await settle(page)
  await page.screenshot({ path: `${out}/mobile-spells.png`, timeout: 120_000 })
  await terminalKey(page, 'Escape')
  console.log('mobile: availability, prayer, More and zero-SP Cast passed')
}
