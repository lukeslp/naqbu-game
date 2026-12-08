// Fails the build when its JavaScript holds syntax the oldest supported web view cannot parse.
// The iPhone and iPad app runs from iOS 15.0, and WebKit reads a class static block only from
// 16.4: one in the bundle (three.js writes them) and the page never starts there. The build
// target in vite.config.ts rewrites them; this holds it. node scripts/check-syntax.mjs dist-native
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

/** Syntax newer than Safari 15, as it appears in built files, and its name. */
export const TOO_NEW = [
  [/\bstatic\s*\{/, 'a class static block (Safari 16.4)'],
]

const walk = dir => readdirSync(dir).flatMap(name => {
  const p = join(dir, name)
  return statSync(p).isDirectory() ? walk(p) : [p]
})

/** Every script in a built folder that holds such syntax, as "file: what". */
export function syntaxFaults(dir) {
  const faults = []
  for (const path of walk(dir)) {
    if (!/\.m?js$/.test(path)) continue
    const text = readFileSync(path, 'utf8')
    for (const [pattern, what] of TOO_NEW) if (pattern.test(text)) faults.push(`${relative(dir, path)}: ${what}`)
  }
  return faults
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] ?? 'dist'
  const faults = syntaxFaults(dir)
  if (faults.length) {
    for (const fault of faults) console.error(`will not parse on iOS 15: ${fault}`)
    process.exit(1)
  }
  console.log(`syntax: ${dir} holds no class static block, which Safari 15 cannot parse`)
}
