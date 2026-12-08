import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadMeta, loadRun, replaceSaves } from '../src/core/save'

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
