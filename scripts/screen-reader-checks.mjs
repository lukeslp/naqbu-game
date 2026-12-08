// Browser checks for the terminal menus' readable text and native keyboard controls.
import { terminalKey, terminalTarget, waitGameFrame } from './browser-game-controls.mjs'
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 20_000 })

export async function historySemantics(page, opener) {
  const before = await page.evaluate(() => {
    const { game } = window.__umbral
    game.say('A long explanation can be read to its very last word, even on a phone whose message strip has room for only a little of it.', 0xffffff, 'food')
    const { p, lv, rng, runId } = game.serialize()
    return JSON.stringify({ p, lv, rng, runId })
  })
  await opener.waitFor({ state: 'visible', timeout: 20_000 })
  await opener.focus()
  await page.keyboard.press('Enter')
  await until(page, () => document.querySelector('.sr-screen')?.dataset.mode === 'history' && !document.querySelector('.sr-screen').hidden)
  if (!(await page.locator('.sr-screen-body').textContent()).includes('only a little of it.')) throw new Error('Messages: the semantic log lost the end of a long message')
  await page.keyboard.press('Home')
  await until(page, () => window.__umbral.game.historyScroll === 0)
  await page.keyboard.press('End')
  const offset = await page.evaluate(() => window.__umbral.game.historyScroll)
  const compact = await page.evaluate(() => document.body.classList.contains('portrait-touch'))
  // A click on plain text must not strand Tab outside the readable controls.
  const blank = await page.evaluate(() => window.__umbral.scene.cellToScreen(document.body.classList.contains('portrait-touch') ? 35 : 24, 4))
  if (compact) await page.locator('.sr-screen h2').focus()
  else await page.mouse.click(blank.x, blank.y)
  await page.keyboard.press('Tab')
  await until(page, () => !!document.activeElement?.closest('.sr-screen'))
  const link = page.locator('.sr-screen button').filter({ hasText: 'Explain: Rest and food' }).last()
  const key = await link.getAttribute('data-key')
  await link.focus()
  await page.keyboard.press('Enter')
  await until(page, () => document.querySelector('.sr-screen')?.dataset.mode === 'explain' && document.activeElement?.id === 'sr-screen-title')
  await page.keyboard.press('Escape')
  await until(page, key => document.querySelector('.sr-screen')?.dataset.mode === 'history' && document.activeElement?.getAttribute('data-key') === key, key)
  if (await page.evaluate(() => window.__umbral.game.historyScroll) !== offset) throw new Error('Explain: Back lost the reading position')
  // Clicking the terminal's closing row moves focus outside the semantic copy before it closes.
  await terminalKey(page, 'Escape', { touch: compact })
  await until(page, () => window.__umbral.game.mode === 'play' && document.querySelector('.sr-screen')?.hidden)
  await until(page, selector => document.activeElement?.matches(selector), await opener.evaluate(el => el.classList.contains('log-open') ? '.log-open' : '.m-msgs'))
  const after = await page.evaluate(() => {
    const { p, lv, rng, runId } = window.__umbral.game.serialize()
    return JSON.stringify({ p, lv, rng, runId })
  })
  if (after !== before) throw new Error('Messages: reading changed the hero, floor or random state')
}

