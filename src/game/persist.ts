import { isTutorialRun, type TutorialRun } from './tutorials'
import type { TownState } from './town'
import { isExplainTopic } from './history'
import { ITEM_BY_ID } from './data/items'
import { T, type Item, type Level, type Message, type Monster, type Player } from './types'

/** Version of the save format. Bump when the shape changes incompatibly. */
export const SAVE_VERSION = 3

export interface SavedLevel {
  layout?: Level['layout']
  interactions?: Level['interactions']
  depth: number
  w: number
  h: number
  tiles: string
  seen: string
  lit: string
  room: string
  rooms: Level['rooms']
  items: Level['items']
  monsters: (Omit<Monster, 'def'> & { def: string })[]
  up: Level['up']
  down: Level['down']
  labels?: Level['labels']
  shrines?: Level['shrines']
}

export interface SaveData {
  v: number
  savedAt: number
  /** Short line shown on the title screen, e.g. "Ash · level 4 Warrior · 150 ft". */
  summary: string
  /** The run's text seed (older saves lack it). */
  seed?: string
  rng: number
  p: Player
  lv: SavedLevel
  flavors: { potion: [string, { name: string; color: number }][]; scroll: [string, string][] }
  known: string[]
  msgs: Message[]
  killedUniques: string[]
  visited: number[]
  counters: { regen: number; spRegen?: number; detectUntil: number; paraImmune: number; uid: number; elapsed: number }
  /** Town state (layout seed, stock, bank, home). Older saves lack it and get a fresh town. */
  town?: TownState
  /** Whether this run leaves an estate, and what it inherited (older saves lack both). */
  legacy?: boolean
  inherited?: { gold: number; xp: number } | null
  runId?: string
  seeded?: boolean
  tutorial?: TutorialRun
}

