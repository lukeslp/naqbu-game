import type { Meta } from '../game/game'
import { WOLF } from '../game/pack'

/**
 * Each game keeps its own run and record: both are served from one site, so one browser holds both.
 * Naqbu keeps the slot it has always used; Selfawarewolf has its own. Settings are shared.
 */
const SLOT = WOLF ? 'selfawarewolf' : 'umbral'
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

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch {
    return fallback
  }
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
  try {
    const raw = localStorage.getItem(RUN_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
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

/** Replace an imported run and its family record together, keeping the old record if a write fails. */
export function replaceSaves(run: unknown | null, meta: Meta): 'saved' | 'failed' | 'rollback-failed' {
  let previousMeta: string | null
  let wroteMeta = false
  try {
    // Read and encode everything before changing either slot. A denied read must not erase a save.
    previousMeta = localStorage.getItem(META_KEY)
    const nextMeta = JSON.stringify(meta)
    const nextRun = run === null ? null : JSON.stringify(run)
    localStorage.setItem(META_KEY, nextMeta)
    wroteMeta = true
    try {
      if (nextRun === null) localStorage.removeItem(RUN_KEY)
      else localStorage.setItem(RUN_KEY, nextRun)
    } catch {
      // A failed localStorage write leaves the old run intact. Put its family record back too.
      if (previousMeta === null) localStorage.removeItem(META_KEY)
      else localStorage.setItem(META_KEY, previousMeta)
      return 'failed'
    }
    return 'saved'
  } catch {
    return wroteMeta ? 'rollback-failed' : 'failed'
  }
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
