/**
 * Save files: the game (the saved run, if there is one) and the character (the record this browser
 * keeps across runs: deaths, wins, the last name, the inheritance rules and the estate waiting for
 * the next hero, with the family home), in one JSON file the player can keep or carry to another browser. Settings has
 * Export and Load. Reading a file never trusts it: anything that doesn't check out is refused with
 * a reason, and nothing is written until the whole file has passed.
 */
import { LESSONS, isLesson } from '../game/tutorials'
import type { Estate, House, Inheritance, Meta } from '../game/game'
import { isFallenRun, isSaveData, isSavedFlavors, isSavedTown, type SaveData } from '../game/persist'

export const SAVE_FILE_FORMAT = 'naqbu-save'
export const SAVE_FILE_VERSION = 1
/** Larger than any real save (a run is a few hundred kilobytes at most). */
export const SAVE_FILE_MAX_BYTES = 4_000_000

export interface SaveFile {
  format: typeof SAVE_FILE_FORMAT
  version: number
  exportedAt: string
  /** The saved run, or null when there isn't one (the character alone). */
  run: SaveData | null
  meta: Meta
}

export function makeSaveFile(run: unknown, meta: Meta, now: Date): SaveFile {
  return { format: SAVE_FILE_FORMAT, version: SAVE_FILE_VERSION, exportedAt: now.toISOString(), run: isSaveData(run) ? run : null, meta: { ...meta } }
}

/** The hero, current place and UTC export time distinguish copies made on the same day. */
export function saveFileName(file: SaveFile): string {
  const who = (file.run?.p.name || file.meta.lastName || 'character').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'character'
  const place = file.run ? file.run.lv.depth === 0 ? 'town' : `${file.run.lv.depth * 50}ft` : 'family'
  const when = file.exportedAt.replace(/[:.]/g, '-')
  return `naqbu-${who}-${place}-${when}.json`
}

const count = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e9

function readInherit(v: unknown): Inheritance | undefined | false {
  if (v === undefined) return undefined
  const i = v as Inheritance
  if (!i || typeof i.gold !== 'boolean' || typeof i.share !== 'number' || !(i.share >= 0 && i.share <= 1)) return false
  return { gold: i.gold, share: i.share }
}

function readEstate(v: unknown): Estate | null | undefined | false {
  if (v === undefined || v === null) return v as null | undefined
  const e = v as Estate
  if (!e || typeof e.name !== 'string' || e.name.length > 40 || !count(e.gold) || !count(e.xp) || !count(e.lvl)) return false
  const house = readHouse(e.house)
  if (house === false) return false
  return { name: e.name, gold: e.gold, xp: e.xp, lvl: e.lvl, ...(house && { house }) }
}

/** The family home's shape: the town (layout seed, shops, bank, shelves), the flavors and what is known. */
function readHouse(v: unknown): House | undefined | false {
  if (v === undefined) return undefined
  const h = v as House
  const t = h?.town
  if (!isSavedTown(t) || !isSavedFlavors(h.flavors)) return false
  if (!Array.isArray(h.known) || !h.known.every(k => typeof k === 'string')) return false
  return { town: t, flavors: h.flavors, known: h.known }
}

/** The character record from a file, cleaned to the fields the game keeps; null if it doesn't check out. */
function readMeta(v: unknown): Meta | null {
  const m = v as Meta
  if (!m || typeof m !== 'object' || !count(m.deaths) || !count(m.wins) || typeof m.lastName !== 'string' || m.lastName.length > 40) return null
  const inherit = readInherit(m.inherit)
  const estate = readEstate(m.estate)
  if (inherit === false || estate === false) return null
  if (m.gods !== undefined && typeof m.gods !== 'boolean') return null
  if (m.journal !== undefined && (!Array.isArray(m.journal) || !m.journal.every(line => typeof line === 'string'))) return null
  if (m.lessons !== undefined && (!Array.isArray(m.lessons) || m.lessons.length > Object.keys(LESSONS).length || !m.lessons.every(isLesson))) return null
  const out: Meta = { deaths: m.deaths, wins: m.wins, lastName: m.lastName }
  if (inherit) out.inherit = inherit
  if (estate !== undefined) out.estate = estate
  if (m.gods !== undefined) out.gods = m.gods
  if (m.journal !== undefined) out.journal = [...m.journal]
  if (m.lessons !== undefined) out.lessons = [...new Set(m.lessons)]
  return out
}

export type ReadResult = { ok: true; run: SaveData | null; meta: Meta; summary: string } | { ok: false; why: string }

/** Reads a save file's text; says why when it can't be used. */
export function readSaveFile(text: string): ReadResult {
  if (text.length > SAVE_FILE_MAX_BYTES) return { ok: false, why: 'That file is too large to be a Naqbu save.' }
  let data: SaveFile
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, why: "That file isn't a Naqbu save (it isn't JSON)." }
  }
  if (!data || data.format !== SAVE_FILE_FORMAT) return { ok: false, why: "That file isn't a Naqbu save." }
  if (data.version !== SAVE_FILE_VERSION) return { ok: false, why: 'That save comes from a different version of the game and cannot be loaded.' }
  const meta = readMeta(data.meta)
  if (!meta) return { ok: false, why: "That save's character record is damaged." }
  if (data.run !== null && !isSaveData(data.run)) {
    return { ok: false, why: isFallenRun(data.run) ? "That save's hero is dead, so there is nothing to play. Your saved game has not changed." : "That save's run is damaged, or from an older version of the game." }
  }
  const summary = data.run ? data.run.summary : `${meta.lastName || 'A character'} with no run under way`
  return { ok: true, run: data.run, meta, summary }
}
