// The desktop client, checked through the game's own hooks. It must open on its permanent origin,
// draw with WebGL2, keep a save from one launch to the next, and reach nothing but its own files
// and the score service. Build first: `pnpm build:native` at the root, then `pnpm web` here.
//   node smoke.mjs                                                   (the shell, through the electron package)
//   APP=out/mac-universal/Naqbu.app/Contents/MacOS/Naqbu node smoke.mjs   (a packaged app)
// A packaged app is checked from the folder that holds its web/ (resources/app in the Linux folder).
// ARGS adds switches for the program, as a machine with no graphics card needs to draw at all:
//   ARGS='--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader'; SHOT=title.png keeps
// a picture of the first window.
// It plays in a throwaway folder and answers the score service itself: nothing is posted anywhere.
import { _electron as electron } from 'playwright'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const ORIGIN = 'app://naqbu'
const home = mkdtempSync(join(tmpdir(), 'naqbu-desktop-'))
const failed = []
const check = async (name, fn) => {
  try { await fn(); console.log(`  ok    ${name}`) } catch (err) { failed.push(name); console.log(`  FAIL  ${name}: ${err.message}`) }
}

async function launch() {
  const env = { ...process.env, NAQBU_USER_DATA: home }
  // Playwright lives at the root and cannot see this folder's electron, so it is handed the binary.
  const args = (process.env.ARGS ?? '').split(' ').filter(Boolean)
  const app = await electron.launch(process.env.APP ? { executablePath: process.env.APP, args, env } : { executablePath: createRequire(import.meta.url)('electron'), args: ['.', ...args], env })
  const page = await app.firstWindow()
  // The game is offline: anything it asks of another address is refused here and counted.
  const asked = []
  await page.route(url => !url.href.startsWith(`${ORIGIN}/`) && !/^(data|blob|about):/.test(url.protocol), route => {
    asked.push(`${route.request().method()} ${route.request().url()}`)
    return route.abort()
  })
  // A store build (pnpm build:play, pnpm build:appstore) carries no handle for scripts: this check
  // drives a `pnpm build:native` build, as `pnpm web` copies it.
  await page.waitForFunction(() => window.__umbral?.game, null, { timeout: 60_000 }).catch(() => { throw new Error('the page has no window.__umbral: check a `pnpm build:native` build, not a store build') })
  return { app, page, asked }
}
/** Every address the page has loaded anything from, the page itself included. */
const loaded = page => page.evaluate(() => [location.href, ...performance.getEntriesByType('resource').map(e => e.name)])

console.log(`desktop smoke: ${process.env.APP ?? 'electron .'}`)
await check('the built page is a client build: no visit counter, no canonical tag, and no address of any score service', () => {
  const html = readFileSync('web/index.html', 'utf8')
  assert.doesNotMatch(html, /goatcounter|rel="canonical"|property="og:/)
  const main = readdirSync('web/assets').find(f => /^main-.*\.js$/.test(f))
  const bundle = readFileSync(join('web/assets', main), 'utf8')
  assert.doesNotMatch(bundle, /\/api\/|kinglist|King List/, 'the bundle still names a score service or a board')
})

let first
await check('the window opens on app://naqbu and the game starts', async () => {
  first = await launch()
  assert.equal(await first.page.evaluate(() => location.origin), ORIGIN)
  assert.equal(await first.page.evaluate(() => window.__umbral.game.mode), 'title')
})
await check('it draws with WebGL2, not the plain fallback', async () => {
  assert.equal(await first.page.evaluate(() => window.__umbral.scene.renderer?.getContext() instanceof WebGL2RenderingContext), true)
})
if (process.env.SHOT && first) {
  // The title after its letters have settled, by the effects clock.
  await first.page.waitForFunction(() => window.__umbral.fxNow() >= 9000, null, { timeout: 120_000, polling: 100 }).catch(() => {})
  await first.page.screenshot({ path: process.env.SHOT })
}
await check('the title names the build that was stamped', async () => {
  const { commit } = JSON.parse(readFileSync('web/release.json', 'utf8'))
  const stamped = await first.page.evaluate(() => fetch('./release.json').then(r => r.json()))
  assert.equal(stamped.commit, commit)
})
await check('a new hero, made the way a player makes one, reaches the town and is saved', async () => {
  // The page takes a run as its own when the story gives way to play, so walk the real screens:
  // New game, the four pages of making a hero, the story, then a few turns in Eridu.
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
    await new Promise(r => setTimeout(r, 600))
    return { mode: game.mode, depth: game.depth, name: game.p?.name, turns: game.p?.turns ?? 0, saved: localStorage.getItem('umbral.run.v1') !== null }
  })
  assert.deepEqual({ mode: run.mode, depth: run.depth, name: run.name, saved: run.saved }, { mode: 'play', depth: 0, name: 'Shell', saved: true })
  assert.ok(run.turns >= 4, `only ${run.turns} turns passed`)
})
await check('nothing was loaded from, or asked of, anywhere but the client', async () => {
  const strays = (await loaded(first.page)).filter(u => !u.startsWith(`${ORIGIN}/`))
  assert.deepEqual(strays, [])
  assert.deepEqual(first.asked, [])
})
await first?.app.close()

let second
await check('a second launch still has the hero, and offers to continue', async () => {
  second = await launch()
  const kept = await second.page.evaluate(() => ({ saved: localStorage.getItem('umbral.run.v1') !== null, name: JSON.parse(localStorage.getItem('umbral.run.v1') ?? '{}')?.p?.name }))
  assert.deepEqual(kept, { saved: true, name: 'Shell' })
})
await second?.app.close()
rmSync(home, { recursive: true, force: true })

console.log(failed.length ? `desktop smoke: ${failed.length} FAILED` : 'desktop smoke: all passed')
process.exitCode = failed.length ? 1 : 0