const toB64 = (a: ArrayBufferView): string => {
  const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

const fromB64 = (s: string): Uint8Array => {
  const bin = atob(s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function packLevel(lv: Level): SavedLevel {
  return {
    depth: lv.depth, w: lv.w, h: lv.h, layout: lv.layout, interactions: lv.interactions,
    tiles: toB64(lv.tiles), seen: toB64(lv.seen), lit: toB64(lv.lit), room: toB64(lv.room),
    rooms: lv.rooms, items: lv.items, up: lv.up, down: lv.down, labels: lv.labels, shrines: lv.shrines,
    monsters: lv.monsters.map(m => ({ ...m, def: m.def.id })),
  }
}

export function unpackLevel(s: SavedLevel, defs: Map<string, Monster['def']>): Level {
  const room = fromB64(s.room)
  return {
    depth: s.depth, w: s.w, h: s.h, layout: s.layout, interactions: s.interactions,
    tiles: fromB64(s.tiles), seen: fromB64(s.seen), lit: fromB64(s.lit),
    room: new Int16Array(room.buffer, room.byteOffset, room.byteLength / 2).slice(),
    rooms: s.rooms, items: s.items, up: s.up, down: s.down, labels: s.labels, shrines: s.shrines,
    monsters: s.monsters.flatMap(m => {
      const def = defs.get(m.def)
      return def ? [{ ...m, def }] : []
    }),
  }
}

const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const text = (x: unknown): x is string => typeof x === 'string'
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const integer = (x: unknown, min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER): x is number =>
  typeof x === 'number' && Number.isSafeInteger(x) && x >= min && x <= max
const optional = (x: unknown, check: (x: unknown) => boolean) => x === undefined || check(x)
const bool = (x: unknown): x is boolean => typeof x === 'boolean'
const strings = (x: unknown): x is string[] => Array.isArray(x) && x.every(text)
const count = (x: unknown): x is number => integer(x, 0)
const color = (x: unknown): x is number => integer(x, 0, 0xffffff)

function item(x: unknown): x is Item {
  if (!record(x) || !text(x.id) || !text(x.kind)) return false
  // Gold lies on the ground without an item definition. Everything else is looked up by id.
  if (x.id === 'gold' ? x.kind !== 'gold' : ITEM_BY_ID.get(x.id)?.kind !== x.kind) return false
  return integer(x.qty, 1) && ['hit', 'dmg', 'ac', 'x', 'y'].every(k => integer(x[k])) && count(x.charges)
}

const items = (x: unknown): x is Item[] => Array.isArray(x) && x.every(item)

/** The same home and shop shelves are carried by a run and by its family's estate. */
export function isSavedTown(x: unknown): x is TownState {
  if (!record(x) || !integer(x.seed, 1, 2 ** 30) || !count(x.bank) || !integer(x.bankTier, 0, 3) ||
      !integer(x.homeTier, 0, 3) || !items(x.home) || !record(x.stock) || !record(x.spent)) return false
  if (x.special !== null && x.special !== 'market' && x.special !== 'enchanter' && x.special !== 'sage') return false
  // Shops 1-6, the special building (9), and a dungeon caravan's goods (13).
  const shop = (key: string) => /^(?:[1-6]|9|13)$/.test(key)
  return Object.entries(x.stock).every(([key, value]) => shop(key) && items(value)) &&
    Object.entries(x.spent).every(([key, value]) => shop(key) && count(value)) &&
    optional(x.paidDepth, count) && optional(x.giftDepth, count) &&
    optional(x.packTier, v => integer(v, 0, 3)) && optional(x.obelisk, bool) && optional(x.nanni, bool) && optional(x.deepestBelow, count) && optional(x.deepestBrutal, count) &&
    optional(x.victors, v => Array.isArray(v) && v.length <= 1000 && v.every(w => record(w) && text(w.name) && text(w.cls) && integer(w.lvl, 1, 50) && count(w.turns) && integer(w.telling, 1, 100)))
}

/** A family's appearances may be partial: the new run fills the rest before inheriting them. */
export function isSavedFlavors(x: unknown): x is SaveData['flavors'] {
  if (!record(x) || !Array.isArray(x.potion) || !Array.isArray(x.scroll)) return false
  const pairs = (xs: unknown[], value: (x: unknown) => boolean) => xs.every(p =>
    Array.isArray(p) && p.length === 2 && text(p[0]) && value(p[1]))
  return pairs(x.potion, v => record(v) && text(v.name) && color(v.color)) && pairs(x.scroll, text)
}

function player(x: unknown, lv: SavedLevel): x is Player {
  if (!record(x) || !text(x.name) || !text(x.killedBy) || !integer(x.x, 0, lv.w - 1) || !integer(x.y, 0, lv.h - 1)) return false
  // A saved run is a living hero's: one at no health could be restored but never played (see isFallenRun).
  if (!integer(x.hp, 1) || !integer(x.mhp, 1) || x.hp > x.mhp || !integer(x.lvl, 1) || !integer(x.food) ||
      !['xp', 'gold', 'maxDepth', 'kills', 'turns'].every(k => count(x[k]))) return false
  const equipped = (value: unknown, kinds: Item['kind'][]) => value === null || item(value) && kinds.includes(value.kind)
  if (!equipped(x.weapon, ['weapon']) || !equipped(x.armor, ['armor']) || !equipped(x.light, ['light']) ||
      !optional(x.ranged, v => equipped(v, ['launcher', 'wand'])) || !items(x.inv)) return false
  if (!record(x.fx) || !['hero', 'haste', 'para', 'poison', 'confused', 'bless', 'recall'].every(k => count((x.fx as Record<string, unknown>)[k]))) return false
  if (!optional(x.cls, v => v === 'warrior' || v === 'asipu') ||
      !['sp', 'msp', 'returnDepth', 'lightBonus', 'sarur', 'furyUntil', 'below'].every(k => optional(x[k], count)) ||
      !['godMode', 'metHer', 'ward', 'attuned', 'victor', 'brutal'].every(k => optional(x[k], bool)) || !optional(x.lastSpell, text) ||
      !optional(x.god, text) || !optional(x.prayedAt, integer)) return false
  if (x.mood !== undefined) {
    const m = x.mood
    if (!record(m) || !finite(m.mood) || m.mood < 1 || m.mood > 5 || !finite(m.phase) || !finite(m.drive) || !finite(m.period) || m.period <= 0) return false
  }
  if (!optional(x.baseMhp, v => finite(v) && v > 0)) return false
  if (x.boons !== undefined && (!record(x.boons) ||
      !['damage', 'accuracy', 'armor', 'health', 'light'].every(k => optional((x.boons as Record<string, unknown>)[k], v => finite(v) && v >= 0)))) return false
  const health = record(x.boons) && finite(x.boons.health) ? x.boons.health : 0
  if (health > 0 && x.baseMhp === undefined) return false
  if (finite(x.baseMhp) && x.mhp !== Math.ceil(x.baseMhp * (1 + health) - 1e-9)) return false
  return true
}

/** Decode only the size the map promises; malformed base64 and truncated maps are refused. */
function bytes(x: unknown, length: number): Uint8Array | null {
  if (!text(x) || x.length !== Math.ceil(length / 3) * 4) return null
  try {
    const data = fromB64(x)
    return data.length === length ? data : null
  } catch {
    return null
  }
}

function level(x: unknown): x is SavedLevel {
  if (!record(x) || !integer(x.w, 1) || !integer(x.h, 1) || !count(x.depth) || !integer(x.w * x.h, 1)) return false
  const inside = (a: unknown, b: unknown) => integer(a, 0, (x.w as number) - 1) && integer(b, 0, (x.h as number) - 1)
  const point = (p: unknown) => Array.isArray(p) && p.length === 2 && inside(p[0], p[1])
  if (!(x.up === null || point(x.up)) || !Array.isArray(x.down) || !x.down.every(point)) return false
  if (!Array.isArray(x.rooms) || !x.rooms.every(r => record(r) && inside(r.x1, r.y1) && inside(r.x2, r.y2) &&
      (r.x1 as number) <= (r.x2 as number) && (r.y1 as number) <= (r.y2 as number) && bool(r.lit) && optional(r.secret, bool))) return false
  if (!items(x.items) || !x.items.every(i => inside(i.x, i.y))) return false
  if (!Array.isArray(x.monsters) || !x.monsters.every(m => record(m) && text(m.def) && inside(m.x, m.y) &&
      count(m.uid) && integer(m.hp, 0) && integer(m.mhp, 1) && bool(m.awake) && finite(m.energy) &&
      integer(m.seenAt) && count(m.confused) && optional(m.held, count) && optional(m.shed, bool) && optional(m.talked, count) && optional(m.tamed, bool) && optional(m.served, count) && optional(m.lunge, point) && optional(m.lungeAt, integer))) return false
  if (!optional(x.labels, a => Array.isArray(a) && a.every(l => record(l) && inside(l.x, l.y) && text(l.text))) ||
      !optional(x.shrines, a => Array.isArray(a) && a.every(s => record(s) && inside(s.x, s.y) && text(s.god) && bool(s.used) && optional(s.omen, isOmen)))) return false
  if (!optional(x.layout, text) || !optional(x.interactions, a => Array.isArray(a) && a.every(s => record(s) && inside(s.x, s.y) && text(s.id)))) return false
  const cells = x.w * x.h
  const tiles = bytes(x.tiles, cells), seen = bytes(x.seen, cells), lit = bytes(x.lit, cells), room = bytes(x.room, cells * 2)
  if (!tiles || !seen || !lit || !room) return false
  const roomIds = new Int16Array(room.buffer, room.byteOffset, cells)
  // Building doors 1-9, the obelisk (10), the stele (14) and the Ganzir (15).
  return tiles.every(t => t <= T.SHOP + 15) && seen.every(v => v <= 1) && lit.every(v => v <= 1) &&
    roomIds.every(r => r >= -1 && r < (x.rooms as unknown[]).length)
}

/** Check everything a restored run reads, while accepting optional fields from earlier v3 saves. */
export function isSaveData(x: unknown): x is SaveData {
  if (!record(x) || x.v !== SAVE_VERSION || !integer(x.rng, 0, 0xffffffff) || !finite(x.savedAt) || !text(x.summary) ||
      !level(x.lv) || !player(x.p, x.lv) || !isSavedFlavors(x.flavors)) return false
  // A run saved before a potion or scroll existed lacks its look; Game.restore rolls the missing
  // ones, so adding an item never makes an old save unreadable.
  if (!strings(x.known) || !strings(x.killedUniques) || !Array.isArray(x.visited) || !x.visited.every(count) ||
      !Array.isArray(x.msgs) || !x.msgs.every(m => record(m) && text(m.text) && color(m.color) && count(m.turn) && optional(m.explain, isExplainTopic))) return false
  const c = x.counters
  if (!record(c) || !count(c.regen) || !optional(c.spRegen, count) || !integer(c.detectUntil) || !count(c.paraImmune) || !count(c.uid) || !finite(c.elapsed)) return false
  return optional(x.seed, text) && optional(x.runId, text) && optional(x.seeded, bool) && optional(x.legacy, bool) &&
    optional(x.tutorial, isTutorialRun) && optional(x.town, isSavedTown) && optional(x.inherited, v => v === null || record(v) && count(v.gold) && count(v.xp))
}

/**
 * A run that is sound in every way but one: its hero is dead. The game never saves one (a death
 * ends the run), so it comes only from an edited or damaged file, and a reader can say so plainly.
 */
export function isFallenRun(x: unknown): boolean {
  if (!record(x) || !record(x.p) || !integer(x.p.hp) || x.p.hp > 0 || !integer(x.p.mhp, 1)) return false
  return isSaveData({ ...x, p: { ...x.p, hp: 1 } })
}

/** A shrine's omen (types.ts `Omen`). */
function isOmen(v: unknown): boolean {
  if (!record(v)) return false
  return (v.kind === 'one' || v.kind === 'many') && optional(v.def, text) && count(v.need) && count(v.got)
}
