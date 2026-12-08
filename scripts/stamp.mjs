// Writes release.json into a build folder, as the deploy scripts do: the commit it was built from,
// whether the tree had uncommitted changes, and when. node scripts/stamp.mjs dist-itch
// "When" is the commit's time (or SOURCE_DATE_EPOCH when set), not the clock's, so two builds of one
// commit give the same files: F-Droid rebuilds the Android app and checks it against the signed one.
import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const dir = process.argv[2]
if (!dir) throw new Error('usage: node scripts/stamp.mjs <build folder>')
const git = cmd => execSync(`git ${cmd}`).toString().trim()
const builtAt = () => {
  const epoch = process.env.SOURCE_DATE_EPOCH || git('log -1 --format=%ct')
  return new Date(Number(epoch) * 1000).toISOString().replace(/\.\d+Z$/, 'Z')
}
// A store build says which store, so a folder of files can be told from the direct download's.
const store = process.env.VITE_NAQBU_STORE
// A build that keeps the page's handle for a headless check says so: it is not one to ship.
const handle = !!process.env.VITE_NAQBU_HANDLE
const release = { commit: git('rev-parse HEAD'), dirty: git('status --porcelain') !== '', builtAt: builtAt(), ...(store ? { store } : {}), ...(handle ? { handle: true } : {}) }
writeFileSync(`${dir}/release.json`, JSON.stringify(release) + '\n')
console.log(`stamped ${dir}: ${release.commit.slice(0, 7)}${release.dirty ? ' (dirty)' : ''}`)
