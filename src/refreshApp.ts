/** Ask the server for fresh HTML before leaving the working game. Saves are never cleared. */
export async function refreshApp(host: {
  save: () => boolean
  notice: (text: string) => void
  navigate: (url: string) => void
  url: string
  fetch: typeof fetch
  /** Asked just before leaving: false stops here (an automatic refresh whose player has moved on). */
  proceed?: () => boolean
  /** A downloaded client reloads the page packaged inside it; a newer version comes from where the app was installed. */
  packaged?: boolean
}): Promise<void> {
  if (!host.save()) { host.notice('Could not save. Export your game before refreshing.'); return }
  host.notice(host.packaged ? 'Reloading...' : 'Checking for the latest app...')
  const url = new URL(host.url)
  url.searchParams.set('_refresh', String(Date.now()))
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await host.fetch(url.href, { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new Error('Unavailable')
    const html = await response.text()
    if (!html.includes('id="game"') || !html.includes('</html>')) throw new Error('Incomplete app')
    // A player may keep playing while the request is in flight. Keep those turns as well.
    if (!host.save()) { host.notice('Could not save. Export your game before refreshing.'); return }
    if (host.proceed && !host.proceed()) { host.notice('A newer version of the game is ready. Refresh App opens it.'); return }
    host.notice(host.packaged ? 'Reloading...' : 'Opening the latest app...')
    host.navigate(url.href)
  } catch {
    host.notice('Could not reach the app. Check your connection and try again.')
  } finally {
    clearTimeout(timer)
  }
}
