// Browser checks use the same drawn hit regions a player sees. Semantic controls remain
// separately testable with keyboard focus; their clipped boxes are not touch targets.
import assert from 'node:assert/strict'

export async function waitGameFrame(page) {
  await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    window.__umbral.fx.snap()
    window.__umbral.scene.snapMorph()
    await new Promise(resolve => requestAnimationFrame(resolve))
  })
}

export async function terminalTarget(page, key) {
  await waitGameFrame(page)
  await page.waitForFunction(key => window.__umbral.game.menuTaps?.some(t => t.key === key), key, { timeout: 120_000 })
  return page.evaluate(key => {
    const { game, scene } = window.__umbral
    const rows = game.menuTaps.filter(t => t.key === key)
    const first = rows[0], x0 = first.x0 ?? 20, x1 = first.x1 ?? 60
    const y0 = Math.min(...rows.map(t => t.row)), y1 = Math.max(...rows.map(t => t.row)) + 1
    const a = scene.cellToScreen(x0 - 0.5, y0 - 0.5), b = scene.cellToScreen(x1 - 0.5, y1 - 0.5)
    const center = scene.cellToScreen((x0 + x1 - 1) / 2, (y0 + y1 - 1) / 2)
    return { ...center, width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y), label: rows.find(t => t.label)?.label ?? '', row: y0, lastRow: y1 - 1, menuRows: game.menuRows }
  }, key)
}

export async function terminalKey(page, key, { touch = true } = {}) {
  const target = await terminalTarget(page, key)
  const viewport = page.viewportSize()
  assert(target.x - target.width / 2 >= -0.5 && target.x + target.width / 2 <= viewport.width + 0.5 && target.y - target.height / 2 >= -0.5 && target.y + target.height / 2 <= viewport.height + 0.5, `Clipped terminal target ${key}: ${JSON.stringify(target)}`)
  if (touch) await page.touchscreen.tap(target.x, target.y)
  else await page.mouse.click(target.x, target.y)
  await waitGameFrame(page)
}

/** Find a paged choice through its visible Previous/Next controls, never by mutating offsets. */
export async function revealTerminalKey(page, key, options) {
  await waitGameFrame(page)
  for (let n = 0; n < 40; n++) {
    const available = await page.evaluate(key => ({
      found: window.__umbral.game.menuTaps.some(t => t.key === key),
      previous: window.__umbral.game.menuTaps.some(t => t.key === 'PageUp'),
    }), key)
    if (available.found) return
    if (!available.previous) break
    await terminalKey(page, 'PageUp', options)
  }
  for (let n = 0; n < 40; n++) {
    const available = await page.evaluate(key => ({
      found: window.__umbral.game.menuTaps.some(t => t.key === key),
      next: window.__umbral.game.menuTaps.some(t => t.key === 'PageDown'),
    }), key)
    if (available.found) return
    assert(available.next, `No terminal choice ${key} on any page`)
    await terminalKey(page, 'PageDown', options)
  }
  assert.fail(`Terminal paging did not reach ${key}`)
}

export async function characterToStory(page, name, { touch = false } = {}) {
  await page.waitForFunction(() => window.__umbral.game.mode === 'name', null, { timeout: 120_000 })
  const steps = await page.evaluate(() => window.__umbral.game.nameSteps())
  for (const step of steps) {
    await waitGameFrame(page)
    assert.equal(await page.evaluate(() => window.__umbral.game.nameStepId), step)
    if (step === 'name' && name) await page.getByRole('textbox').first().fill(name)
    if (touch) await terminalKey(page, 'Enter')
    else {
      await page.keyboard.press('Enter')
      await waitGameFrame(page)
    }
  }
  await page.waitForFunction(() => window.__umbral.game.mode === 'intro', null, { timeout: 120_000 })
}
