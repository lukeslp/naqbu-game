// Linux only. Ubuntu since 24.04 stops a program that is not installed system-wide from making
// the user namespace Chromium's sandbox needs, and an unpacked Electron app then aborts before it
// draws anything. So the folder's `naqbu` is a small launcher that starts the real program,
// `naqbu-bin`, without that sandbox. The window loads only the game's own bundled files and one
// fixed HTTPS address (the score service), with no Node in the page and nowhere to navigate to.
const fs = require('node:fs')
const path = require('node:path')

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'linux') return
  const name = context.packager.executableName
  const launcher = path.join(context.appOutDir, name)
  fs.renameSync(launcher, `${launcher}-bin`)
  fs.writeFileSync(launcher, `#!/bin/sh\nexec "$(dirname "$(readlink -f "$0")")/${name}-bin" --no-sandbox "$@"\n`, { mode: 0o755 })
  // Two programs now sit in the folder, so the itch app is told which one to start.
  fs.writeFileSync(path.join(context.appOutDir, '.itch.toml'), `[[actions]]\nname = "play"\npath = "${name}"\n`)
}
