import type { Meta } from '../game/game'

const SLOT = 'umbral'
const META_KEY = `${SLOT}.meta.v1`
const SETTINGS_KEY = 'umbral.settings.v1'

export interface Settings {
  muted: boolean
  calm: boolean
  hints?: boolean
  cleanDisplay?: boolean
  /** Brief high-contrast labels for level-ups, upgrades, low health and the like. */
  cues?: boolean
  // Settings kept by builds that had the online King List may still carry `scores`, `hiddenNames`
  // and `hiddenPlayers`. Nothing reads them: loadSettings drops them, and the next save writes
  // the settings without them.
  /** God mode, for testing: a concealed setting (G on Settings, or five taps on its title). */
  god?: boolean
}

/**
 * Stored text that does not parse reads as nothing kept, and the next save writes over it. Before
 * that, the text is copied beside its slot (`<key>.unreadable`): it may be all that is left of a
 * run or a family, and nothing else would hold it. The game never reads the copy back.
 */
function setAside(key: string, raw: string): void {
  try {
    const aside = `${key}.unreadable`
    if (localStorage.getItem(aside) !== raw) localStorage.setItem(aside, raw)
  } catch {
    // storage is full or denied: there is nowhere to keep it
  }
}

/** The parsed value in a slot, or null when the slot is empty, denied or unreadable. */
function parsed(key: string): unknown {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    if (raw) setAside(key, raw)
    return null
  }
}

function read<T>(key: string, fallback: T): T {
  const kept = parsed(key)
  return kept === null ? fallback : { ...fallback, ...(kept as object) }
}

/** Returns false when storage is unavailable or full (private mode, embedded preview); the game still runs. */
function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export const loadMeta = (): Meta => read<Meta>(META_KEY, { deaths: 0, wins: 0, lastName: '' })
/** Returns false when the family record could not be kept: what a death or a victory leaves must not be assumed saved. */
export const saveMeta = (m: Meta): boolean => write(META_KEY, m)

export function loadSettings(): Settings {
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const s = read<Settings>(SETTINGS_KEY, { muted: false, calm: reduce })
  // Visual cue labels are on unless you have turned them off.
  s.cues ??= true
  // What a build with the online King List kept here is dropped, so the next save leaves it out.
  for (const gone of ['scores', 'hiddenNames', 'hiddenPlayers']) delete (s as unknown as Record<string, unknown>)[gone]
  return s
}
export const saveSettings = (s: Settings): void => void write(SETTINGS_KEY, s)

// Builds that had the online King List kept a random id for the install under `umbral.player.v1`.
// Nothing makes one or reads it now; an old one is left where it is and is never sent anywhere.

// ── Run save (single slot) ──────────────────────────────────────────────────────────
const RUN_KEY = `${SLOT}.run.v1`

export function loadRun(): unknown {
  return parsed(RUN_KEY)
}

/** Returns false when storage is unavailable or full. */
export function saveRun(data: unknown): boolean {
  try {
    localStorage.setItem(RUN_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export function clearRun(): void {
  try {
    localStorage.removeItem(RUN_KEY)
  } catch {
    // ignore
  }
}

/** The exact two stored strings are the revision, including changes within the same run.
 * Keep the values we wrote, never adopt another tab's writes by reading back after a save. */
export function saveSession() {
  const expected = new Map<string, string | null>()
  let conflict = false
  try {
    expected.set(RUN_KEY, localStorage.getItem(RUN_KEY))
    expected.set(META_KEY, localStorage.getItem(META_KEY))
  } catch { /* denied reads leave the session unable to write */ }

  const revision = () => {
    if (conflict) return 'changed'
    if (expected.size !== 2) return 'unavailable'
    try {
      for (const [key, value] of expected) {
        if (localStorage.getItem(key) !== value) return 'changed'
      }
      return 'current'
    } catch { return 'unavailable' }
  }
  const current = () => {
    const state = revision()
    if (state === 'changed') conflict = true
    return state === 'current'
  }
  const put = (key: string, value: string | null) => {
    try {
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
    } catch { return false }
    expected.set(key, value)
    return true
  }
  const save = (key: string, value: unknown) => {
    try {
      const encoded = JSON.stringify(value)
      return current() && put(key, encoded)
    } catch { return false }
  }

  /** Encode both before replacing either. If another tab changes the run, restore
   * only the family record we just wrote before marking this session stale. */
  const replace = (run: unknown | null, meta: Meta): 'saved' | 'failed' | 'rollback-failed' => {
    const previousMeta = expected.get(META_KEY) ?? null
    let nextRun: string | null
    try {
      nextRun = run === null ? null : JSON.stringify(run)
    } catch { return 'failed' }
    if (!save(META_KEY, meta)) return 'failed'
    const state = revision()
    if (state === 'current' && put(RUN_KEY, nextRun)) return 'saved'
    let restored = false
    try {
      if (localStorage.getItem(META_KEY) === expected.get(META_KEY)) restored = put(META_KEY, previousMeta)
      else conflict = true
    } catch { /* cannot verify ownership of the record */ }
    if (state === 'changed' || revision() === 'changed') conflict = true
    return restored ? 'failed' : 'rollback-failed'
  }
  return {
    current, replace,
    changed: () => !current() && conflict,
    get conflict() { return conflict },
    get occupied() { return expected.get(RUN_KEY) != null },
    saveRun: (run: unknown) => save(RUN_KEY, run),
    saveMeta: (meta: Meta) => save(META_KEY, meta),
  }
}

/** Replace an imported run and its family record together, keeping the old record if a write fails. */
export function replaceSaves(run: unknown | null, meta: Meta): 'saved' | 'failed' | 'rollback-failed' {
  return saveSession().replace(run, meta)
}

// ── Save slots: whole exports (core/savefile.ts), kept in this browser ─────────────────
/** How many slots the title's Saves screen offers. */
export const SLOT_COUNT = 5
const slotKey = (i: number) => `${SLOT}.slot${i}.v1`

export function readSlot(i: number): string | null {
  try {
    return localStorage.getItem(slotKey(i))
  } catch {
    return null
  }
}

/** Returns false when storage is unavailable or full. */
export function writeSlot(i: number, text: string): boolean {
  try {
    localStorage.setItem(slotKey(i), text)
    return true
  } catch {
    return false
  }
}

export function deleteSlot(i: number): void {
  try {
    localStorage.removeItem(slotKey(i))
  } catch {
    // ignore
  }
}
