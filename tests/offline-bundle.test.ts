import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
// @ts-expect-error a plain script, shared with the build
import { offlineFaults } from '../scripts/check-offline.mjs'
// @ts-expect-error a plain script, shared with the build
import { syntaxFaults } from '../scripts/check-syntax.mjs'
// @ts-expect-error a plain script, shared with the build
import { handleFiles } from '../scripts/check-store.mjs'

const scratch = mkdtempSync(join(tmpdir(), 'naqbu-offline-'))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

const walk = (dir: string): string[] => readdirSync(dir).flatMap(name => {
  const p = join(dir, name)
  return statSync(p).isDirectory() ? walk(p) : [p]
})

/** A real production build of one kind, as its package.json script makes it (the type check apart). */
function build(name: string, env: Record<string, string>): string {
  const out = join(scratch, name)
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VITEST|VITE_|NODE_ENV$|MODE$|TEST$)/.test(k))) as Record<string, string>
  execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], { env: { ...clean, NODE_ENV: 'production', ...env }, stdio: 'pipe' })
  return out
}

const BUILDS: [string, Record<string, string>][] = [
  ['web', {}],
  ['native', { VITE_NAQBU_SHELL: '1' }],
  ['appstore', { VITE_NAQBU_SHELL: '1', VITE_NAQBU_STORE: 'appstore', VITE_NAQBU_PRIVACY_URL: 'https://naqbu.com/privacy.html' }],
  ['play', { VITE_NAQBU_SHELL: '1', VITE_NAQBU_STORE: 'play', VITE_NAQBU_PRIVACY_URL: 'https://naqbu.com/privacy.html' }],
  ['itch', { VITE_NAQBU_EMBED: '1' }],
]

