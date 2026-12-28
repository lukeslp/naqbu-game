import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadMeta, loadRun, loadSettings, replaceSaves, saveSession } from '../src/core/save'

const metaKey = 'umbral.meta.v1'
const runKey = 'umbral.run.v1'
const oldMeta = { deaths: 2, wins: 1, lastName: 'Old' }
const newMeta = { deaths: 7, wins: 3, lastName: 'Imported' }

function storage(fail: (op: string, key: string, value?: string) => boolean = () => false) {
  const data = new Map([[metaKey, JSON.stringify(oldMeta)], [runKey, JSON.stringify({ hero: 'Old' })]])
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => {
      if (fail('read', key)) throw new Error('Storage denied')
      return data.get(key) ?? null
    },
    setItem: (key: string, value: string) => {
      if (fail('write', key, value)) throw new Error('Storage full')
      data.set(key, value)
    },
    removeItem: (key: string) => {
      if (fail('remove', key)) throw new Error('Storage denied')
      data.delete(key)
    },
  })
  return data
}

afterEach(() => vi.unstubAllGlobals())

describe('two tabs sharing an autosave', () => {
  it.each(['death', 'import', 'both slots'])('rolls back only its own family record when another tab changes the run during %s', change => {
    const otherRun = JSON.stringify({ hero: 'Other' })
    const otherMeta = JSON.stringify({ ...oldMeta, deaths: 5 })
    const data = storage((op, key) => {
      if (op === 'read' && key === runKey && data.get(metaKey) === JSON.stringify(newMeta)) {
        data.set(runKey, otherRun)
        if (change === 'both slots') data.set(metaKey, otherMeta)
      }
      return false
    })
    const session = saveSession()
    const result = session.replace(change === 'death' ? null : { hero: 'Imported' }, newMeta)
    expect(result).toBe(change === 'both slots' ? 'rollback-failed' : 'failed')
    expect(data.get(runKey)).toBe(otherRun)
    expect(data.get(metaKey)).toBe(change === 'both slots' ? otherMeta : JSON.stringify(oldMeta))
    expect(session.conflict).toBe(true)
  })

  it.each(['turn', 'family', 'replacement', 'death'])('rejects stale writes after another tab changes the %s', change => {
    const data = storage()
    const a = saveSession(), b = saveSession()
    expect(a.occupied).toBe(true)
    if (change === 'turn') expect(a.saveRun({ hero: 'Old', turns: 5 })).toBe(true)
    if (change === 'family') expect(a.saveMeta(newMeta)).toBe(true)
    if (change === 'replacement') expect(a.replace({ hero: 'Imported' }, newMeta)).toBe('saved')
    if (change === 'death') expect(a.replace(null, newMeta)).toBe('saved')
    const before = [...data]
    expect(b.saveRun({ hero: 'Old' })).toBe(false)
    expect(b.conflict).toBe(true)
    expect(b.saveMeta(oldMeta)).toBe(false)
    expect(b.replace(null, oldMeta)).toBe('failed')
    expect([...data]).toEqual(before)
    expect(a.current()).toBe(true)
  })
})

describe('loading a file into browser storage', () => {
  it('keeps the imported run and family together, including a family with no living run', () => {
    storage()
    expect(replaceSaves({ hero: 'Imported' }, newMeta)).toBe('saved')
    expect(loadRun()).toEqual({ hero: 'Imported' })
    expect(loadMeta()).toEqual(newMeta)
    expect(replaceSaves(null, oldMeta)).toBe('saved')
    expect(loadRun()).toBeNull()
    expect(loadMeta()).toEqual(oldMeta)
  })

  it.each(['read', 'write', 'run', 'remove'])('leaves both old slots intact if %s fails', failure => {
    const data = storage((op, key) => failure === 'run' ? op === 'write' && key === runKey : op === failure)
    const before = [...data]
    expect(replaceSaves(failure === 'remove' ? null : { hero: 'Imported' }, newMeta)).toBe('failed')
    expect([...data]).toEqual(before)
  })

  it('removes a newly introduced family record when the run write fails', () => {
    const data = storage((op, key) => op === 'write' && key === runKey)
    data.delete(metaKey)
    expect(replaceSaves({ hero: 'Imported' }, newMeta)).toBe('failed')
    expect(data.has(metaKey)).toBe(false)
    expect(loadRun()).toEqual({ hero: 'Old' })
  })

  it('reports when storage also refuses to restore the previous record', () => {
    storage((op, key, value) => op === 'write' && (key === runKey || value === JSON.stringify(oldMeta)))
    expect(replaceSaves({ hero: 'Imported' }, newMeta)).toBe('rollback-failed')
    expect(loadRun()).toEqual({ hero: 'Old' })
  })
})

describe('stored text that cannot be read', () => {
  const cutRun = JSON.stringify({ hero: 'Old', gold: 80 }).slice(0, 14)
  const cutMeta = JSON.stringify({ ...oldMeta, estate: { name: 'Old', gold: 500 } }).slice(0, 40)

  it('is copied beside its slot before a later save writes over it', () => {
    const data = storage()
    data.set(runKey, cutRun)
    data.set(metaKey, cutMeta)
    const session = saveSession()
    expect(loadRun()).toBeNull()
    expect(loadMeta()).toEqual({ deaths: 0, wins: 0, lastName: '' })
    expect([data.get(`${runKey}.unreadable`), data.get(`${metaKey}.unreadable`)]).toEqual([cutRun, cutMeta])
    // The copies are not part of what a session watches: the next save still goes through.
    expect(session.replace({ hero: 'New' }, newMeta)).toBe('saved')
    expect([loadRun(), loadMeta()]).toEqual([{ hero: 'New' }, newMeta])
    expect([data.get(`${runKey}.unreadable`), data.get(`${metaKey}.unreadable`)]).toEqual([cutRun, cutMeta])
  })

  it('leaves readable and empty slots alone, and writes the copy once', () => {
    const writes: string[] = []
    const data = storage((op, key) => { if (op === 'write') writes.push(key); return false })
    loadRun(); loadMeta(); loadSettings()
    data.delete(runKey)
    expect(loadRun()).toBeNull()
    expect(writes).toEqual([])
    data.set(runKey, cutRun)
    loadRun(); loadRun()
    expect(writes).toEqual([`${runKey}.unreadable`])
  })

  it('still reads as nothing kept when storage will not take the copy', () => {
    const data = storage((op, key) => op === 'write' && key.endsWith('.unreadable'))
    data.set(runKey, cutRun)
    expect(loadRun()).toBeNull()
    expect(data.has(`${runKey}.unreadable`)).toBe(false)
  })
})
