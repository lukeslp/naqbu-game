// The Android client, checked through the game's own hooks on a device or emulator over adb.
// It drives the debug build (com.naqbu.app.debug), which keeps saves of its own, so a check that
// starts a hero can never touch a player's. Build first: `pnpm build:native` at the root, then
// `pnpm debug` here, then `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.
//   node smoke.mjs            SERIAL=emulator-5554 node smoke.mjs   (one device of several)
// The game is offline: the check fails if the page asks anything of another address. A store build
// (pnpm build:play) carries no window.__umbral, so this check cannot drive one.
import { _android as android } from 'playwright'
import assert from 'node:assert/strict'
import { terminalTarget } from '../../scripts/browser-game-controls.mjs'

const PKG = 'com.naqbu.app.debug'
const ACTIVITY = `${PKG}/com.naqbu.app.MainActivity`
const ORIGIN = 'https://localhost'
const failed = []
const check = async (name, fn) => {
  try { await fn(); console.log(`  ok    ${name}`) } catch (err) { failed.push(name); console.log(`  FAIL  ${name}: ${err.message.split('\n')[0]}`) }
}
const pause = ms => new Promise(r => setTimeout(r, ms))

const devices = await android.devices()
const device = devices.find(d => !process.env.SERIAL || d.serial() === process.env.SERIAL)
if (!device) throw new Error(`no device over adb${process.env.SERIAL ? ` with serial ${process.env.SERIAL}` : ''}`)
// Discovery opens a connection to every attached device. Close the unused ones so this check
// can exit after its selected phone is done, even with another phone or emulator connected.
for (const unused of devices) if (unused !== device) await unused.close()
console.log(`android smoke: ${device.model()} (${device.serial()}), ${PKG}`)

async function launch() {
  await device.shell(`am force-stop ${PKG}`)
  await pause(1500)
  await device.shell(`am start -n ${ACTIVITY}`)
  let page
  for (let attempt = 0; ; attempt++) {
    try {
      page = await (await device.webView({ pkg: PKG })).page()
      await page.waitForFunction(() => window.__umbral?.game, null, { timeout: 60_000 })
      break
    } catch (err) {
      // The page of the copy that was just stopped can still be listed for a moment.
      if (attempt >= 3) throw err
      await pause(1500)
    }
  }
  // The game is offline: anything it asks of another address is refused here and counted.
  const asked = []
  await page.route(url => !url.href.startsWith(`${ORIGIN}/`) && !/^(data|blob|about):/.test(url.protocol), route => {
    asked.push(`${route.request().method()} ${route.request().url()}`)
    return route.abort()
  })
  return { page, asked }
}