describe('every build is offline', () => {
  it.each(BUILDS)('the %s build names no score service, no board and no install id', (name, env) => {
    const out = build(name, env)
    const manifest = JSON.parse(readFileSync(join(out, 'manifest.webmanifest'), 'utf8'))
    expect(manifest).toMatchObject({ name: 'Naqbu', short_name: 'Naqbu', start_url: './' })
    expect(readFileSync(join(out, 'sw.js'), 'utf8')).toContain('naqbu-')
    // A build inside an app or another site is held to more: no privacy page, no page counter.
    const embedded = name !== 'web'
    expect(offlineFaults(out, { embedded })).toEqual([])
    if (name === 'web') {
      const worker = readFileSync(join(out, 'sw.js'), 'utf8')
      const files = JSON.parse(worker.match(/^const PRECACHE = (\[.*\])$/m)![1]) as string[]
      expect(files).toContain('./')
      const html = readFileSync(join(out, 'index.html'), 'utf8')
      for (const [, path] of html.matchAll(/(?:href|src)="\.\/((?:assets|fonts)\/[^"]+)"/g)) expect(files).toContain(path)
      for (const path of files) expect(statSync(join(out, path === './' ? 'index.html' : path)).isFile()).toBe(true)
    }
    expect(walk(out).some(p => p.endsWith('privacy.html'))).toBe(!embedded)
    const pages = walk(out).filter(p => p.endsWith('.html')).map(p => readFileSync(p, 'utf8')).join('\n')
    expect(/stats\.dr\.eamer\.dev|goatcounter/i.test(pages)).toBe(!embedded)
    // iOS 15 cannot parse a class static block; three.js writes six, and the build target rewrites them.
    expect(syntaxFaults(out)).toEqual([])
    const scripts = walk(out).filter(p => p.endsWith('.js')).map(p => readFileSync(p, 'utf8')).join('\n')
    // Nothing of the board's own words is left in the code a player runs.
    for (const gone of ['Post high scores', 'Hidden names', 'Report this name', 'Post to the King List', 'scoresUrl', 'kingBoard']) expect(scripts, gone).not.toContain(gone)
    // A store's app has no handle for scripts and no testing mode's words.
    if (env.VITE_NAQBU_STORE) {
      expect(scripts).not.toContain('__umbral')
      expect(handleFiles(out)).toEqual([])
      expect(scripts).not.toContain('God mode')
      // A store's app sends no one to the web game.
      expect(scripts).not.toContain('also plays in a browser')
    } else expect(scripts).toContain('__umbral')
    // An app has no address bar: only a page in a browser tells how to replay a seed from it.
    expect(scripts.includes('replay it with ?seed=')).toBe(!env.VITE_NAQBU_SHELL)
    // Only the web game looks for a newer release, and only on its own site; a packaged or embedded build never does.
    expect(scripts.includes('release.json?check=')).toBe(name === 'web')
  }, 120_000)

  it('the source asks for nothing but its own files: the page again (Refresh App), release.json, and the service worker\'s copies', () => {
    const calls = walk('src').filter(p => /\.(ts|js)$/.test(p)).flatMap(p =>
      readFileSync(p, 'utf8').split('\n').filter(line => /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/.test(line)).map(() => p.replace(/\\/g, '/')))
    expect([...new Set(calls)].sort()).toEqual(['src/refreshApp.ts', 'src/service-worker.js', 'src/updateCheck.ts'])
    expect(readFileSync('src/updateCheck.ts', 'utf8')).toContain("host.fetch(`./release.json?check=${Date.now()}`")
    // No page of the site is a score board, and no script builds one.
    expect(walk('.').length).toBeGreaterThan(0)
    for (const gone of ['kinglist.html', 'src/kinglist.ts', 'src/kings.ts', 'src/api.ts', 'src/hiddenNames.ts', 'src/game/kingsMenu.ts']) expect(() => statSync(gone), gone).toThrow()
    expect(readFileSync('package.json', 'utf8')).not.toContain('VITE_NAQBU_API_BASE')
  })

  it('the check itself catches a folder that still names the board, and lets the privacy page say what it says', () => {
    const dir = join(scratch, 'fixture')
    mkdirSync(join(dir, 'assets'), { recursive: true })
    writeFileSync(join(dir, 'index.html'), '<!doctype html><script type="module" src="./assets/main.js"></script>')
    writeFileSync(join(dir, 'assets', 'main.js'), 'console.log("offline")')
    writeFileSync(join(dir, 'privacy.html'), 'Versions before this one had the King List.')
    expect(offlineFaults(dir)).toEqual([])
    writeFileSync(join(dir, 'assets', 'main.js'), 'fetch("https://naqbu.com/api/scores?by=deepest")')
    expect(offlineFaults(dir)).toEqual(['assets/main.js: an /api/ address', 'assets/main.js: a score service route'])
    writeFileSync(join(dir, 'assets', 'main.js'), 'const title = "The King List"; localStorage.getItem("umbral.player.v1")')
    expect(offlineFaults(dir)).toEqual(['assets/main.js: the King List by name', "assets/main.js: the install id's storage key"])
  })

  it('holds a build inside an app or another site to more: no privacy page, no board page, no page counter in any file', () => {
    const dir = join(scratch, 'embedded')
    mkdirSync(join(dir, 'assets'), { recursive: true })
    writeFileSync(join(dir, 'index.html'), '<!doctype html><script type="module" src="./assets/main.js"></script>')
    writeFileSync(join(dir, 'assets', 'main.js'), 'console.log("offline")')
    expect(offlineFaults(dir, { embedded: true })).toEqual([])
    // The website's privacy page: allowed to speak of the board on the web, refused whole in an app.
    writeFileSync(join(dir, 'privacy.html'), 'Versions before this one had the King List.')
    expect(offlineFaults(dir)).toEqual([])
    expect(offlineFaults(dir, { embedded: true })).toEqual(['privacy.html: the privacy page, which belongs to the website', 'privacy.html: the King List by name'])
    rmSync(join(dir, 'privacy.html'))
    // The counter, by its address or its name, in a page or a script.
    writeFileSync(join(dir, 'index.html'), '<!doctype html><script data-goatcounter="https://stats.dr.eamer.dev/count" async src="https://stats.dr.eamer.dev/count.js"></script>')
    expect(offlineFaults(dir)).toEqual([])
    expect(offlineFaults(dir, { embedded: true })).toEqual(["index.html: the website's page counter"])
    writeFileSync(join(dir, 'index.html'), '<!doctype html>')
    writeFileSync(join(dir, 'assets', 'main.js'), 'new Image().src = "https://stats.dr.eamer.dev/count?p=/"')
    expect(offlineFaults(dir, { embedded: true })).toEqual(["assets/main.js: the website's page counter"])
    writeFileSync(join(dir, 'assets', 'main.js'), 'console.log("offline")')
    // The old board's page, in any build, even empty.
    writeFileSync(join(dir, 'kinglist.html'), '')
    expect(offlineFaults(dir)).toEqual(['kinglist.html: the King List page itself'])
    expect(offlineFaults(dir, { embedded: true })).toEqual(['kinglist.html: the King List page itself'])
  })

  it('the syntax check catches a class static block, minified or not, and the store check a kept handle', () => {
    const dir = join(scratch, 'syntax')
    mkdirSync(join(dir, 'assets'), { recursive: true })
    writeFileSync(join(dir, 'assets', 'main.js'), 'class A{static x=1;static f(){return{static:1}}}')
    expect(syntaxFaults(dir)).toEqual([])
    writeFileSync(join(dir, 'assets', 'three.js'), 'class B{static{B.x=1}}')
    expect(syntaxFaults(dir)).toEqual(['assets/three.js: a class static block (Safari 16.4)'])
    writeFileSync(join(dir, 'assets', 'three.js'), 'class B {\n  static {\n    B.x = 1\n  }\n}')
    expect(syntaxFaults(dir)).toEqual(['assets/three.js: a class static block (Safari 16.4)'])
    expect(handleFiles(dir)).toEqual([])
    writeFileSync(join(dir, 'assets', 'main.js'), 'window.__umbral={}')
    expect(handleFiles(dir)).toEqual(['assets/main.js'])
  })

  it('every build script runs the checks, and the iPhone archive reads the scripts for a handle, not only the stamp', () => {
    const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts as Record<string, string>
    expect(Object.keys(scripts).filter(key => key.startsWith('build:')).sort()).toEqual([
      'build:appstore', 'build:itch', 'build:native', 'build:play',
    ])
    for (const name of ['build', 'build:itch', 'build:native']) expect(scripts[name], name).toContain('node scripts/check-syntax.mjs')
    for (const name of ['build:itch', 'build:native']) expect(scripts[name], name).toMatch(/check-offline\.mjs dist-\w+ --embedded/)
    for (const name of ['build:play', 'build:appstore']) expect(scripts[name], name).toMatch(/pnpm build:native && node scripts\/check-store\.mjs dist-native$/)
    expect(readFileSync('vite.config.ts', 'utf8')).toContain("target: ['es2022', 'safari15']")
    const guard = readFileSync('shells/ios/ios/App/App.xcodeproj/project.pbxproj', 'utf8')
    expect(guard).toContain(`grep -rq --include='*.js' '__umbral' \\"$SRCROOT/App/public\\"`)
  })
})
