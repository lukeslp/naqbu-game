import { execSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * A downloaded client (VITE_NAQBU_SHELL, `pnpm build:native`) is not the web page: it carries no
 * visit counter, and no canonical or social tags naming a site it is not served from. The itch
 * build (VITE_NAQBU_EMBED) lives inside another site and loads no counter either. Neither carries
 * the privacy page: that page is the website's and counts its own views, and the game links to
 * the published one (scripts/check-offline.mjs --embedded holds both).
 */
function shellHead(): Plugin {
  const shell = !!process.env.VITE_NAQBU_SHELL
  const embedded = shell || !!process.env.VITE_NAQBU_EMBED
  let out = ''
  return {
    name: 'shell-head',
    configResolved(config) { if (config.command === 'build') out = resolve(config.root, config.build.outDir) },
    transformIndexHtml(html) {
      if (!embedded) return html
      const page = html.replace(/\s*<script data-goatcounter[^>]*><\/script>/, '')
      if (!shell) return page
      return page
        .replace(/\s*<link rel="canonical"[^>]*>/, '')
        .replace(/\s*<meta (property|name)="(og|twitter):[^>]*>/g, '')
    },
    closeBundle() {
      if (embedded && out) rmSync(join(out, 'privacy.html'), { force: true })
    },
  }
}

/** Naqbu on a phone and on a desktop, for the install sheet (public/screenshots, public/og.png). */
const SCREENSHOTS = [
  { src: 'screenshots/phone-title.jpg', sizes: '750x1624', type: 'image/jpeg', form_factor: 'narrow', label: 'The title page' },
  { src: 'screenshots/phone-town.jpg', sizes: '750x1624', type: 'image/jpeg', form_factor: 'narrow', label: 'Eridu, the town above the dungeon' },
  { src: 'screenshots/phone-dungeon.jpg', sizes: '750x1624', type: 'image/jpeg', form_factor: 'narrow', label: 'Exploring the dungeon' },
  { src: 'og.png', sizes: '1200x630', type: 'image/png', form_factor: 'wide', label: 'Naqbu at 250 ft, the River Hubur' },
]

/** iPhone screens with a launch image: CSS width, height and pixel ratio, portrait. */
const LAUNCH_IMAGES: [number, number, number][] = [
  [440, 956, 3], [430, 932, 3], [420, 912, 3], [402, 874, 3], [393, 852, 3], [428, 926, 3],
  [390, 844, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [375, 667, 2],
]

/**
 * Installable as an app on phones and desktops: the Naqbu web app manifest,
 * the icons in public/icons, Apple's home-screen tags, and sw.js (src/service-worker.js) with this
 * release's cache name, scoped to the game's own folder. Only the game page links them.
 */
function installable(build: string): Plugin {
  const name = 'Naqbu'
  const prefix = 'naqbu-'
  const description = 'An ASCII roguelike in Mesopotamian myth: ten levels down from Eridu to the Abzu, the screen a generation of graphics newer at each.'
  return {
    name: 'installable',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml(html, ctx) {
      if (!/(^|\/)index\.html$/.test(ctx.filename)) return html
      const tags = [
        '<link rel="manifest" href="./manifest.webmanifest" />',
        '<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png" />',
        '<meta name="mobile-web-app-capable" content="yes" />',
        '<meta name="apple-mobile-web-app-capable" content="yes" />',
        `<meta name="apple-mobile-web-app-title" content="${name}" />`,
        // Opaque: the game starts below the status bar, so nothing is drawn under the clock.
        '<meta name="apple-mobile-web-app-status-bar-style" content="black" />',
        // iOS opens an installed app on its launch image, chosen by screen; without one it shows a
        // blank screen. Black with the icon, one per current iPhone (public/icons/launch).
        ...LAUNCH_IMAGES.map(([w, h, r]) => `<link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" href="./icons/launch/launch-${w * r}x${h * r}.png" />`),
      ]
      return html.replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '').replace('</head>', `  ${tags.join('\n    ')}\n  </head>`)
    },
    generateBundle(_options, bundle) {
      const manifest = {
        name, short_name: name, description, id: './', start_url: './', scope: './',
        display: 'standalone', orientation: 'any', background_color: '#000000', theme_color: '#000000', categories: ['games'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        screenshots: SCREENSHOTS,
      }
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: `${JSON.stringify(manifest, null, 2)}\n` })
      // Follow the game entry and its chunks, without requiring the lab or companion pages.
      const files = new Set(['./', 'manifest.webmanifest', 'favicon.png', 'fonts/VT323-Regular.ttf', 'fonts/Figtree-VF.subset.woff2'])
      const include = (name: string) => {
        if (files.has(name)) return
        const file = bundle[name]
        if (!file) return
        files.add(name)
        if (file.type === 'chunk') {
          for (const dependency of [...file.imports, ...file.dynamicImports]) include(dependency)
        }
      }
      const entry = Object.values(bundle).find(file => file.type === 'chunk' && file.isEntry && (file.name === 'main' || file.facadeModuleId?.endsWith('/index.html')))
      if (!entry) throw new Error('Missing game entry for offline install')
      include(entry.fileName)
      for (const file of Object.values(bundle)) {
        if (file.type === 'asset' && file.fileName.startsWith('assets/')) include(file.fileName)
      }
      const worker = readFileSync(fileURLToPath(new URL('./src/service-worker.js', import.meta.url)), 'utf8')
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker.replace('__CACHE__', `${prefix}${build}`).replace('__PREFIX__', prefix).replace("'__PRECACHE__'", JSON.stringify([...files].sort())) })
    },
  }
}

// Relative base keeps production output portable: it serves from any subpath.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', ['HOST', 'PORT'])
  const port = Number(env.PORT ?? 3000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT')
  // The short commit, shown on the title screen so a stale tab is easy to spot.
  let build = 'dev', commit = 'dev', dirty = true
  try {
    build = execSync('git rev-parse --short HEAD').toString().trim()
    commit = execSync('git rev-parse HEAD').toString().trim()
    dirty = execSync('git status --porcelain').toString().trim() !== ''
  } catch {}
  return {
    base: './',
    define: { __BUILD__: JSON.stringify(build) },
    plugins: [shellHead(), installable(build), {
      name: 'naqbu-build-provenance',
      generateBundle() { this.emitFile({ type: 'asset', fileName: 'build-provenance.json', source: JSON.stringify({ commit, dirty }) + '\n' }) },
    }],
    server: { host: env.HOST ?? '127.0.0.1', port, strictPort: true },
    build: {
      // The iPhone and iPad app runs from iOS 15.0, whose WebKit cannot parse a class static block
      // (three.js has six); 'safari15' has the build rewrite them. scripts/check-syntax.mjs holds it.
      target: ['es2022', 'safari15'], assetsInlineLimit: 0, chunkSizeWarningLimit: 4600, sourcemap: false,
      // One page: the game.
      rollupOptions: {
        input: { main: 'index.html' },
      },
    },
    test: { name: 'naqbu', environment: 'node', include: ['tests/**/*.test.{ts,mjs}'] },
  }
})
