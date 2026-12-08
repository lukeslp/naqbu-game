/**
 * A deep copy of saved data: a run, a town, the family record. The browser's own `structuredClone`
 * where it has one; the iPhone app's web view gained it only in iOS 15.4, and the app runs from
 * 15.0, so without it the copy is made here. Saved data is plain: objects, arrays, numbers, text,
 * and here and there a Map, a Set or a typed array. It never points back at itself.
 */
export function cloneData<T>(value: T): T {
  return typeof structuredClone === 'function' ? structuredClone(value) : copy(value) as T
}

function copy(v: unknown): unknown {
  if (v === null || typeof v !== 'object') return v
  if (Array.isArray(v)) return v.map(copy)
  if (v instanceof Map) return new Map([...v].map(([k, x]) => [copy(k), copy(x)]))
  if (v instanceof Set) return new Set([...v].map(copy))
  if (v instanceof Date) return new Date(v.getTime())
  if (ArrayBuffer.isView(v)) return (v as Uint8Array).slice()
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(v)) out[k] = copy((v as Record<string, unknown>)[k])
  return out
}
