// Naqbu's desktop window. The game's own files (web/, a copy of dist-native/) are served from an
// origin of their own, app://naqbu, so a hero's saves stay put from one build to the next.
// Nothing of the game lives here: no rules, no drawing, no Node in the page.
const { app, BrowserWindow, Menu, net, protocol, shell } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

// Permanent: saves and settings are kept under this origin. Changing it orphans them.
const ORIGIN = 'app://naqbu'
const WEB = path.join(__dirname, 'web')

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
])

// A check plays in a throwaway folder (smoke.mjs), never among a player's saves.
if (process.env.NAQBU_USER_DATA) app.setPath('userData', process.env.NAQBU_USER_DATA)
if (!app.requestSingleInstanceLock()) app.quit()

/** Only files inside web/ are ever served; anything else is not found. */
function serve(request) {
  const url = new URL(request.url)
  const file = path.normalize(path.join(WEB, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)))
  if (url.host !== 'naqbu' || !file.startsWith(WEB + path.sep)) return new Response('Not found', { status: 404 })
  return net.fetch(pathToFileURL(file).toString())
}

/** A link to another site opens in the player's browser; the window never leaves the game. */
const outside = url => { if (url.startsWith('https://')) shell.openExternal(url) }

function openWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 640, minHeight: 400,
    title: 'Naqbu', backgroundColor: '#000000', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  })
  win.webContents.setWindowOpenHandler(({ url }) => { outside(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(`${ORIGIN}/`)) return
    event.preventDefault()
    outside(url)
  })
  win.loadURL(`${ORIGIN}/`)
}

// The game reads every key itself, so the menu keeps only what a window needs: no Reload, whose
// shortcut would throw away a turn in progress.
function menu() {
  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }] },
    { role: 'windowMenu' },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

app.whenReady().then(() => {
  protocol.handle('app', serve)
  menu()
  openWindow()
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) openWindow() })
})
app.on('second-instance', () => {
  const [win] = BrowserWindow.getAllWindows()
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.focus()
})
app.on('window-all-closed', () => app.quit())
