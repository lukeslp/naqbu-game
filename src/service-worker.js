/*
 * The game's service worker, built into sw.js with this release's cache name (vite.config.ts).
 * Installed or in a tab, the game keeps working offline after one visit online, and a new release
 * arrives the next time a page loads with a connection. It covers only this game's folder, and
 * nothing on the rest of the site is touched.
 */
const CACHE = '__CACHE__'
const PREFIX = '__PREFIX__'

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})

const scope = new URL(self.registration.scope)
const start = new URL('./', scope).href

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  event.respondWith(req.mode === 'navigate' ? page(req, url) : file(req, url))
})

/** Pages: the network first, so a release shows at once; the last copy when there is none. */
async function page(req, url) {
  const key = url.origin + url.pathname
  const cache = await caches.open(CACHE)
  try {
    const res = await fetch(req)
    if (res.ok) await cache.put(key, res.clone())
    return res
  } catch {
    return (await cache.match(key)) || (await cache.match(start)) || Response.error()
  }
}

/**
 * Files: a built file keeps its contents under its name for this release, so a stored copy is
 * good. Anything asked for with a query (Refresh App's check) goes to the network unstored.
 */
async function file(req, url) {
  if (url.search) return fetch(req)
  const cache = await caches.open(CACHE)
  const hit = await cache.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok && res.type === 'basic') await cache.put(req, res.clone())
  return res
}