export async function settingsSemantics(page) {
  const screen = page.locator('.sr-screen')
  await until(page, () => document.querySelector('.sr-screen h2')?.textContent === 'Settings')
  const compact = await page.evaluate(() => document.body.classList.contains('portrait-touch'))
  const { lines, size } = await page.evaluate(() => ({ lines: window.__umbral.game.settingsLines().map(({ key, label, value }) => ({ key, label, value })), size: window.__umbral.game.settingsPageSize }))
  const pages = Math.ceil(lines.length / size)
  if (lines.length !== 11) throw new Error(`Settings: expected eleven choices, found ${lines.length}`)
  const navigate = async (key, target) => {
    const button = screen.locator(`button[data-key="${key}"]`)
    const label = await button.getAttribute('aria-label') ?? await button.textContent()
    const direction = key === 'ArrowRight' ? 'Next' : 'Previous'
    if (!label?.includes(direction)) throw new Error(`Settings: ${direction} page has no meaningful accessible name`)
    await button.focus()
    await page.keyboard.press('Enter')
    await until(page, ({ target, pages }) => window.__umbral.game.settingsPage === target && document.querySelector('.sr-screen-status')?.textContent?.includes(`Page ${target + 1} of ${pages}`), { target, pages })
    if (!(await button.evaluate(el => el === document.activeElement))) throw new Error(`Settings: ${direction} page lost its native button focus`)
  }
  while (await page.evaluate(() => window.__umbral.game.settingsPage) !== 0) await navigate('ArrowLeft', await page.evaluate(() => window.__umbral.game.settingsPage - 1))
  const heard = new Set()
  for (let group = 0; group < pages; group++) {
    if (group) await navigate('ArrowRight', group)
    const expected = lines.slice(group * size, group * size + size)
    await until(page, keys => {
      const actual = [...document.querySelectorAll('.sr-screen button[data-key]')].map(button => button.dataset.key).filter(key => /^[\dRP]$/.test(key))
      return JSON.stringify(actual) === JSON.stringify(keys)
    }, expected.map(line => line.key))
    const taps = await page.evaluate(() => [...new Set(window.__umbral.game.settingsTaps.map(row => row.key).filter(key => /^[\dRP]$/.test(key)))])
    if (JSON.stringify(taps) !== JSON.stringify(expected.map(line => line.key))) throw new Error(`Settings: terminal and semantic choices disagree on page ${group + 1}`)
    for (const { key, label, value } of expected) {
      const button = screen.locator(`button[data-key="${key}"]`)
      const text = await button.textContent()
      if (await button.count() !== 1 || !text?.includes(label) || !text.includes(value)) throw new Error(`Settings: missing ${label} and its current value ${value}`)
      heard.add(key)
    }
    await screen.locator('h2').focus()
    await page.keyboard.press('Tab')
    if (await page.evaluate(() => document.activeElement?.getAttribute('data-key')) !== expected[0].key) throw new Error(`Settings: Tab did not reach the first choice on page ${group + 1}`)
  }
  if (heard.size !== 11) throw new Error('Settings: some choices cannot be reached through the page controls')
  await navigate('ArrowRight', 0)
  await screen.locator('h2').focus()
  await page.keyboard.press('Tab')
  if (!(await screen.getByRole('button').first().evaluate(el => el === document.activeElement))) throw new Error('Settings: Tab from the heading did not reach its first control')
  const calm = screen.getByRole('button').filter({ hasText: 'Reduced motion and effects' })
  const before = await page.evaluate(() => window.__umbral.game.prefs.calm)
  await calm.focus()
  await until(page, () => window.__umbral.game.menuFocus === '3')
  await waitGameFrame(page)
  const box = await terminalTarget(page, '3')
  const viewport = page.viewportSize()
  // Native controls are intentionally clipped; the corresponding terminal target carries focus.
  if (box.width < (compact ? 44 : 1) || box.height < (compact ? 44 : 1) || box.x - box.width / 2 < 0 || box.y - box.height / 2 < 0 || box.x + box.width / 2 > viewport.width || box.y + box.height / 2 > viewport.height) throw new Error(`Settings: focused terminal target is not visibly usable: ${JSON.stringify(box)}`)
  await page.keyboard.press('Enter')
  await until(page, value => window.__umbral.game.prefs.calm !== value, before)
  await until(page, value => document.activeElement?.textContent?.includes('Reduced motion and effects') && document.activeElement.getAttribute('aria-pressed') === String(value), !before)
  await page.keyboard.press('Enter')
  await until(page, value => window.__umbral.game.prefs.calm === value, before)
  await until(page, value => document.activeElement?.getAttribute('aria-pressed') === String(value), before)
  await screen.locator('h2').focus()
}

export async function storySemantics(page) {
  await until(page, () => document.querySelector('.sr-screen h2')?.textContent?.includes('The descent'))
  const text = await page.locator('.sr-screen').textContent()
  if (!text.includes('Enki, lord of the Abzu') || !/1.*4/.test(text)) throw new Error('Story: first paragraph or page position is missing')
}

export async function phoneStoryControls(page) {
  await storySemantics(page)
  await page.locator('.sr-screen h2').focus()
  for (const [key, name] of [['Escape', 'Back'], ['Tab', 'Skip the story'], ['Enter', 'Next or reveal paragraph']]) {
    await page.keyboard.press('Tab')
    if (!(await page.locator(`.sr-screen button[data-key="${key}"]`).evaluate(el => el === document.activeElement))) throw new Error(`Story: forward Tab did not reach ${name}`)
  }
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await until(page, () => document.querySelector('.sr-screen-body')?.textContent?.includes('Go down through ten levels'))
  await terminalKey(page, 'Tab')
  await until(page, () => window.__umbral.game.mode === 'play')
}
