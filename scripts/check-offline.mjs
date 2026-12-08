// Fails the build when a built folder still knows of a score service: the game is offline, and no
// build may carry an /api/ address, the old King List page or board, or the making of an install
// id. node scripts/check-offline.mjs dist   (dist/ when no folder is named)
// A build that lives inside an app or another site (the downloaded clients, the itch build) is
// held to more: no privacy page and no page counter. node scripts/check-offline.mjs dist-native --embedded
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

/** What no shipped file may contain, and why. */
export const FORBIDDEN = [
  [/\/api\//, 'an /api/ address'],
  [/kinglist/i, 'the King List page'],
  [/King List/, 'the King List by name'],
  [/umbral\.player/, 'the install id\'s storage key'],
  [/scores\?by=|\/reports\b/, 'a score service route'],
]
/** What no file of an embedded build may contain: the page counter is the website's alone. */
export const FORBIDDEN_EMBEDDED = [
  [/stats\.dr\.eamer\.dev|goatcounter/i, 'the website\'s page counter'],
]
/** Files that never speak of the board in the game's own voice. */
const MAY_MENTION = /(^|\/)(LICENSE\.txt|release\.json|build-provenance\.json)$/
/** The website's privacy page says what earlier versions did. Only the web build carries it. */
const PRIVACY = /(^|\/)privacy\.html$/

const walk = dir => readdirSync(dir).flatMap(name => {
  const p = join(dir, name)
  return statSync(p).isDirectory() ? walk(p) : [p]
})

/** Every forbidden thing found in a built folder, as "file: what". */
export function offlineFaults(dir, { embedded = false } = {}) {
  const faults = []
  for (const path of walk(dir)) {
    const name = relative(dir, path)
    const text = /\.(js|mjs|css|html|json|webmanifest|txt|svg)$/.test(path) ? readFileSync(path, 'utf8') : null
    if (basename(path) === 'kinglist.html') faults.push(`${name}: the King List page itself`)
    if (embedded) {
      if (PRIVACY.test(name)) faults.push(`${name}: the privacy page, which belongs to the website`)
      if (text !== null) for (const [pattern, what] of FORBIDDEN_EMBEDDED) if (pattern.test(text)) faults.push(`${name}: ${what}`)
    }
    if (text === null || MAY_MENTION.test(name) || (!embedded && PRIVACY.test(name))) continue
    for (const [pattern, what] of FORBIDDEN) if (pattern.test(text)) faults.push(`${name}: ${what}`)
  }
  // A folder with no page at all is not a build.
  if (!walk(dir).some(p => p.endsWith('index.html'))) faults.push('no index.html: not a built folder')
  return faults
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  const embedded = args.includes('--embedded')
  const dir = args.find(a => !a.startsWith('--')) ?? 'dist'
  const faults = offlineFaults(dir, { embedded })
  if (faults.length) {
    for (const fault of faults) console.error(`not offline: ${fault}`)
    process.exit(1)
  }
  console.log(`offline: ${dir} names no score service, board or install id${embedded ? ', and carries no privacy page or page counter' : ''}`)
}
