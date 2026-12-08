import { describe, expect, it, vi } from 'vitest'
import { refreshApp } from '../src/refreshApp'

function host() {
  return {
    url: 'https://example.test/games/naqbu/?seed=remember#game',
    save: vi.fn(() => true), notice: vi.fn(), navigate: vi.fn(),
    fetch: vi.fn<typeof fetch>(async () => new Response('<html><canvas id="game"></canvas></html>', { headers: { 'content-type': 'text/html' } })),
  }
}

describe('Refresh App', () => {
  it('saves before checking and again before navigating, retaining the game path and seed', async () => {
    const h = host()
    await refreshApp(h)
    const [url, options] = h.fetch.mock.calls[0]
    expect(h.save).toHaveBeenCalledTimes(2)
    expect(h.save.mock.invocationCallOrder[0]).toBeLessThan(h.fetch.mock.invocationCallOrder[0])
    expect(h.save.mock.invocationCallOrder[1]).toBeLessThan(h.navigate.mock.invocationCallOrder[0])
    expect(options).toMatchObject({ cache: 'no-store', credentials: 'same-origin' })
    expect(new URL(String(url)).pathname).toBe('/games/naqbu/')
    expect(new URL(String(url)).searchParams.get('seed')).toBe('remember')
    expect(new URL(String(url)).searchParams.get('_refresh')).toMatch(/^\d+$/)
    expect(h.navigate).toHaveBeenCalledWith(url)
  })
  it('stays in the working game when saving fails, before or after the network check', async () => {
    for (const late of [false, true]) {
      const h = host()
      if (late) h.save.mockReturnValueOnce(true)
      h.save.mockReturnValue(false)
      await refreshApp(h)
      expect(h.navigate).not.toHaveBeenCalled()
      expect(h.fetch).toHaveBeenCalledTimes(late ? 1 : 0)
      expect(h.notice).toHaveBeenLastCalledWith('Could not save. Export your game before refreshing.')
    }
  })
  it('keeps the app open on an offline, rejected or incomplete response', async () => {
    for (const response of [null, new Response('Unavailable', { status: 503 }), new Response('{}', { headers: { 'content-type': 'application/json' } }), new Response('<html>Maintenance</html>', { headers: { 'content-type': 'text/html' } })]) {
      const h = host()
      h.fetch.mockImplementation(async () => { if (!response) throw new TypeError('Offline'); return response })
      await refreshApp(h)
      expect(h.navigate).not.toHaveBeenCalled()
      expect(h.notice).toHaveBeenLastCalledWith('Could not reach the app. Check your connection and try again.')
    }
  })

  it('an automatic refresh stays put when the player has moved on before the new page is ready', async () => {
    const h = { ...host(), proceed: vi.fn(() => false) }
    await refreshApp(h)
    expect(h.proceed).toHaveBeenCalled()
    expect(h.navigate).not.toHaveBeenCalled()
    expect(h.notice).toHaveBeenLastCalledWith('A newer version of the game is ready. Refresh App opens it.')
  })
})
