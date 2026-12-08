/**
 * An installed app, or a tab left open, keeps the build it opened with until a page loads again;
 * on a phone that can be all day (a victory on a morning build, at two in the afternoon). When the
 * app comes back on screen, a little after it opens, and every half hour while it is up, ask
 * release.json which build is live (a query goes past the offline cache to the network). A newer
 * one is reported once; the game decides what to do with it.
 */
export function watchForUpdates(host: {
  build: string
  fetch: typeof fetch
  onNewer: (commit: string) => void
  every?: number
  firstDelay?: number
}): () => Promise<void> {
  let told = ''
  let busy = false
  const check = async () => {
    if (busy || !host.build || host.build === 'dev') return
    busy = true
    try {
      const res = await host.fetch(`./release.json?check=${Date.now()}`, { cache: 'no-store', credentials: 'same-origin' })
      if (!res.ok) return
      const commit = String((await res.json())?.commit ?? '')
      if (!/^[0-9a-f]{7,40}$/.test(commit) || commit.startsWith(host.build) || commit === told) return
      told = commit
      host.onNewer(commit)
    } catch {
      // Offline, or the server is busy: the next check will do.
    } finally {
      busy = false
    }
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void check() })
  if (typeof window !== 'undefined') {
    window.setTimeout(() => void check(), host.firstDelay ?? 15_000)
    window.setInterval(() => { if (typeof document === 'undefined' || document.visibilityState === 'visible') void check() }, host.every ?? 30 * 60_000)
  }
  return check
}