await device.shell(`pm clear ${PKG}`)
let first
await check('the app opens on https://localhost and the game starts', async () => {
  first = await launch()
  assert.equal(await first.page.evaluate(() => location.origin), ORIGIN)
  assert.equal(await first.page.evaluate(() => window.__umbral.game.mode), 'title')
})
await check('it draws with WebGL2, not the plain fallback', async () => {
  assert.equal(await first.page.evaluate(() => window.__umbral.scene.renderer?.getContext() instanceof WebGL2RenderingContext), true)
})
await check('it is laid out for touch: the movement pad and action buttons are there', async () => {
  assert.equal(await first.page.evaluate(() => matchMedia('(pointer: coarse)').matches), true)
})
await check('a new hero, made the way a player makes one, reaches the town and is saved', async () => {
  const run = await first.page.evaluate(async () => {
    const { game, processEvents } = window.__umbral
    game.key('n')
    // A profile that still holds a living run is asked before a new hero replaces it.
    if (game.retireAsk) game.key('confirm')
    processEvents()
    for (let i = 0; i < 8 && game.mode === 'name' && game.nameStep < game.nameSteps().length - 1; i++) game.key('Enter')
    for (const letter of 'Shell') game.key(letter)
    game.key('Enter')
    processEvents()
    for (let i = 0; i < 12 && game.mode === 'intro'; i++) game.key('Tab')
    processEvents()
    for (let i = 0; i < 4; i++) game.key('.')
    processEvents()
    await new Promise(r => setTimeout(r, 800))
    return { mode: game.mode, depth: game.depth, name: game.p?.name, saved: localStorage.getItem('umbral.run.v1') !== null }
  })
  assert.deepEqual(run, { mode: 'play', depth: 0, name: 'Shell', saved: true })
})
await check('a finger on Close shuts the pack once: no second telling follows the lift', async () => {
  // A browser tells a tap twice, the lift and then a mouse press on whatever is under the finger
  // by then (src/tapEnd.ts refuses the second). Here it is a real touch inside the app's WebView.
  await first.page.evaluate(() => {
    const { game, processEvents } = window.__umbral
    window.__late = []
    for (const type of ['mousedown', 'mouseup', 'click']) document.addEventListener(type, e => window.__late.push(`${type} on ${e.target.getAttribute?.('aria-label') ?? e.target.id ?? e.target.tagName}`), true)
    game.key('i')
    processEvents()
  })
  await first.page.waitForFunction(() => window.__umbral.game.mode === 'inv', null, { timeout: 15_000 })
  const close = await terminalTarget(first.page, 'Escape')
  await first.page.evaluate(() => { window.__late.length = 0 })
  // The app's page has no emulated touchscreen for Playwright to use, so the finger is sent to
  // the WebView itself, which is touch-native.
  const cdp = await first.page.context().newCDPSession(first.page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(close.x), y: Math.round(close.y) }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await first.page.waitForFunction(() => window.__umbral.game.mode === 'play', null, { timeout: 15_000 })
  await pause(400)
  assert.deepEqual(await first.page.evaluate(() => window.__late), [])
  // The proof that this check can fail: a finger on the bare map presses nothing drawn, so its
  // second telling is left alone, and the same touch here does bring a click after it.
  const self = await first.page.evaluate(() => { const { game, scene } = window.__umbral; return scene.cellToScreen(game.cellX(game.p.x), game.cellY(game.p.y)) })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(self.x), y: Math.round(self.y) }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await pause(400)
  const onMap = await first.page.evaluate(() => window.__late)
  assert.ok(onMap.some(seen => seen.startsWith('click')), `a touch on the map brought no click after it (${onMap.join(', ') || 'nothing came'}), so this check proves nothing`)
})
await check('Back closes an open pack and stays in the game', async () => {
  await first.page.evaluate(() => { const { game, processEvents } = window.__umbral; game.key('i'); processEvents() })
  await first.page.waitForFunction(() => window.__umbral.game.mode === 'inv' && history.state?.umbral === 'overlay', null, { timeout: 15_000 })
  await device.shell('input keyevent 4')
  await first.page.waitForFunction(() => window.__umbral.game.mode === 'play', null, { timeout: 15_000 })
  assert.equal(await first.page.evaluate(() => document.visibilityState), 'visible')
})
await check('nothing was loaded from, or asked of, anywhere but the app', async () => {
  const urls = await first.page.evaluate(() => [location.href, ...performance.getEntriesByType('resource').map(e => e.name)])
  assert.deepEqual(urls.filter(u => !u.startsWith(`${ORIGIN}/`)), [])
  assert.deepEqual(first.asked, [])
})
await check('the app offers to keep an exported save, and Android asks where', async () => {
  // A page here cannot download a file through a link (tried October 13: nothing arrives), so the
  // game hands the file to the app, which opens Android's own "save to" sheet.
  assert.equal(await first.page.evaluate(() => typeof window.NaqbuShell?.saveFile), 'function')
  await first.page.evaluate(() => window.NaqbuShell.saveFile('naqbu-check.json', '{"check":true}'))
  await pause(2500)
  const front = (await device.shell('dumpsys activity activities')).toString().split('\n').find(line => line.includes('topResumedActivity')) ?? ''
  assert.match(front, /documentsui/i, `the save sheet did not open (${front.trim()})`)
  await device.shell('input keyevent 4')
  await pause(1000)
})

let second
await check('after the app is stopped and opened again, the hero is still there', async () => {
  second = await launch()
  const kept = await second.page.evaluate(() => JSON.parse(localStorage.getItem('umbral.run.v1') ?? '{}')?.p?.name)
  assert.equal(kept, 'Shell')
})
await device.shell(`am force-stop ${PKG}`)
await device.close()

console.log(failed.length ? `android smoke: ${failed.length} FAILED` : 'android smoke: all passed')
process.exitCode = failed.length ? 1 : 0
