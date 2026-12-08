import { afterEach, describe, expect, it, vi } from 'vitest'
import { watchForUpdates } from '../src/updateCheck'

afterEach(() => vi.useRealTimers())

const live = (commit: string | null, ok = true) => vi.fn(async () => ({ ok, json: async () => ({ commit }) }) as unknown as Response)

describe('noticing a newer release', () => {
  it('reports a newer live build once, and nothing for its own build, a failure or a dev build', async () => {
    vi.useFakeTimers()
    const seen: string[] = []
    const newer = watchForUpdates({ build: 'aab0cf1', fetch: live('e2a5a80bb4e9b73915033b7a3f8551c0c7db94c6'), onNewer: c => seen.push(c) })
    await newer()
    await newer()
    expect(seen).toEqual(['e2a5a80bb4e9b73915033b7a3f8551c0c7db94c6'])
    const same = watchForUpdates({ build: 'e2a5a80', fetch: live('e2a5a80bb4e9b73915033b7a3f8551c0c7db94c6'), onNewer: c => seen.push(c) })
    await same()
    const down = watchForUpdates({ build: 'aab0cf1', fetch: live(null, false), onNewer: c => seen.push(c) })
    await down()
    const offline = watchForUpdates({ build: 'aab0cf1', fetch: vi.fn(async () => { throw new Error('offline') }), onNewer: c => seen.push(c) })
    await offline()
    const dev = watchForUpdates({ build: 'dev', fetch: live('e2a5a80'), onNewer: c => seen.push(c) })
    await dev()
    expect(seen).toHaveLength(1)
  })
})
