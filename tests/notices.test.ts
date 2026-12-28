import { afterEach, describe, expect, it, vi } from 'vitest'
import { bannerLayout } from '../src/banner'
import { loadSettings, saveSettings } from '../src/core/save'
import { createLiveRegions } from '../src/liveRegions'

afterEach(() => vi.unstubAllGlobals())

describe('a notice is drawn on the rows in view', () => {
  const long = 'The load failed: this browser could not keep the file. Your saved game has not changed.'

  it('sits on the last rows of the whole terminal on a wide screen', () => {
    const one = bannerLayout('game and character loaded', { x0: 0, x1: 80, y0: 0, y1: 30 })
    expect([one.top, one.lines]).toEqual([29, ['game and character loaded']])
    const two = bannerLayout(long, { x0: 0, x1: 80, y0: 0, y1: 30 })
    expect(two.top + two.lines.length).toBe(30)
    expect(two.lines.join(' ')).toBe(long)
  })

  it('sits inside a short window (a phone on its side, or folded): twenty rows in view, never row thirty', () => {
    for (const text of ['game and character loaded', long]) {
      const b = bannerLayout(text, { x0: 19, x1: 61, y0: 0, y1: 20 })
      expect(b.top + b.lines.length, text).toBe(20)
      expect(b.top).toBeGreaterThanOrEqual(0)
      for (const line of b.lines) expect(line.length).toBeLessThanOrEqual(b.x1 - b.x0)
      expect([b.x0, b.x1]).toEqual([19, 61])
    }
  })

  it('follows a view that is part of the terminal, and stays on the terminal when the view runs past it', () => {
    expect(bannerLayout('saved', { x0: 20, x1: 60, y0: 3.4, y1: 24.6 }).top).toBe(23)
    expect(bannerLayout('saved', { x0: 20, x1: 60, y0: -4, y1: 36 }).top).toBe(29)
    // A view too small for the notice starts it at the view's first row.
    expect(bannerLayout(long, { x0: 20, x1: 60, y0: 10, y1: 11 }).top).toBe(10)
  })
})

describe('what a screen reader is told', () => {
  const regions = () => {
    const log = { textContent: '' as string | null }, alert = { textContent: '' as string | null }
    return { log, alert, said: createLiveRegions(log, alert) }
  }

  it('says new messages once, and a notice the terminal shows', () => {
    const { log, said } = regions()
    const msgs = [{ text: 'You hit the rat.' }, { text: 'The rat dies.' }]
    said.messages('run-1', msgs)
    expect(log.textContent).toBe('You hit the rat. The rat dies.')
    log.textContent = ''
    said.messages('run-1', msgs)
    expect(log.textContent).toBe('')
    said.notice('game and character loaded')
    expect(log.textContent).toBe('game and character loaded')
  })

  it('empties both regions when another run takes the screen', () => {
    const { log, alert, said } = regions()
    said.messages('run-1', [{ text: 'You die...' }])
    said.alert('Low health: 2')
    said.messages('run-2', [])
    expect([log.textContent, alert.textContent]).toEqual(['', ''])
  })

  it('empties both regions when the same run is restored, so "You died" is not left for a living hero', () => {
    const { log, alert, said } = regions()
    said.messages('run-1', [{ text: 'You die...' }])
    said.alert('You died')
    // The run that was kept comes back under the same id.
    said.restored('run-1')
    expect([log.textContent, alert.textContent]).toEqual(['', ''])
    const restored = [{ text: 'You are in Eridu.' }]
    said.messages('run-1', restored)
    expect([log.textContent, alert.textContent]).toEqual(['You are in Eridu.', ''])
  })

  it('says every message one action adds, and only the latest twelve of a log it meets for the first time', () => {
    const { log, said } = regions()
    const line = (n: number) => ({ text: `line ${n}.` })
    const history = Array.from({ length: 20 }, (_, i) => line(i))
    said.messages('run-1', history)
    expect(log.textContent).toBe(history.slice(-12).map(m => m.text).join(' '))
    // One spell that ends eight creatures writes more than twelve lines before the next frame.
    const burst = Array.from({ length: 17 }, (_, i) => line(20 + i))
    said.messages('run-1', [...history, ...burst])
    expect(log.textContent).toBe(burst.map(m => m.text).join(' '))
    // The same run restored is a log met for the first time again.
    said.restored('run-1')
    const kept = [...history, ...burst].map(m => ({ ...m }))
    said.messages('run-1', kept)
    expect(log.textContent).toBe(kept.slice(-12).map(m => m.text).join(' '))
    said.messages('run-1', [...kept, line(99)])
    expect(log.textContent).toBe('line 99.')
  })
})

describe('settings kept by a build that had the online King List', () => {
  it('load without error and without its three keys, so the next save leaves them out, and nothing makes an install id', () => {
    const kept: Record<string, string> = {
      'umbral.settings.v1': JSON.stringify({ muted: true, calm: false, cues: false, scores: true, hiddenNames: ['Rude Name'], hiddenPlayers: [{ who: 'abcd', name: 'x' }] }),
      'umbral.player.v1': '11111111-2222-4333-8444-555555555555',
    }
    const writes: string[] = []
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { writes.push(k); kept[k] = v }, removeItem: (k: string) => { writes.push(k) } })
    const settings = loadSettings()
    expect(settings).toEqual({ muted: true, calm: false, cues: false })
    // Reading touches nothing: the old id is neither read, rewritten nor removed.
    expect(writes).toEqual([])
    // The next save of the settings is the one that takes the board's choices out of storage.
    saveSettings(settings)
    expect(writes).toEqual(['umbral.settings.v1'])
    expect(JSON.parse(kept['umbral.settings.v1'])).toEqual({ muted: true, calm: false, cues: false })
    expect(kept['umbral.player.v1']).toBe('11111111-2222-4333-8444-555555555555')
  })
})
