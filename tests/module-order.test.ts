import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../', import.meta.url))

// The dev lab uses native modules. Vite's test loader tolerates an uninitialized import that a
// browser rejects, so evaluate the actual engine with native module linking in a fresh process.
const nativeImport = `
  import { readFileSync, existsSync } from 'node:fs'
  import { dirname, resolve } from 'node:path'
  import { SourceTextModule } from 'node:vm'
  import ts from 'typescript'
  const modules = new Map()
  function load(file) {
    if (modules.has(file)) return modules.get(file)
    const source = ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText
    const mod = new SourceTextModule(source, {
      identifier: file,
      initializeImportMeta(meta) { meta.env = {} },
    })
    modules.set(file, mod)
    return mod
  }
  const first = load(resolve(process.argv[1]))
  await first.link((name, from) => {
    const path = resolve(dirname(from.identifier), name)
    return load(existsSync(path + '.ts') ? path + '.ts' : resolve(path, 'index.ts'))
  })
  await first.evaluate()
  const { Game, MAX_INV } = modules.get(resolve('src/game/game.ts')).namespace
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Lab', 'module-order', { inherit: false })
  const sizes = [0, 1, 2, 3].map(tier => {
    g.town.packTier = tier
    return g.packSize()
  })
  console.log(JSON.stringify({ base: MAX_INV, sizes }))
`

describe('the game and lab start in either module order', () => {
  it.each(['src/game/game.ts', 'src/game/town.ts'])('loads %s first and keeps every pack size', entry => {
    const result = execFileSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '-e', nativeImport, entry], {
      cwd: root, encoding: 'utf8', timeout: 15000, env: { ...process.env, NODE_NO_WARNINGS: '1' },
    })
    expect(JSON.parse(result)).toEqual({ base: 22, sizes: [22, 26, 30, 34] })
  }, 15000)
})
