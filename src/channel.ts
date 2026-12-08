/**
 * What kind of build this is, set by the package.json script that made it:
 * - SHELL: a downloaded client (`pnpm build:native`), whose page is packaged inside the app.
 * - PLAY: the Google Play build (`pnpm build:play`), a downloaded client that links to no page of
 *   direct downloads.
 * - APP_STORE: the App Store build (`pnpm build:appstore`, shells/ios), the same, for iPhone and iPad.
 * - STORE_BUILD: either store build. A store's app links to no page of direct downloads.
 * - PRIVACY_URL: where the privacy page is published: naqbu.com's, unless a build names another
 *   (VITE_NAQBU_PRIVACY_URL). Every Naqbu build links to it from the title's foot and from Settings.
 * - EMBEDDED: a build that lives inside another site or an app (`pnpm build:itch`, and every
 *   downloaded client): its files do not change under it, so it registers no service worker and
 *   never looks for a newer release.
 * - TEST_HANDLE: a store build made for a headless check keeps the page's handle for scripts
 *   (window.__umbral): `VITE_NAQBU_HANDLE=1 pnpm build:appstore`. Its release.json says
 *   "handle":true and the iOS archive refuses it. A store build made the ordinary way has none.
 *
 * The game is offline: no build sends anything anywhere or asks any server for anything.
 */
export const SHELL = !!import.meta.env.VITE_NAQBU_SHELL
export const PLAY = import.meta.env.VITE_NAQBU_STORE === 'play'
export const APP_STORE = import.meta.env.VITE_NAQBU_STORE === 'appstore'
export const STORE_BUILD = PLAY || APP_STORE
export const EMBEDDED = SHELL || !!import.meta.env.VITE_NAQBU_EMBED
export const TEST_HANDLE = !!import.meta.env.VITE_NAQBU_HANDLE
export const PRIVACY_URL: string = import.meta.env.VITE_NAQBU_PRIVACY_URL || (import.meta.env.VITE_GAME === 'wolf' ? '' : 'https://naqbu.com/privacy.html')
/** Where saves are kept, as the game says it: a downloaded app is not a browser. */
export const SAVED_HERE = SHELL ? 'on this device' : 'in this browser'

/** The foot of the title: every link but Other projects (a page of direct downloads) in a store build. */
export function titleFoot<T>(links: { license: T; projects: T; privacy: T }, store = STORE_BUILD, privacy = PRIVACY_URL): T[] {
  return [links.license, ...(store ? [] : [links.projects]), ...(privacy ? [links.privacy] : [])]
}
