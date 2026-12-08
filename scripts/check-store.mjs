// Fails a store build (pnpm build:play, pnpm build:appstore) whose scripts hold the page's handle
// for scripts, window.__umbral. It reads the files, not the stamp: VITE_NAQBU_HANDLE set in an env
// file reaches the build and never release.json. Asked for on the command line, for a headless
// check, the handle is let through and named. node scripts/check-store.mjs dist-native
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

const walk = dir => readdirSync(dir).flatMap(name => {
  const p = join(dir, name)
  return statSync(p).isDirectory() ? walk(p) : [p]
})

/** The scripts in a built folder that hold the handle. */
export function handleFiles(dir) {
  return walk(dir).filter(path => /\.m?js$/.test(path) && readFileSync(path, 'utf8').includes('__umbral')).map(path => relative(dir, path))
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] ?? 'dist-native'
  const held = handleFiles(dir)
  if (held.length && !process.env.VITE_NAQBU_HANDLE) {
    for (const file of held) console.error(`not a store build: ${file} holds window.__umbral`)
    console.error('VITE_NAQBU_HANDLE reached the build from an env file; release.json does not say so. Remove it and build again.')
    process.exit(1)
  }
  console.log(held.length ? `store: ${dir} keeps window.__umbral for a headless check. Not a build to ship.` : `store: ${dir} holds no handle for scripts`)
}
