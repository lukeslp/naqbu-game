import { wolfWords } from './packs/wolf/vocabulary'
import { lookTargets } from './look'
import { encounterDef } from './encounters'
import { wolfNeighborhood, WOLF_HOME, WOLF_ROUTE_ENCOUNTERS } from './packs/wolf/neighborhood'
import { isLesson, lessonPages, newTutorialRun, type Lesson, type GeneralLesson, type TutorialRun } from './tutorials'
import { noticeSecrets } from './secrets'
import { HISTORY_PAGE_ROWS, historyPage, isExplainTopic, type ExplainTopic } from './history'
import { Rng, avgDice, randomSeedLabel, seedFromString } from '../core/rng'
import { cloneData } from '../core/clone'
import { MSG_ROWS } from '../core/term'
import { EPITHETS, ITEMS, ITEM_BY_ID, epithetOf, gearTitle, rollFlavors, type Flavors, type ItemDef } from './data/items'
import { MAX_DEPTH, depthLabel, themeFor } from './data/levels'
/** Top row of the incantations overlay (matches drawSpells in view.ts). */
const SPELLS_TOP = 4
import { CLASSES, SPELLS, type ClassId, type SpellDef } from './data/classes'
import { OMEN_PROMISE, PERSONAL_GODS, PRAYER_COOLDOWN, SAMAS_LIGHT_RADIUS, SAMAS_LIGHT_TURNS, SAMAS_MAP_RADIUS, SHRINE_GODS, shrineCost, type ShrineGod } from './data/gods'
import { MONSTERS, MONSTER_BY_ID, type MonsterDef, type Spell } from './data/monsters'
import { boltPath, lineOfSight, lineTo } from './fov'
import { MAP_H, MAP_W, MAP_X, MAP_Y, distanceMap, generateDungeon, generateTown, idx, inBounds, isPassable, randomFloorInRoom, tileAt } from './mapgen'
import { SAVE_VERSION, packLevel, unpackLevel, type SaveData } from './persist'
import { HOME, HOME_UPGRADE, OBELISK_COST, PACK_UPGRADE, MAX_INV, MENU_BOX, MENU_LINES_TOP, MENU_TABS_ROW, OBELISK, PACK_SLOTS, SPECIALS, STELE, GANZIR, BELOW, BRUTAL, belowPlace, kigalFeet, TELLING, TELLINGS_MAX, buildingAt, buildingKey, buildingMenu, newTown, payInterest, restock, rollSpecial, tabletName, townBuildings, type TownState } from './town'
import { T, type GameEvent, type Item, type Level, type Message, type Monster, type Omen, type Player, type SoundId } from './types'
import { WOLF } from './pack'
import { BACKFIRE, NANNI_CHANCE, NANNI_LINES, VISITOR_CHANCE, VISITOR_WEIGHTS, openVisitor, placeVisitor } from './visitors'
import { GUIDE_TABS, GUIDE_TABS_ROW, guideTabSpans } from './itemGuide'
import { moodNow, moodSource, moodText } from './moodtext'
import { BAND, PUSH, band, dose, moodLevel, moodTurn, newMood, push } from './mood'
import { BLOW_VERBS, MEDS_TEXT, MOOD_SHIFT, WOLF_LINES } from './packs/wolf/rules'
import { WOLF_TEXT, WOLF_TOWN } from './packs/wolf/world'
import { PRIVACY_URL, SAVED_HERE, SHELL, STORE_BUILD } from '../channel'

export type Mode = 'title' | 'saves' | 'name' | 'intro' | 'play' | 'inv' | 'info' | 'store' | 'spells' | 'help' | 'dir' | 'dead' | 'won' | 'history' | 'stairs' | 'settings' | 'journal' | 'guide' | 'lesson' | 'look' | 'lookinfo' | 'encounter' | 'more' | 'note'
export type InvPurpose = 'view' | 'quaff' | 'read' | 'wield' | 'ready' | 'eat' | 'aim' | 'drop' | 'use' | 'fire'
export type InvTab = 'consumables' | 'gear' | 'junk'
export type PackVerb = 'use' | 'ready' | 'aim' | 'drop'
/** The same item choices on a phone and in the keyboard's About box. */
export function packVerbs(it: Item): { verb: PackVerb; label: string; key: string }[] {
  const out: { verb: PackVerb; label: string; key: string }[] = []
  if (it.kind === 'wand' || it.kind === 'launcher') {
    out.push({ verb: 'ready', label: 'Equip', key: 'e' }, { verb: 'aim', label: 'Aim once', key: 'a' })
  } else {
    const use: Record<string, string> = { potion: WOLF ? 'Take' : 'Quaff', scroll: 'Read', food: WOLF ? 'Take' : 'Eat', weapon: 'Wield', armor: 'Wear', light: 'Use as light' }
    if (use[it.kind]) out.push({ verb: 'use', label: use[it.kind], key: 'u' })
  }
  out.push({ verb: 'drop', label: it.qty > 1 ? 'Drop one' : 'Drop', key: 'd' })
  return out
}
export const INV_TABS: InvTab[] = ['consumables', 'gear', 'junk']
export const INV_TAB_LABEL: Record<InvTab, string> = { consumables: 'Consumables', gear: 'Gear', junk: 'Junk' }
/** Power tiers, as loot games color them: common, fine, rare, epic, legendary. */
export const RARITY_COLOR = [0, 0x6ee07a, 0x5aa8ff, 0xc678ff, 0xffa63a]
/** Screen layout of the inventory overlay, shared by the renderer and touch input. */
export const INV_X = 26
export const INV_TOP = 3
const KNOWN_JUNK = new Set(['ppoison', 'psleep', 'psalt', 'aggravate'])
export type Slot = 'weapon' | 'armor' | 'light' | 'ranged'
/** Which equipment slot an item goes in, if any. Wands share the ranged slot with launchers. */
export function slotOf(it: Item): Slot | null {
  if (it.kind === 'weapon' || it.kind === 'armor' || it.kind === 'light') return it.kind
  return it.kind === 'launcher' || it.kind === 'wand' ? 'ranged' : null
}
const WAND_AVG: Record<string, number> = { missile: 7.5, stink: 12, lightning: 18, frost: 27 }
/**
 * Demons and the dead, struck twice by Udug-ḫul. Named by who they are, not by letter, so another
 * telling can redraw them and they are still struck twice: the utukku, Lamaštu, Pazuzu, Nergal and
 * the lilû, the dream-spirit and the ghosts, and since 2026-10-06 the asakku (the Asag of the
 * myths, the demon of stone), the gallû of the underworld and the walking dead.
 */
export const DEMON_OR_DEAD = new Set(['utukku', 'utukku2', 'lamashtu', 'pazuzu', 'nergal', 'lilu', 'zaqiqu', 'gidim', 'etemmu', 'edimmu', 'asakku', 'gallu1', 'gallu2', 'gallu3', 'gallu4', 'zombie'])

export const C = {
  text: 0xd8e6d4,
  dim: 0x5f7a66,
  ui: 0x9fe8b0,
  sys: 0x7fd4ff,
  eldritch: 0xd070ff,
  warn: 0xffb347,
  bad: 0xff5a5a,
  good: 0x9dff8a,
  gold: 0xffd75a,
}

/** Experience to reach each level. From 15 the climb doubles, so the deep floors are met short of the cap. */
export const XP_TABLE = [0, 0, 10, 25, 45, 70, 100, 140, 200, 280, 380, 500, 650, 850, 1100, 1700, 2500, 3500, 4700, 6100, 7700, 9700, 12500, 15700, 18900, 23900]
export { MAX_INV }

/** Advanced character choices that can also be changed with keyboard shortcuts. */
/** The steps of making a character, one page each (Selfawarewolf asks only the name). */
export type NameStep = 'class' | 'kit' | 'god' | 'name'

/**
 * Names the dice roll on the name page: people attested in Old Babylonian and Sumerian records,
 * in plain letters (the name field takes letters, spaces, hyphens and apostrophes) and at most 12.
 */
export const HERO_NAMES = [
  'Ea-bani', 'Puzur-Ea', 'Ili-iddinam', 'Nur-Adad', 'Ibni-Marduk', 'Iddin-Sin', 'Apil-Sin', 'Gimil-Sin',
  'Sin-iddinam', 'Enlil-bani', 'Lu-Nanna', 'Abum-ilum', 'Awil-Ninurta', 'Belshunu', 'Iddin-Ea', 'Warad-Sin',
  'Shamash-ili', 'Nabu-ahhe', 'Enheduanna', 'Ku-Baba', 'Shibtu', 'Iltani', 'Amat-Mamu', 'Beltani',
  'Erishti-Aya', 'Ninshatapada', 'Geme-Ninlil', 'Abi-simti', 'Kubatum', 'Taram-Uram', 'Humusi', 'Lamassi',
]
/**
 * Pack letters: a-z, then the capitals no pack screen uses as a command (D drops junk, I shows
 * the pack in a shop, J sells junk, O, P and U buy at home), as NetHack runs on past z.
 */
export const PACK_LETTERS = 'abcdefghijklmnopqrstuvwxyzABCEFGHKLMNQRSTVWXYZ'
/**
 * Hunger is counted in meals: a meal is a ration, and you hold at most three. Time eats one point
 * of food a turn (two while hasted), and healing eats more (see REGEN_MEALS).
 */
export const MEAL = 2500
export const FOOD_MAX = 3 * MEAL
/** What healing costs: your whole health back is half a meal, all your spell points a quarter. */
export const REGEN_MEALS = { hp: 0.5, sp: 0.25 } as const

/** An amount of food in words, to the nearest quarter of a meal: "half a meal", "two meals". */
export function mealWords(food: number): string {
  const q = Math.round((food / MEAL) * 4) / 4
  if (q <= 0) return 'hardly a bite'
  if (q < 1) return { 0.25: 'a quarter of a meal', 0.5: 'half a meal', 0.75: 'most of a meal' }[q as 0.25 | 0.5 | 0.75]
  const whole = Math.floor(q)
  const part = q - whole
  const n = ['', 'a', 'two', 'three', 'four'][whole] ?? String(whole)
  const rest = part >= 0.75 ? ' and three quarters' : part >= 0.5 ? ' and a half' : part >= 0.25 ? ' and a quarter' : ''
  return whole === 1 ? `a meal${rest}` : `${n}${rest} meals`
}
/**
 * The dungeon's loot curve: how much more often gear turns up than its frequency says (`gear`), how
 * fast a piece from shallower down fades with each level below its own (`lag`), the chance it is
 * enchanted (`enchant`), how its bonuses climb with depth at the top (`climb`) and the bottom
 * (`floor`), the chance of a great one, and the bar a piece clears to be legendary (named): `named`
 * plus `namedSlope` for each level of the piece's own depth, never under `namedMin`. Tuned with a
 * simulated descent (2026-10-04): weapon or armor upgrades from dungeon finds went from 0.59 to
 * about 1.03 a level (1.9 to 2.7 times as often from 300 ft down), named finds from 0.16 to about
 * 0.34 a level, spread from 150 ft down.
 */
export const LOOT = { gear: 1.2, lag: 0.6, enchant: 0.85, climb: 0.8, floor: 0.6, great: 0.12, named: 4, namedSlope: 1.6, namedMin: 8 }

const isGearDef = (d: ItemDef) => d.kind === 'weapon' || d.kind === 'armor' || d.kind === 'launcher' || d.kind === 'light'

/** At or below this much food you are Hungry (the side panel says so, and 5 eats). */
export const HUNGRY = 1000
/**
 * How far along the passages an awake monster hears you. Moria's monsters act only within their
 * area of effect (twenty squares at most) or in your sight; Angband's hear you along the dungeon's
 * paths. Beyond it, and out of sight, an unhurt monster waits where it is.
 */
export const HEARING = 20
/** Wandering monsters: from this depth, one chance in `every` a turn, `near`-`far` path steps away, up to `cap` x the level's first count. */
export const WANDER = { from: 3, every: 250, near: 12, far: 20, cap: 1.5 }
/** Fighting wakes the neighbours: each sleeper within `radius` wakes on a hit with chance base + perDepth x depth, at most max. */
export const NOISE = { radius: 3, base: 0.05, perDepth: 0.03, max: 0.4 }

/** The player's real environment. Values are read locally and only ever shown in-game. */
export const DIRS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  h: [-1, 0], l: [1, 0], k: [0, -1], j: [0, 1], y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
  '4': [-1, 0], '6': [1, 0], '8': [0, -1], '2': [0, 1], '7': [-1, -1], '9': [1, -1], '1': [-1, 1], '3': [1, 1],
  Home: [-1, -1], PageUp: [1, -1], End: [-1, 1], PageDown: [1, 1],
}

interface Auto {
  kind: 'run' | 'travel' | 'rest'
  dx: number
  dy: number
  tx: number
  ty: number
  steps: number
  /** Rest: the turn and the food it began with, to say what it cost. */
  turns0?: number
  food0?: number
  /** Travel: where the current straight leg started, so steps follow a line, not an L. */
  ox?: number
  oy?: number
}

export interface Presentation {
  depth: number
  chaos: number
  player: [number, number]
  attractors: { x: number; y: number; s: number }[]
  embers: { x: number; y: number; color: number }[]
  /** Glyphs that move (player id 0, monsters by uid), so the renderer can leave afterimages. */
  movers: { id: number; x: number; y: number; glyph: string; color: number }[]
  /** Visible epic/legendary floor items, which sparkle. */
  /** Items in view worth marking: rare or better (tier 3+), or an upgrade for you at any tier. */
  loot: { x: number; y: number; color: number; tier: number; upgrade: boolean }[]
  eyes: { x: number; y: number }[]
  boss: { x: number; y: number } | null
}

/** Inheritance (zittu): what a finished run passes to the next character in this browser. */
export interface Inheritance {
  /** The bank balance carries over. */
  gold: boolean
  /** This share of the last character's experience points carries over. */
  share: number
}
export const INHERIT_DEFAULT: Inheritance = { gold: true, share: 0.1 }

/**
 * The experience an heir's share is taken from. Levels past 15 cost twice what they did before
 * October 2026 (XP_TABLE), so experience earned there counts half: heirs start where they used to.
 */
export function heirExperience(xp: number): number {
  const flat = XP_TABLE[14]
  return xp <= flat ? xp : flat + (xp - flat) / 2
}
export const INHERIT_SHARES = [0, 0.05, 0.1]

/** Left by the last run for the next new character. */
export interface Estate {
  name: string
  gold: number
  xp: number
  lvl: number
  /** The family home in Eridu, which the next character takes up (Naqbu; older records lack it). */
  house?: House
}

/** What a house keeps from one generation to the next: Eridu as it stands, and what the family has learned. */
export interface House {
  town: TownState
  flavors: SaveData['flavors']
  known: string[]
}

const ROMAN: [number, string][] = [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
function roman(n: number): string {
  let s = ''
  for (const [v, r] of ROMAN) for (; n >= v; n -= v) s += r
  return s
}

/** The next of a line: Ea, then Ea II, Ea III... within the name screen's twelve characters. */
export function heirName(name: string): string {
  const m = name.match(/^(.*\S) ([IVXLC]+)$/)
  let n = 0
  if (m) for (let i = 1; i < 400 && !n; i++) if (roman(i) === m[2]) n = i
  const base = n ? m![1] : name
  const tag = ` ${roman((n || 1) + 1)}`
  return base.slice(0, 12 - tag.length).trimEnd() + tag
}

export interface Meta {
  deaths: number
  wins: number
  lastName: string
  /** Missing means INHERIT_DEFAULT. */
  inherit?: Inheritance
  estate?: Estate | null
  /** The Gods and shrines variant (off unless you say yes on the name screen, or in Settings). */
  gods?: boolean
  /** Selfawarewolf: what you saw clearly, kept across deaths. */
  journal?: string[]
  /** Topics read or skipped by this family, including its heirs. */
  lessons?: Lesson[]
}

/** Display settings the host owns; the settings screen changes them and emits 'prefs'. */
export interface Prefs {
  calm: boolean
  hints?: boolean
  cleanDisplay?: boolean
  cues?: boolean
  /** God mode, for testing: never listed. G on Settings, or five quick taps on its title, flips it (never in a store build). */
  god?: boolean
}

/** Effects worth a second look before a one-tap use: they hurt, or they change where you are going. */
/** Straight or diagonal from the hero: the only lines a launcher shoots along. */
export const onEightLines = (dx: number, dy: number) => dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)

const SECOND_LOOK = new Set(['recall', 'aggravate', 'poison', 'sleep', 'salt'])

/** The title's Continue / New game line, shared with the view so a click can tell the two apart. */
export const TITLE_CHOICE = { row: 17, text: '[ C ] continue        [ N ] new game' }

/**
 * The title's key line: Settings, the item guide, the ambient display and the save slots (and, in Selfawarewolf, the journal).
 * Each word is also a link to click or tap.
 */
export const TITLE_KEYS_ROW = 21
export function titleKeys(): { text: string; spans: { key: string; x0: number; x1: number }[] } {
  const items = [
    { key: 'S', label: 'S settings' },
    ...(WOLF ? [{ key: 'L', label: 'L the journal' }] : [{ key: 'G', label: 'G item guide' }]),
    { key: 'A', label: 'A ambient' },
    { key: 'V', label: 'V saves' },
  ]
  const sep = '  ·  '
  const text = items.map(i => i.label).join(sep)
  let x = Math.floor((80 - [...text].length) / 2)
  const spans = items.map(i => {
    const span = { key: i.key, x0: x, x1: x + [...i.label].length }
    x = span.x1 + sep.length
    return span
  })
  return { text, spans }
}

/** Rows of the settings screen, shared by the renderer and taps. */
/** The settings screen's lines, top to bottom; the last two (the save file actions) are one row each. */
export const SETTINGS_ROWS = [5, 7, 11, 13, 17, 21, 25, 26]
/** A settings page leaves room for broad tap targets and a status message below. */
export const SETTINGS_PAGE_SIZE = 6

export class Game {
  rng = new Rng()
  mode: Mode = 'title'
  p!: Player
  lv!: Level
  flavors!: Flavors
  known = new Set<string>()
  msgs: Message[] = []
  events: GameEvent[] = []
  visible = new Uint8Array(MAP_W * MAP_H)
  seenTypes = new Set<string>()
  visibleMons = new Set<number>()
  killedUniques = new Set<string>()
  invPurpose: InvPurpose = 'view'
  invTab: InvTab = 'gear'
  storeN = 0
  /** The visitor whose trade is open (visitors.ts); not saved, a load returns to play. */
  visitor: Monster | null = null
  /** A visitor screen's choice in progress: wands to bind, or the slot the smith will forge. */
  visitorPick: 'fuse' | 'weapon' | 'armor' | Item | null = null
  town!: TownState
  /** Inventory: the next letter inspects instead of using. */
  invInspect = false
  infoItem: Item | null = null
  /** About returns to the same pack page, even after its own text has scrolled. */
  private infoBack: { scroll: number; title: string; tab: number } | null = null
  infoTaps: { row: number; key: string; x0: number; x1: number }[] = []
  prefs: Prefs = { calm: false, cues: false }
  /** The device or ambient host can ask for stillness without changing the saved preference. */
  reducedMotion = false
  get calm(): boolean { return this.prefs.calm || this.reducedMotion || this.prefs.cleanDisplay === true }
  /** Which way the stairs prompt goes. */
  stairsDir: 'down' | 'up' = 'down'
  /** This run leaves an estate when it ends (Watch-mode runs and the lab do not). */
  legacyRun = false
  /** What this run started with from an estate, if anything. */
  inherited: { gold: number; xp: number } | null = null
  /** Gods and shrines variant: the personal god picked on the name screen. */
  godChoice = PERSONAL_GODS[0].id
  /** One id per run: the page that owns the run keeps its save by it. */
  runId = ''
  /** The run came from a ?seed= link rather than a fresh random seed. */
  seeded = false
  /**
   * Where a narrow (phone) menu drew each line that a tap acts on, and the key the tap sends; null
   * while the wide screen draws the menus. 'Tab' rows switch tabs; '#x' rows choose pack item x.
   */
  menuRows = 30
  menuFocus: string | null = null
  settingsBack: Mode = 'title'
  /** Three full targets fit above the short page's footer; the fourth would cross its first row. */
  get settingsPageSize(): number { return this.touchHints && this.menuRows < 30 ? 3 : SETTINGS_PAGE_SIZE }
  menuTaps: { row: number; key: string; label: string; x0?: number; x1?: number }[] | null = null
  /** The narrow menu's title (for screen readers), and how far its list is scrolled. */
  menuTitle = ''
  /** The narrow menu's lines for screen readers, with the row a tap would hit on those that act. */
  menuSay: { text: string; row?: number }[] = []
  menuScroll = 0
  menuTab = -1
  /** Whole item pages on a phone; each target has room for a thumb. */
  menuTargetRows = 3
  menuPages: { previous: number | null; next: number | null; page: number; total: number } | null = null
  /**
   * The box the last drawn screen put up, x1 and y1 exclusive (null with none), and whether it
   * stands over the live map (the pack or a shop on a wide screen) rather than a screen of its own.
   * Written by the view; transitions morph inside an over-the-map box only.
   */
  menuBox: { x0: number; y0: number; x1: number; y1: number } | null = null
  menuOverMap = false
  /** An over-the-map menu's own boxes: its box and its buttons, the only cells its morph changes. */
  menuParts: { x0: number; y0: number; x1: number; y1: number }[] = []
  /** The log keeps its place while an explanation is open. */
  historyScroll = Number.MAX_SAFE_INTEGER
  historyTopic: ExplainTopic | null = null
  historyBackKey: string | null = null
  historyCompact = false
  get historyRows(): number { return this.historyCompact ? this.menuRows - 10 : HISTORY_PAGE_ROWS }
  /** Only the host that owns the living run may offer automatic advice. */
  tutorialOwner = false
  tutorial: TutorialRun = newTutorialRun()
  lessonTopic: Lesson | null = null
  lessonStep = 0
  lessonNotice = ''
  tutorialVisible = false
  lessonManual = false
  lessonBack: Mode = 'play'
  settingsPage = 0
  /** Refresh progress or failure stays available when Settings is reopened. */
  refreshNotice = ''
  lookX = 0
  lookY = 0
  private lookView = { x: 0, y: 0 }

  openLook(): void {
    if (this.mode !== 'play' || !this.lv) return
    this.auto = null
    this.lookView = { x: this.viewX, y: this.viewY }
    this.mode = 'look'
    this.lookAt(this.p.x, this.p.y)
  }

  lookAt(x: number, y: number): void {
    this.lookX = Math.max(0, Math.min(this.lv.w - 1, x))
    this.lookY = Math.max(0, Math.min(this.lv.h - 1, y))
    this.viewX = Math.max(0, Math.min(this.lv.w - MAP_W, this.lookX - Math.floor(MAP_W / 2)))
    this.viewY = Math.max(0, Math.min(this.lv.h - MAP_H, this.lookY - Math.floor(MAP_H / 2)))
  }

  closeLook(): void {
    this.mode = 'play'
    this.viewX = this.lookView.x
    this.viewY = this.lookView.y
  }

  private keyLook(k: string): void {
    if (k === 'Escape' || k === ';' || k === 'Backspace') return this.closeLook()
    if (k === 'Enter' || k === '5' || k === 'look:details') { this.menuScroll = 0; this.mode = 'lookinfo'; return }
    if (k === 'Tab' || k === 'look:next' || k === 'look:previous') {
      const targets = lookTargets(this)
      if (!targets.length) return
      const current = targets.findIndex(p => p.x === this.lookX && p.y === this.lookY)
      const nextIndex = current < 0 ? (k === 'look:previous' ? targets.length - 1 : 0) : (current + (k === 'look:previous' ? -1 : 1) + targets.length) % targets.length
      const next = targets[nextIndex]
      this.lookAt(next.x, next.y)
      return
    }
    const dir = DIRS[k] ?? DIRS[k.toLowerCase()]
    if (dir) this.lookAt(this.lookX + dir[0], this.lookY + dir[1])
  }

  get canTeach(): boolean { return !WOLF && this.tutorialOwner && this.legacyRun && this.prefs.hints !== false }
  get pendingTip(): GeneralLesson | null { return this.canTeach && this.tutorial.pending && !this.meta.lessons?.includes(this.tutorial.pending) ? this.tutorial.pending : null }

  setHints(on: boolean): void {
    this.prefs.hints = on
    this.tutorial.pending = null
    this.tutorial.homeNeed = null
    this.tutorial.returned = false
    this.tutorial.newSpells = []
    this.emit({ t: 'prefs' })
    if (this.tutorialOwner && this.p && this.lv) this.emit({ t: 'save', quiet: true })
  }

  private clearStaleTip(): void {
    const topic = this.tutorial.pending
    if (!topic) return
    const expanded = this.tutorial.homeNeed === 'pack' ? (this.town.packTier ?? 0) >= PACK_UPGRADE.length : this.tutorial.homeNeed === 'shelves' && this.town.homeTier >= HOME_UPGRADE.length
    if (this.meta.lessons?.includes(topic) || topic === 'obelisk' && this.town.obelisk || topic === 'home' && expanded || topic === 'ganzir' && (this.town.deepestBelow ?? 0) > 0) {
      this.tutorial.pending = null
      if (topic === 'home') this.tutorial.homeNeed = null
    }
  }

  private offerLesson(topic: GeneralLesson): void {
    this.clearStaleTip()
    if (!this.canTeach || this.meta.lessons?.includes(topic) || this.tutorial.pending || this.tutorial.offered) return
    this.tutorial.pending = topic
    this.tutorial.offered = true
  }

  noteHomeNeed(kind: 'pack' | 'shelves'): void {
    if (!this.canTeach || this.meta.lessons?.includes('home') || (kind === 'pack' ? (this.town.packTier ?? 0) : this.town.homeTier) >= 3) return
    this.tutorial.homeNeed = kind
    if (this.depth === 0) this.refreshHomeTip()
  }

  refreshHomeTip(inHome = false): void {
    if (!this.canTeach || this.depth !== 0) return
    if (inHome && !this.tutorial.homeNeed && !this.meta.lessons?.includes('home')) {
      const packCost = PACK_UPGRADE[this.town.packTier ?? 0]
      const shelfCost = HOME_UPGRADE[this.town.homeTier]
      if (packCost !== undefined && this.p.gold + this.town.bank >= packCost) this.tutorial.homeNeed = 'pack'
      else if (shelfCost !== undefined && this.p.gold + this.town.bank >= shelfCost) this.tutorial.homeNeed = 'shelves'
    }
    if (this.tutorial.homeNeed && (this.tutorial.homeNeed === 'pack' ? (this.town.packTier ?? 0) : this.town.homeTier) < 3) this.offerLesson('home')
    if (this.tutorial.returned && this.meta.lessons?.includes('home') && !this.town.obelisk && this.p.gold + this.town.bank >= OBELISK_COST) this.offerLesson('obelisk')
  }

  private tutorialArrival(from: number, via: string): void {
    if (via === 'start') return
    if (from === 0 && this.depth > 0) this.tutorial.offered = false
    if (!this.canTeach) return
    if (from > 0 && this.depth === 0) this.tutorial.returned = true
    // Back in a town with the Ganzir that no one of the house has gone through yet: point it out first.
    if (this.depth === 0 && this.town.victors?.length && !this.town.deepestBelow) this.offerLesson('ganzir')
    if (this.depth >= 4 || from > 0 && this.depth === 0 && this.p.gold >= 500) this.offerLesson('backup')
    if (from > 0 && this.depth === 0) this.refreshHomeTip()
  }

  openLesson(topic: Lesson | null, manual = false): void {
    if (WOLF || !this.lv || !this.p || !['play', 'help', 'history', 'info', 'spells', 'store', 'lesson', 'more'].includes(this.mode)) return
    if (this.mode !== 'lesson') this.lessonBack = this.mode
    this.auto = null
    this.lessonTopic = topic
    this.lessonStep = 0
    this.lessonNotice = ''
    this.lessonManual = manual || topic === null
    this.mode = 'lesson'
  }

  private finishLesson(): void {
    if (this.lessonTopic && this.lessonTopic !== 'god' && this.tutorialOwner && this.legacyRun && !WOLF) {
      this.meta.lessons = [...new Set([...(this.meta.lessons ?? []), this.lessonTopic])]
      if (this.tutorial.pending === this.lessonTopic) this.tutorial.pending = null
      if (this.lessonTopic === 'spells') this.tutorial.newSpells = []
      this.emit({ t: 'prefs' })
      this.emit({ t: 'save', quiet: true })
    }
  }

  private keyLesson(k: string): void {
    if (!this.lessonTopic) {
      const topic = /^[1-7]$/.test(k) ? (['backup', 'home', 'obelisk', 'recall', 'spells', 'god', 'ganzir'] as const)[Number(k) - 1] : k.slice(7)
      if ((k.startsWith('lesson:') || /^[1-7]$/.test(k)) && isLesson(topic)) { this.lessonTopic = topic; this.lessonStep = 0 }
      else if (k === 'Escape' || k === 'Backspace') this.mode = this.lessonBack
      return
    }
    if (this.lessonTopic === 'god') {
      if (k === 'Escape' || k === 'Backspace' || k === 'Enter') {
        if (this.lessonManual) { this.lessonTopic = null; this.lessonStep = 0 }
        else this.mode = this.lessonBack
      }
      return
    }
    if (k === 'export' && this.lessonTopic === 'backup') { this.emit({ t: 'saves', op: 'export-live' }); return }
    if (k === 'hints:off') { this.setHints(false); this.finishLesson(); this.mode = this.lessonBack; return }
    if (k === 'ArrowLeft' && this.lessonStep > 0) { this.lessonStep--; return }
    if (k === 'Enter' || k === 'ArrowRight') {
      if (this.lessonStep + 1 < lessonPages(this, this.lessonTopic).length) this.lessonStep++
      else { this.finishLesson(); this.mode = this.lessonBack }
      return
    }
    if (k === 'Escape' || k === 'Backspace') {
      this.finishLesson()
      if (this.lessonManual) { this.lessonTopic = null; this.lessonStep = 0 }
      else this.mode = this.lessonBack
    }
  }

  openHistory(): void {
    this.auto = null
    this.menuPages = null
    this.historyScroll = Number.MAX_SAFE_INTEGER
    this.historyTopic = null
    this.historyBackKey = null
    this.mode = 'history'
  }

  private keyHistory(k: string): void {
    if (['Escape', 'Backspace', 'Enter', 'M'].includes(k)) {
      if (this.historyTopic) this.historyTopic = null
      else this.mode = 'play'
      return
    }
    if (this.historyTopic) return
    const page = historyPage(this.msgs, null, this.historyScroll, this.historyCompact, this.historyRows)
    if (/^[1-9]$/.test(k)) k = page.choices[Number(k) - 1]?.key ?? ''
    if (k.startsWith('explain:')) {
      const id = Number(k.slice(8))
      const topic = Number.isInteger(id) ? this.msgs[id]?.explain : undefined
      if (!WOLF && isExplainTopic(topic)) {
        this.historyScroll = page.offset
        this.historyBackKey = k
        this.historyTopic = topic
      }
      return
    }
    const step = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : k === 'PageUp' ? -this.historyRows : k === 'PageDown' ? this.historyRows : 0
    this.historyScroll = k === 'Home' ? 0 : k === 'End' ? page.last : Math.max(0, Math.min(page.last, page.offset + step))
  }
  /** On a phone, the pack item chosen by a tap (its letter): its actions show in the bar below. */
  packChoice: string | null = null
  /** Where the narrow (phone) Settings drew each line, so a tap finds it; null on the wide screen. */
  settingsTaps: { row: number; key: string }[] | null = null
  /** The Settings box's title row: five quick taps there flip the concealed god mode. */
  settingsTitleRow = 2
  /**
   * Set by the host when what a death or a victory leaves could not be written down (storage full
   * or unavailable): the end screens say so. Empty when the record was kept.
   */
  endNotice = ''
  storeSell = false
  pendingWand: Item | null = null
  /** A launcher waiting for a direction to fire in. */
  pendingShot: Item | null = null
  /** An aimed incantation waiting for a direction. */
  pendingSpell: SpellDef | null = null
  /** The class chosen on the name screen for the next run. */
  classChoice: ClassId = 'warrior'
  /** Which pair of starting weapons the character carries. */
  kitChoice = 0
  /** Which page of making a character is showing (an index into nameSteps()). */
  nameStep = 0
  private spRegen = 0
  auto: Auto | null = null
  nameBuf = ''
  startedAt = Date.now()
  visited = new Set<number>()
  paraImmune = 0
  regen = 0
  detectUntil = -1
  deathAt = 0
  /** Title-screen summary of the saved run, set by the host; null when there is none. */
  savedSummary: string | null = null
  /** Index of the first message produced since the player's last command. */
  msgMark = 0
  private uid = 1
  private dist: Int16Array = new Int16Array(MAP_W * MAP_H)

  constructor(public meta: Meta) {
    // Names read by the mood resolve against this game's player.
    if (WOLF) moodSource(() => this.moodLv())
    this.nameBuf = meta.lastName
  }

  // ── Text helpers ─────────────────────────────────────────────────────────────────────
  get depth(): number {
    return this.lv?.depth ?? 0
  }

  fmt(s: string): string {
    // Selfawarewolf: what a line says depends on the mood you are in when you read it.
    const text = moodText(s.replace(/\{name\}/g, this.p?.name || 'nobody'), this.moodLv())
    return WOLF ? wolfWords(text) : text
  }

  /** The mood's band, 1-5; always level (3) in a game without one. */
  moodLv(): number {
    return moodLevel(this.p?.mood)
  }

  /** The town's name: Eridu, or the other game's. */
  townName(): string {
    return WOLF ? WOLF_TOWN.name : 'Eridu'
  }

  encounterId: string | null = null
  encounterReply: number | null = null
  encounterNotice = ''

  encounterAt(x: number, y: number) {
    return this.lv?.interactions?.find(s => s.x === x && s.y === y && encounterDef(s.id))
  }

  encounterPage() {
    const def = this.encounterId ? encounterDef(this.encounterId) : undefined
    const choices = def?.choices.filter(c => this.p.maxDepth >= (c.afterDepth ?? 0)) ?? []
    const reply = this.encounterReply === null ? undefined : choices[this.encounterReply]
    return {
      title: def?.name ?? 'Conversation',
      status: this.encounterReply === null ? 'Choose what to say or examine.' : this.encounterNotice,
      paragraphs: reply ? reply.reply : def ? [this.fmt(def.scene)] : [],
      actions: reply ? [{ key: 'Backspace', label: 'Back to conversation' }, { key: 'Escape', label: 'Leave' }]
        : [...choices.map((c, i) => ({ key: String(i + 1), label: c.label })), { key: 'Escape', label: 'Leave' }],
    }
  }

  private keyEncounter(k: string): void {
    if (k === 'Escape') { this.mode = 'play'; return }
    if (k === 'Backspace') { this.encounterReply = null; this.menuScroll = 0; return }
    if (this.encounterReply !== null || !this.encounterId || !/^[1-9]$/.test(k)) return
    const choices = encounterDef(this.encounterId)?.choices.filter(c => this.p.maxDepth >= (c.afterDepth ?? 0)) ?? []
    const choice = choices[Number(k) - 1]
    if (!choice) return
    this.menuScroll = 0
    this.encounterReply = Number(k) - 1
    this.encounterNotice = choice.fact ? this.meta.journal?.includes(choice.fact) ? 'Already in your journal.' : 'Added to journal.' : ''
    if (choice.fact) this.remember(choice.fact)
  }

  private placeRouteEncounter(): void {
    const id = WOLF_ROUTE_ENCOUNTERS[this.depth]
    if (!id || this.lv.interactions?.some(s => s.id === id)) return
    const from = this.lv.up ?? [this.p.x, this.p.y]
    const dist = distanceMap(this.lv, from[0], from[1])
    const spots: { x: number; y: number; distance: number }[] = []
    for (let y = 1; y < this.lv.h - 1; y++) for (let x = 1; x < this.lv.w - 1; x++) {
      const distance = dist[idx(this.lv, x, y)]
      if (distance < 2 || tileAt(this.lv, x, y) !== T.FLOOR || this.monsterAt(x, y) || this.lv.items.some(it => it.x === x && it.y === y) || (x === this.p.x && y === this.p.y)) continue
      if (NEIGHBORS.filter(([dx, dy]) => tileAt(this.lv, x + dx, y + dy) === T.FLOOR).length < 5) continue
      spots.push({ x, y, distance })
    }
    const spot = spots.sort((a, b) => a.distance - b.distance || a.y - b.y || a.x - b.x)[0]
    if (spot) (this.lv.interactions ??= []).push({ id, x: spot.x, y: spot.y })
  }

  /** Where the journal goes back to. */
  journalBack: Mode = 'title'

  /** Selfawarewolf: the journal of what you saw clearly, over every run. */
  openJournal(back: Mode): void {
    this.journalBack = back
    this.menuScroll = 0
    this.mode = 'journal'
  }

  /** Selfawarewolf: keep a line seen clearly in the journal, which outlives the run. */
  remember(line: string): void {
    if (!WOLF) return
    const j = (this.meta.journal ??= [])
    const clear = moodText(line, 3)
    if (!j.includes(clear)) {
      j.push(clear)
      this.emit({ t: 'cue', text: 'Added to journal', tone: 'good' })
      this.emit({ t: 'meta' })
      this.say('Added to journal.', C.dim)
    }
  }

  say(text: string, color = C.text, explain?: ExplainTopic): void {
    this.msgs.push({ text: this.fmt(text), color, turn: this.p?.turns ?? 0, ...(!WOLF && explain ? { explain } : {}) })
    if (this.msgs.length > 200) this.msgs.splice(0, this.msgs.length - 200)
  }

  sys(text: string): void {
    this.say(text, this.depth >= 7 ? C.eldritch : C.sys)
  }

  /**
   * A message with one of the lab's text styles playing over it (TEXT_STYLES, by label), over the
   * whole line or over `part` of it. Reduced motion and effects show the line as written.
   */
  styled(text: string, color: number, style: string, part = text): void {
    this.say(text, color)
    this.emit({ t: 'textfx', style, text: this.fmt(part) })
  }

  emit(e: GameEvent): void {
    this.events.push(e)
  }

  sound(id: SoundId): void {
    this.emit({ t: 'sound', id })
  }

  monName(m: Monster | MonsterDef, cap = false): string {
    const def = 'def' in m ? m.def : m
    const name = moodNow(def.name)
    // His images pass for him in Selfawarewolf, so they are named as he is.
    if (def.flags?.includes('unique') || (WOLF && def.flags?.includes('illusion'))) return cap ? name[0].toUpperCase() + name.slice(1) : name
    return `${cap ? 'The' : 'the'} ${name}`
  }

  itemDef(it: Item): ItemDef {
    return ITEM_BY_ID.get(it.id)!
  }

  itemColor(it: Item): number {
    if (it.kind === 'gold') return C.gold
    const d = this.itemDef(it)
    if (d.kind === 'potion') return this.flavors.potion.get(d.id)?.color ?? 0xffffff
    // Enchanted gear takes its epithet's tint, so the map and the pack show how it was improved.
    const ep = epithetOf(it)
    return ep ? EPITHETS[ep].tint : d.color
  }

  itemName(it: Item, reveal = false): string {
    if (it.kind === 'gold') return WOLF ? `$${it.qty}` : `${it.qty} gold pieces`
    const def = this.itemDef(it)
    // Selfawarewolf names things by the mood, so the name is read before it is cut or capitalized.
    const d = WOLF ? { ...def, name: moodNow(def.name) } : def
    if (WOLF && (d.kind === 'potion' || d.kind === 'scroll' || d.kind === 'wand' || d.kind === 'food')) return this.wolfThing(it, d, reveal)
    const q = it.qty
    const plural = q > 1
    // Gear bonuses are always shown, so its epithet (or legendary name) is too.
    const title = () => moodNow(gearTitle(d, epithetOf(it), this.rarity(it) === 4))
    switch (d.kind) {
      case 'weapon': {
        const bonus = it.hit || it.dmg ? ` (${sign(it.hit)},${sign(it.dmg)})` : ''
        return `${title()} (${d.dice})${bonus}`
      }
      case 'armor':
        return `${title()} [${d.ac}${it.ac ? `,${sign(it.ac)}` : ''}]`
      case 'light':
        return `${d.name} (radius ${d.radius})`
      case 'launcher': {
        const bonus = it.hit || it.dmg ? ` (${sign(it.hit)},${sign(it.dmg)})` : ''
        return `${title()} (x${d.mult})${bonus}`
      }
      case 'ammo':
        return plural ? `${q} ${d.name}s (${d.dice})` : `${article(d.name)}${d.name} (${d.dice})`
      case 'potion': {
        if (reveal || this.known.has(d.id)) return this.potionCalled(d, plural ? q : 1)
        const f = this.flavors.potion.get(d.id)!
        return plural ? `${q} ${f.name} Potions` : `${article(f.name)}${f.name} Potion`
      }
      case 'scroll': {
        if (reveal || this.known.has(d.id)) return plural ? `${q} Scrolls of ${d.name}` : `a Scroll of ${d.name}`
        const t = this.flavors.scroll.get(d.id)!
        return plural ? `${q} Scrolls titled "${t}"` : `a Scroll titled "${t}"`
      }
      case 'wand':
        return `a Wand of ${d.name} (${it.charges} charge${it.charges === 1 ? '' : 's'})`
      case 'food':
        return plural ? `${q} ${d.name.startsWith('Ration') ? d.name.replace('Ration', 'Rations') : `${d.name}s`}` : `a ${d.name}`
      default:
        return d.name
    }
  }

  /** Selfawarewolf's pills, notes, gadgets and medication: plain names, a count in brackets. */
  private wolfThing(it: Item, d: ItemDef, reveal: boolean): string {
    const q = it.qty
    const one = (name: string) => `${article(name)}${name}`
    const known = reveal || this.known.has(d.id)
    if (d.kind === 'potion' && !known) {
      const look = this.flavors.potion.get(d.id)!.name
      return q > 1 ? `${look} (${q})` : one(look)
    }
    if (d.kind === 'scroll' && !known) {
      const t = this.flavors.scroll.get(d.id)!
      return q > 1 ? `${q} notes: "${t}"` : `a note: "${t}"`
    }
    if (d.kind === 'wand') return `${one(d.name)} (${it.charges} charge${it.charges === 1 ? '' : 's'})`
    return q > 1 ? `${d.name} (${q})` : one(d.name)
  }

  // ── Run lifecycle ────────────────────────────────────────────────────────────────────
  /** The text seed of this run; ?seed=<this> replays it. */
  seed = ''
  /** Set by the host (a ?seed= link, or watch mode) to make the next new game use that seed. */
  nextSeed: string | null = null

  /** Set by the host: the run saved in this browser, which a new game would replace. */
  savedRun: (() => SaveData | null) | null = null

  /** `inherit: false` for runs that must not touch the estate (Watch mode, the effects lab). */
  newGame(name: string, seed?: string, opts: { inherit?: boolean } = {}): void {
    // A run still saved here, given up for a new one, retires rather than vanishing: its bank, a
    // share of its training and its house pass on as after a death (no death is counted).
    if (opts.inherit !== false && !this.meta.estate) {
      const d = this.savedRun?.()
      if (d && d.legacy !== false) this.meta.estate = estateOf(d)
    }
    this.seeded = !!(seed ?? this.nextSeed)
    this.runId = newRunId()
    this.seed = seed ?? this.nextSeed ?? randomSeedLabel()
    this.nextSeed = null
    this.rng = new Rng(seedFromString(this.seed))
    const cls = CLASSES[this.classChoice]
    const kit = cls.kits[this.kitChoice] ?? cls.kits[0]
    this.flavors = rollFlavors(this.rng)
    this.known = new Set(['clw', 'phase'])
    this.msgs = []
    this.tutorial = newTutorialRun()
    this.lessonTopic = null
    this.lessonStep = 0
    this.msgMark = 0
    this.killedUniques.clear()
    this.visited.clear()
    this.startedAt = Date.now()
    this.auto = null
    this.pendingWand = null
    this.pendingShot = null
    this.pendingSpell = null
    this.regen = 0
    this.spRegen = 0
    this.paraImmune = 0
    this.detectUntil = -1
    this.uid = 1
    this.p = {
      name: name || 'Wanderer', x: 0, y: 0, hp: cls.hp, mhp: cls.hp, lvl: 1, xp: 0, gold: this.rng.int(kit.gold[0], kit.gold[1]), food: 4500,
      cls: cls.id, sp: cls.sp, msp: cls.sp,
      weapon: this.makeItem(kit.weapon), armor: this.makeItem(cls.armor), light: this.makeItem('torch'), ranged: kit.ranged ? this.makeItem(kit.ranged) : null,
      inv: [], fx: { hero: 0, haste: 0, para: 0, poison: 0, confused: 0, bless: 0, recall: 0 },
      maxDepth: 0, kills: 0, turns: 0, killedBy: '',
    }
    this.addToInv(this.makeItem('ration', 3))
    this.addToInv(this.makeItem('clw', kit.clw))
    if (kit.ammo) this.addToInv(this.makeItem(kit.ammo, kit.ammoQty ?? 20))
    this.addToInv(this.makeItem('phase', 1))
    if (WOLF) {
      // You wake a few days behind on your pills, just under level, the cycle somewhere of its own.
      this.p.mood = newMood(() => this.rng.next())
      this.p.food = 2600
    }
    this.legacyRun = opts.inherit !== false
    // The next of the line takes up the family home in the same Eridu. A shared seed builds its own.
    const estate = this.legacyRun && !this.seeded && !WOLF ? this.meta.estate : null
    if (estate?.house) this.takeUpHouse(estate.house)
    else this.town = newTown(this.rng)
    restock(this)
    this.mode = 'play'
    this.changeLevel(0, 'start')
    if (estate?.house) this.stepOutOfHome(estate.name)
    if (this.meta.gods && !WOLF) {
      this.p.god = this.godChoice
      this.p.prayedAt = -PRAYER_COOLDOWN
    }
    this.inherited = null
    if (this.legacyRun) this.receiveEstate()
  }

  /**
   * The heir moves into the family home: the same town, its shops and their regulars, the shelves
   * at home and what is on them, and every potion and scroll the family has learned to tell apart.
   * The bank is settled by the estate rules (receiveEstate), and the heir's own descents earn the
   * next restock, interest and gift.
   */
  private takeUpHouse(house: House): void {
    // The house, its shelves, upgrades, obelisk, stele and shop accounts pass on; the streets are
    // laid out afresh, and the plaza's lot may hold someone new.
    this.town = { ...cloneData(house.town), seed: this.rng.int(1, 2 ** 30), special: rollSpecial(this.rng), bank: 0, paidDepth: 0, giftDepth: 0 }
    // Over this run's own roll, so a potion or scroll the record lacks still has a look.
    this.flavors = { potion: new Map([...this.flavors.potion, ...house.flavors.potion]), scroll: new Map([...this.flavors.scroll, ...house.flavors.scroll]) }
    for (const id of house.known) this.known.add(id)
  }

  /** The heir starts on the doorstep of the family home, the open square outside its door. */
  private stepOutOfHome(ancestor: string): void {
    const lv = this.lv
    const door = lv.tiles.indexOf(T.SHOP + HOME.n)
    // The doorstep first; if someone stands on it, the nearest free square beside the door.
    const [dx, dy] = [door % lv.w, Math.floor(door / lv.w)]
    const ring = (r: number) => {
      const out: [number, number][] = []
      for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) if (Math.max(Math.abs(ox), Math.abs(oy)) === r) out.push([dx + ox, dy + oy])
      return out.sort((a, b) => Math.abs(a[0] - dx) + Math.abs(a[1] - dy) - (Math.abs(b[0] - dx) + Math.abs(b[1] - dy)))
    }
    const steps = door < 0 ? [] : [...ring(1), ...ring(2)]
    const step = steps.find(([x, y]) => tileAt(lv, x, y) === T.FLOOR && !this.monsterAt(x, y))
    if (step) {
      this.p.x = step[0]
      this.p.y = step[1]
      this.scrollView(true)
      this.updateFov()
    }
    this.say(`${this.p.name}, heir of ${ancestor}, steps out of the family home.`, C.gold)
    if (this.town.victors?.length && !this.town.deepestBelow) this.offerLesson('ganzir')
    if (this.telling) this.styled(`The story is told again, harder: ${tabletName(this.telling)}. The stele in the plaza names the house's victors.`, C.eldritch, 'Shout')
  }

  /**
   * The home's obelisk, once raised, stands in town beside the home: on open ground two or three
   * squares along its wall from the doorstep, so it never blocks the door (the ▲ on the map).
   */
  placeObelisk(): void {
    const lv = this.lv
    if (WOLF || !this.town.obelisk || this.depth !== 0 || lv.tiles.includes(T.SHOP + OBELISK.n)) return
    const door = lv.tiles.indexOf(T.SHOP + HOME.n)
    if (door < 0) return
    const [dx, dy] = [door % lv.w, Math.floor(door / lv.w)]
    const open = (x: number, y: number) => tileAt(lv, x, y) === T.FLOOR
    // Outward from the door (toward its doorstep), then along the wall either way.
    const out = NEIGHBORS.find(([ox, oy]) => (ox === 0 || oy === 0) && open(dx + ox, dy + oy))
    if (!out) return
    const along: [number, number] = [out[1], out[0]]
    for (const k of [2, -2, 3, -3, 4, -4]) {
      const x = dx + out[0] + along[0] * k
      const y = dy + out[1] + along[1] * k
      if (!open(x, y) || NEIGHBORS.some(([ox, oy]) => tileAt(lv, x + ox, y + oy) >= T.SHOP)) continue
      lv.tiles[idx(lv, x, y)] = T.SHOP + OBELISK.n
      return
    }
  }

  /** The obelisk's touch: straight back down to where you last came up from, in a slow spiral. */
  obeliskDown(): void {
    const depth = this.p.returnDepth
    if (!depth || !this.p.attuned) return
    this.say('You lay a hand on the obelisk. Eridu turns away, and the dark comes back.', C.eldritch)
    this.changeLevel(depth, 'recall')
  }

  // ── Save slots (the title's Saves screen; the host reads and writes them) ─────────────
  /** Each slot as the host last read it: what it holds and when it was saved, or null when empty. */
  slots: ({ summary: string; savedAt: string } | null)[] = []
  /** The slot open on the Saves screen (from 1), and the step waiting on a yes. */
  slotOpen: number | null = null
  slotConfirm: 'save' | 'load' | 'delete' | null = null
  /** What the last slot action did, for the screen's status line. */
  slotNotice = ''

  openSaves(): void {
    this.slotOpen = null
    this.slotConfirm = null
    this.slotNotice = ''
    this.retireAsk = false
    this.mode = 'saves'
    this.emit({ t: 'saves', op: 'slots' })
  }

  /**
   * New game on the title while a living run is saved here: the new hero would take its place, so
   * the Saves screen asks first, as it does before anything else replaces a save.
   */
  retireAsk = false

  private askRetire(): void {
    this.retireAsk = true
    this.slotOpen = null
    this.slotConfirm = null
    this.slotNotice = ''
    this.menuScroll = 0
    this.mode = 'saves'
  }

  /**
   * The Saves screen: a slot's number (or its row) opens it; there, S saves the current run and the
   * family record into it, L loads it in their place, D deletes it. Anything that replaces or
   * removes a save asks first. Escape goes back a step.
   */
  private keySaves(k: string): void {
    if (this.retireAsk) {
      if (k === 'Escape' || k === 'Backspace' || k === 'n' || k === 'N') {
        this.retireAsk = false
        this.mode = 'title'
      } else if (k === 'y' || k === 'Y' || k === 'Enter' || k === 'confirm') {
        this.retireAsk = false
        this.startCreation()
      }
      return
    }
    if (k === 'Escape' || k === 'Backspace') {
      if (this.slotConfirm) this.slotConfirm = null
      else if (this.slotOpen) this.slotOpen = null
      else this.mode = 'title'
      return
    }
    if (!this.slotOpen) {
      const n = k.startsWith('slot:') ? Number(k.slice(5)) : /^[1-9]$/.test(k) ? Number(k) : 0
      if (n >= 1 && n <= this.slots.length) {
        this.slotOpen = n
        this.slotNotice = ''
      }
      return
    }
    const n = this.slotOpen
    const filled = !!this.slots[n - 1]
    if (this.slotConfirm) {
      if (k === 'y' || k === 'Y' || k === 'Enter' || k === 'confirm') {
        this.emit({ t: 'saves', op: `slot-${this.slotConfirm}`, slot: n })
        this.slotConfirm = null
      }
      return
    }
    if (k === 's' || k === 'S') {
      if (filled) this.slotConfirm = 'save'
      else this.emit({ t: 'saves', op: 'slot-save', slot: n })
    } else if ((k === 'l' || k === 'L') && filled) this.slotConfirm = 'load'
    else if ((k === 'd' || k === 'D') && filled) this.slotConfirm = 'delete'
  }

  /** How many times the house has won, which is how many times harder the story is told now. */
  get telling(): number {
    return WOLF ? 0 : Math.min(TELLINGS_MAX, this.town?.victors?.length ?? 0)
  }

  /** A monster's harm in this telling: its blows and spells strike harder for each victory. */
  private told(harm: number): number {
    const below = this.p?.below ?? 0
    if (this.depth <= 0 || (!this.telling && !below)) return harm
    return Math.round(harm * (1 + TELLING.harm * this.telling) * (1 + BELOW.harm * below * this.climb))
  }

  /** How steeply the Kigal climbs a level: twice as fast the brutal way. */
  get climb(): number {
    return this.p?.brutal ? BRUTAL.climb : 1
  }

  /** Through the Ganzir: the Kigal at a level, the ordinary way or the brutal way. */
  enterGanzir(level: number, brutal: boolean): void {
    this.mode = 'play'
    this.p.brutal = brutal || undefined
    this.goBelow(level)
  }

  /** How deep a level counts for numbers that grow with depth (gold, offerings, thefts, a missile's sting): the deepest the dungeon has, in the Kigal. */
  get scaleDepth(): number {
    return this.p?.below ? MAX_DEPTH : this.depth
  }

  /** Where a level's loot comes from: the deepest the dungeon has, in the Kigal. */
  private lootDepth(depth: number): number {
    return this.p?.below ? MAX_DEPTH : depth
  }

  /** Where you are, as the status line says it: a depth, the town, or a level of the Kigal. */
  placeLabel(): string {
    return this.p?.below ? `${this.p.brutal ? 'Brutal' : 'Kigal'} ${this.p.below} · ${kigalFeet(this.p.below)} ft` : depthLabel(this.depth)
  }

  /**
   * After the house's first victory the Ganzir stands in the plaza, a few steps from the way down
   * on the side away from the stele, on open ground away from every door.
   */
  placeGanzir(): void {
    const lv = this.lv
    if (WOLF || !this.town.victors?.length || this.depth !== 0 || lv.tiles.includes(T.SHOP + GANZIR.n) || !lv.down.length) return
    const [sx, sy] = lv.down[0]
    for (const [ox, oy] of [[3, 0], [-3, 0], [4, 0], [-4, 0], [3, 1], [-3, -1], [0, 2], [0, -2], [5, 0], [-5, 0], [6, 0], [-6, 0]]) {
      const x = sx + ox
      const y = sy + oy
      if (tileAt(lv, x, y) !== T.FLOOR || NEIGHBORS.some(([nx, ny]) => tileAt(lv, x + nx, y + ny) >= T.SHOP || tileAt(lv, x + nx, y + ny) === T.DOWN)) continue
      lv.tiles[idx(lv, x, y)] = T.SHOP + GANZIR.n
      return
    }
  }

  /** Through the Ganzir, or down its stairs: a level of the Kigal, in the likeness of a place above. */
  goBelow(level: number, via: 'down' | 'up' = 'down'): void {
    // The tip that points the Ganzir out has done its work.
    if (this.tutorial.pending === 'ganzir') this.tutorial.pending = null
    this.changeLevel(belowPlace(level), via, Math.max(1, level))
  }

  /**
   * After a victory: the hero carries the me home and goes on. The win is already on the stele;
   * the run is kept again, and the Ganzir stands open in the plaza.
   */
  goOn(): void {
    if (WOLF || this.mode !== 'won') return
    this.p.victor = true
    // The house is no longer waiting for an heir: this hero lives on.
    this.meta.estate = null
    this.mode = 'play'
    this.changeLevel(0, 'recall')
    this.styled('You carry the me home to Eridu. In the plaza, the Ganzir stands open: the gate of the Kigal.', C.eldritch, 'Shout')
    // The tip about it, whatever was offered on the way down.
    this.tutorial.offered = false
    this.tutorial.pending = null
    this.offerLesson('ganzir')
    this.emit({ t: 'continue' })
  }

  /**
   * After a victory, the house's stele stands in the plaza, a few steps from the way down, on open
   * ground away from every door.
   */
  placeStele(): void {
    const lv = this.lv
    if (WOLF || !this.town.victors?.length || this.depth !== 0 || lv.tiles.includes(T.SHOP + STELE.n) || !lv.down.length) return
    const [sx, sy] = lv.down[0]
    for (const [ox, oy] of [[-3, 0], [3, 0], [-4, 0], [4, 0], [-3, -1], [3, 1], [0, -2], [0, 2], [-5, 0], [5, 0]]) {
      const x = sx + ox
      const y = sy + oy
      if (tileAt(lv, x, y) !== T.FLOOR || NEIGHBORS.some(([nx, ny]) => tileAt(lv, x + nx, y + ny) >= T.SHOP || tileAt(lv, x + nx, y + ny) === T.DOWN)) continue
      lv.tiles[idx(lv, x, y)] = T.SHOP + STELE.n
      return
    }
  }

  /** On the tombstone: the family home waits for the next of the line. */
  get heirWaiting(): boolean {
    return this.mode === 'dead' && this.legacyRun && !!this.meta.estate?.house
  }

  /** The tombstone's way on: the next of the line, of the same class and god, takes up the house. */
  private newHeir(): void {
    this.classChoice = this.p.cls ?? this.classChoice
    if (this.p.god) this.godChoice = this.p.god
    this.newGame(heirName(this.p.name))
  }

  get inheritance(): Inheritance {
    return { ...INHERIT_DEFAULT, ...this.meta.inherit }
  }

  /** The new character takes up what the last one left, under the current rules. */
  private receiveEstate(): void {
    const estate = this.meta.estate
    this.meta.estate = null
    if (!estate) return
    const rule = this.inheritance
    const gold = rule.gold ? Math.max(0, Math.floor(estate.gold)) : 0
    const xp = Math.max(0, Math.floor(heirExperience(estate.xp) * rule.share))
    if (gold > 0) {
      this.town.bank += gold
      this.say(`The House of Egibi holds ${gold} gold that ${estate.name} left you.`, C.gold)
    }
    if (xp > 0) {
      this.gainXp(xp, true)
      this.say(`You carry some of ${estate.name}'s training: you start at level ${this.p.lvl}.`, C.good)
    }
    if (gold > 0 || xp > 0) this.inherited = { gold, xp }
  }

  /**
   * When a run ends, the bank balance, the experience and the family home wait for the next
   * character. What was carried is lost with the body.
   */
  private leaveEstate(): void {
    if (!this.legacyRun) return
    const house: House | undefined = WOLF
      ? undefined
      : { town: { ...cloneData(this.town), home: this.town.home.filter(it => !ITEM_BY_ID.get(it.id)?.fuse) }, flavors: { potion: [...this.flavors.potion], scroll: [...this.flavors.scroll] }, known: [...this.known] }
    this.meta.estate = { name: this.p.name, gold: this.town.bank, xp: this.p.xp, lvl: this.p.lvl, ...(house && { house }) }
  }

  // ── Persistence ──────────────────────────────────────────────────────────────────────
  serialize(): SaveData {
    const p = this.p
    return {
      v: SAVE_VERSION,
      savedAt: Date.now(),
      summary: `${p.name} · level ${p.lvl} ${this.classDef.name} · ${this.depth ? WOLF ? themeFor(this.depth).title : this.placeLabel() : this.townName()}`,
      seed: this.seed,
      rng: this.rng.state,
      p,
      lv: packLevel(this.lv),
      flavors: { potion: [...this.flavors.potion], scroll: [...this.flavors.scroll] },
      known: [...this.known],
      msgs: this.msgs.slice(-80),
      killedUniques: [...this.killedUniques],
      visited: [...this.visited],
      counters: { regen: this.regen, spRegen: this.spRegen, detectUntil: this.detectUntil, paraImmune: this.paraImmune, uid: this.uid, elapsed: Date.now() - this.startedAt },
      town: this.town,
      legacy: this.legacyRun,
      inherited: this.inherited,
      runId: this.runId,
      seeded: this.seeded,
      tutorial: cloneData(this.tutorial),
    }
  }

  restore(d: SaveData): void {
    this.rng = new Rng(d.rng)
    this.tutorial = d.tutorial ? cloneData(d.tutorial) : newTutorialRun()
    this.lessonTopic = null
    this.lessonStep = 0
    if (this.prefs.hints === false) { this.tutorial.pending = null; this.tutorial.newSpells = []; this.tutorial.homeNeed = null; this.tutorial.returned = false }
    this.p = d.p
    this.seed = d.seed ?? ''
    this.p.ranged ??= null
    this.p.cls ??= 'warrior'
    this.p.sp ??= 0
    this.p.msp ??= 0
    if ((this.p.furyUntil ?? 0) <= this.p.turns) delete this.p.furyUntil
    this.lv = unpackLevel(d.lv, MONSTER_BY_ID)
    this.flavors = { potion: new Map(d.flavors.potion), scroll: new Map(d.flavors.scroll) }
    // A potion or scroll added since this run was saved gets a look of its own, the same each load.
    const looks = rollFlavors(new Rng(seedFromString(`${d.seed ?? d.runId ?? 'run'}:looks`)))
    for (const [id, f] of looks.potion) if (!this.flavors.potion.has(id)) this.flavors.potion.set(id, f)
    for (const [id, f] of looks.scroll) if (!this.flavors.scroll.has(id)) this.flavors.scroll.set(id, f)
    this.known = new Set(d.known)
    this.msgs = d.msgs
    this.msgMark = this.msgs.length
    this.killedUniques = new Set(d.killedUniques)
    this.visited = new Set(d.visited)
    this.regen = d.counters.regen
    this.spRegen = d.counters.spRegen ?? 0
    this.detectUntil = d.counters.detectUntil
    this.paraImmune = d.counters.paraImmune
    this.uid = d.counters.uid
    this.legacyRun = d.legacy ?? true
    this.inherited = d.inherited ?? null
    this.runId = d.runId ?? newRunId()
    this.seeded = d.seeded ?? false
    if (d.town) this.town = d.town
    else {
      this.town = newTown(this.rng)
      restock(this)
    }
    if (WOLF && this.lv.depth === 0 && this.lv.layout !== 'alder-1') {
      const items = this.lv.items
      this.lv = wolfNeighborhood(townBuildings(this.town))
      ;[this.p.x, this.p.y] = WOLF_HOME
      for (const it of items) {
        if (tileAt(this.lv, it.x, it.y) !== T.FLOOR || this.encounterAt(it.x, it.y)) { it.x = this.p.x; it.y = this.p.y }
        this.lv.items.push(it)
      }
    }
    if (WOLF) this.placeRouteEncounter()
    this.encounterId = null
    this.encounterReply = null
    this.clearStaleTip()
    this.startedAt = Date.now() - d.counters.elapsed
    this.auto = null
    this.pendingWand = null
    this.pendingShot = null
    this.pendingSpell = null
    // Saves from before empty wands crumbled can still hold some: let them go quietly.
    this.p.inv = this.p.inv.filter(i => i.kind !== 'wand' || i.charges > 0)
    if (this.p.ranged?.kind === 'wand' && this.p.ranged.charges <= 0) this.p.ranged = this.nextToFire()
    if (this.p.ranged && this.p.inv.includes(this.p.ranged)) this.p.inv.splice(this.p.inv.indexOf(this.p.ranged), 1)
    this.seenTypes.clear()
    this.visibleMons.clear()
    this.mode = 'play'
    this.say(`Welcome back, ${this.p.name}. Your descent has been restored.`, C.ui)
    this.emit({ t: 'level', depth: this.depth, first: false })
    this.scrollView(true)
    this.updateFov()
    for (const m of this.lv.monsters) if (this.monsterVisible(m)) this.visibleMons.add(m.uid)
  }

  makeItem(id: string, qty = 1): Item {
    const d = ITEM_BY_ID.get(id)!
    const charges = d.charges ? this.rng.int(d.charges[0], d.charges[1]) : 0
    return { id, kind: d.kind, qty, hit: 0, dmg: 0, ac: 0, charges, x: 0, y: 0 }
  }

  changeLevel(depth: number, via: 'down' | 'up' | 'recall' | 'start', below = 0): void {
    depth = Math.max(0, Math.min(MAX_DEPTH, depth))
    // A level of the Kigal (from 1) wears a place above for its look; below 0 is the dungeon.
    const wasBelow = this.p?.below ?? 0
    if (this.p) this.p.below = depth > 0 && below > 0 ? below : undefined
    // The brutal way lasts until the hero is back in town.
    if (this.p && !this.p.below) this.p.brutal = undefined
    if (this.p?.below) this.town.deepestBelow = Math.max(this.town.deepestBelow ?? 0, this.p.below)
    if (this.p?.below && this.p.brutal) this.town.deepestBrutal = Math.max(this.town.deepestBrutal ?? 0, this.p.below)
    const first = !this.visited.has(depth)
    this.visited.add(depth)
    const from = this.lv?.depth ?? 0
    // Shops restock and the bank pays interest once for each new depth reached, so a quick trip
    // up and down again is not free money; and then the plaza's lot may change hands.
    const restocking = depth === 0 && via !== 'start' && from > 0 && this.p.maxDepth > (this.town.paidDepth ?? 0)
    const lot = this.town.special
    if (restocking && !WOLF) this.town.special = rollSpecial(this.rng)
    this.lv = depth === 0 ? (WOLF ? wolfNeighborhood(townBuildings(this.town)) : generateTown(new Rng(this.town.seed), townBuildings(this.town))) : generateDungeon(this.rng, depth, depth === MAX_DEPTH && !below)
    if (restocking) {
      this.town.paidDepth = this.p.maxDepth
      restock(this)
      payInterest(this)
      if (!WOLF && this.town.special !== lot) this.say(this.town.special ? `${SPECIALS[this.town.special].name} has opened on the plaza.` : 'The lot at the end of the plaza stands empty this time.', C.sys)
    }
    const lv = this.lv
    // Coming up into town: the obelisk remembers where you left the dark.
    if (depth === 0 && from > 0 && via !== 'start' && !wasBelow) this.p.returnDepth = from
    if (depth === 0) {
      this.placeObelisk()
      this.placeStele()
      this.placeGanzir()
    }
    let pos: [number, number]
    if (depth === 0) pos = via === 'up' && lv.down.length ? lv.down[0] : WOLF ? [...WOLF_HOME] : this.randomFloor(lv)
    else if (via === 'down' && lv.up) pos = lv.up
    else if (via === 'up' && lv.down.length) pos = lv.down[0]
    else pos = randomFloorInRoom(lv, this.rng, this.rng.pick(lv.rooms.filter(r => !r.secret)))
    this.p.x = pos[0]
    this.p.y = pos[1]
    if (!this.p.below) this.p.maxDepth = Math.max(this.p.maxDepth, depth)
    if (depth === 0) lv.seen.fill(1)
    this.seenTypes.clear()
    this.visibleMons.clear()
    this.auto = null
    this.paraImmune = 0
    this.populate()
    this.lv.populated = this.lv.monsters.length
    if (WOLF) this.placeRouteEncounter()
    // Back in Eridu after going deeper than ever: now and then someone runs up to thank you.
    if (!WOLF && depth === 0 && via !== 'start' && this.p.maxDepth > (this.town.giftDepth ?? 0)) {
      this.town.giftDepth = this.p.maxDepth
      if (this.rng.chance(0.4)) {
        for (let tries = 0; tries < 60; tries++) {
          const [x, y] = this.randomFloor(lv)
          if (Math.max(Math.abs(x - this.p.x), Math.abs(y - this.p.y)) < 8 || this.monsterAt(x, y)) continue
          const m = this.spawn(MONSTER_BY_ID.get('grateful')!, x, y, true)
          m.energy = 0
          break
        }
      }
    }
    this.scrollView(true)
    const theme = themeFor(depth)
    if (depth > 0 && this.p.below) {
      this.say(`You enter the Kigal, level ${this.p.below} (${kigalFeet(this.p.below)} ft)${this.p.brutal ? ', the brutal way' : ''}, built in the likeness of ${theme.title}.`, this.p.brutal ? C.bad : C.eldritch)
      this.emit({ t: 'cue', text: `${this.placeLabel()} · ${theme.title}`, tone: this.p.brutal ? 'bad' : 'good' })
    } else if (depth > 0) this.say(WOLF ? `You reach ${theme.title}.` : `You enter ${theme.title} (${depth * 50} ft).`, C.ui)
    if (depth > 0 && !this.p.below) this.emit({ t: 'cue', text: WOLF ? theme.title : `${depth * 50} ft · ${theme.title}`, tone: 'good' })
    // A place's own words on first arrival are carved into the line, wedge by wedge.
    if (first) for (const line of theme.intro) this.styled(line, this.depth >= 7 ? C.eldritch : C.sys, 'Carved in clay')
    if (WOLF && first && this.moodLv() === 3) for (const line of theme.intro) this.remember(line)
    if (WOLF && depth === 0 && first) this.say('Approach a neighbor to talk or a ? marker to examine. J opens your journal. The back stairs are beside your apartment.', C.ui)
    // Selfawarewolf: each stair down lifts you a little.
    if (WOLF && via === 'down' && this.p.mood) push(this.p.mood, PUSH.descend)
    this.tutorialArrival(from, via)
    this.emit({ t: 'level', depth, first, via })
    this.sound('stairs')
    this.updateFov()
    this.checkSightings()
  }

  // ── The map window ───────────────────────────────────────────────────────────────────
  /** Top-left level cell shown in the terminal's 66x26 map area. */
  viewX = 0
  viewY = 0

  /**
   * Levels can be bigger than the map area. Like Moria, the window jumps to recentre on the
   * player when they come near its edge, rather than scrolling every step.
   */
  scrollView(force = false): void {
    const lv = this.lv
    const p = this.p
    const fit = (pos: number, view: number, size: number, span: number, margin: number) => {
      if (size <= span) return 0
      if (!force && pos - view >= margin && view + span - 1 - pos >= margin) return view
      return Math.max(0, Math.min(size - span, pos - Math.floor(span / 2)))
    }
    this.viewX = fit(p.x, this.viewX, lv.w, MAP_W, 8)
    this.viewY = fit(p.y, this.viewY, lv.h, MAP_H, 5)
  }

  /**
   * Moves the map's window only as far as it must to hold the cells within `halfW` and `halfH` of
   * (x, y): a phone's drag can look past the window's edge. It returns to you as you move
   * (scrollView). Spends no turn.
   */
  showAround(x: number, y: number, halfW: number, halfH: number): void {
    const lv = this.lv
    const fit = (pos: number, view: number, size: number, span: number, half: number) => {
      if (size <= span) return 0
      const v = Math.min(Math.max(view, Math.ceil(pos + half) - span + 1), Math.floor(pos - half))
      return Math.max(0, Math.min(size - span, v))
    }
    this.viewX = fit(x, this.viewX, lv.w, MAP_W, halfW)
    this.viewY = fit(y, this.viewY, lv.h, MAP_H, halfH)
  }

  /** Terminal column / row of a level cell. */
  cellX(x: number): number {
    return x - this.viewX + MAP_X
  }

  cellY(y: number): number {
    return y - this.viewY + MAP_Y
  }

  // ── Secret doors ──────────────────────────────────────────────────────────────────────
  /** Set when the player's last action was waiting or resting: searching is thorough then. */
  private searching = false

  /** Makes the secret door at (x, y) an ordinary, closed door the player knows about. */
  private revealSecret(x: number, y: number, text: string): void {
    this.lv.tiles[idx(this.lv, x, y)] = T.DOOR
    this.lv.seen[idx(this.lv, x, y)] = 1
    this.say(text, C.good)
    this.emit({ t: 'cue', text: 'Secret door', tone: 'good' })
    this.disturb()
  }

  /** Checks the squares around the player for secret doors. */
  private search(): void {
    if (!WOLF) {
      for (const [x, y] of noticeSecrets(this.lv, { x: this.p.x, y: this.p.y, lightRadius: this.lightRadius(), searching: this.searching, god: this.p.god }, this.rng)) this.revealSecret(x, y, 'You notice a secret door.')
      return
    }
    const chance = this.searching ? 0.4 : 0.08
    for (const [dx, dy] of NEIGHBORS) {
      const x = this.p.x + dx
      const y = this.p.y + dy
      if (tileAt(this.lv, x, y) !== T.SECRET || !this.rng.chance(chance)) continue
      this.revealSecret(x, y, 'You have found a secret door.')
    }
  }

  private randomFloor(lv: Level): [number, number] {
    for (;;) {
      const x = this.rng.int(1, lv.w - 2)
      const y = this.rng.int(1, lv.h - 2)
      if (lv.tiles[idx(lv, x, y)] === T.FLOOR && !this.monsterAt(x, y) && !this.encounterAt(x, y) && (x !== this.p.x || y !== this.p.y)) return [x, y]
    }
  }

  private farFloor(minDist: number): [number, number] {
    for (let i = 0; i < 200; i++) {
      const [x, y] = this.randomFloor(this.lv)
      if (Math.max(Math.abs(x - this.p.x), Math.abs(y - this.p.y)) >= minDist) return [x, y]
    }
    return this.randomFloor(this.lv)
  }

  private populate(): void {
    const lv = this.lv
    const d = lv.depth
    if (d === 0) {
      if (WOLF) return
      const n = this.rng.int(4, 6)
      const town = MONSTERS.filter(m => m.flags?.includes('town') && !m.flags?.includes('friendly'))
      for (let i = 0; i < n; i++) {
        const [x, y] = this.farFloor(4)
        this.spawn(this.rng.pick(town), x, y, true)
      }
      return
    }
    // Bigger levels hold more: scale by area relative to the original 66x26 screen-sized map.
    const area = (lv.w * lv.h) / (MAP_W * MAP_H)
    // The Kigal grows more crowded as it goes (half a monster a level, at most twelve more;
    // twice that the brutal way).
    const crowd = this.p?.below ? Math.min(12, Math.floor(this.p.below / 2)) * (this.p.brutal ? BRUTAL.crowd : 1) : 0
    const count = Math.round((5 + Math.floor(this.monsterDepth(d) * 1.2) + crowd + this.rng.int(0, 3)) * Math.min(2.2, area))
    for (let i = 0; i < count; i++) {
      const def = this.pickMonster(d)
      if (!def) continue
      const [x, y] = this.farFloor(7)
      this.spawn(def, x, y, this.rng.chance(0.35))
      if (def.flags?.includes('pack')) {
        const extra = this.rng.int(1, 3)
        for (let k = 0; k < extra; k++) {
          const spot = this.freeNear(x, y, 2)
          if (spot) this.spawn(def, spot[0], spot[1], false)
        }
      }
    }
    if (d === MAX_DEPTH && !this.killedUniques.has('enki')) {
      // The farthest open room: never a secret one, or nothing could reach him.
      const room = lv.rooms.filter(r => !r.secret).reduce((best, r) => {
        const dist = (r: typeof best) => Math.abs((r.x1 + r.x2) / 2 - this.p.x) + Math.abs((r.y1 + r.y2) / 2 - this.p.y)
        return dist(r) > dist(best) ? r : best
      })
      let [x, y] = randomFloorInRoom(lv, this.rng, room)
      // Never on a square another monster holds: he would hide under it, out of reach of blows and
      // arrows (the playthrough engine found him sharing one on 1 Abzu in 13).
      if (this.monsterAt(x, y) || this.encounterAt(x, y) || (x === this.p.x && y === this.p.y)) {
        const free = this.freeNear(x, y, 4)
        if (free) [x, y] = free
        else lv.monsters = lv.monsters.filter(m => m.x !== x || m.y !== y)
      }
      this.spawn(MONSTER_BY_ID.get('enki')!, x, y, false)
      // Selfawarewolf: she is with him.
      const her = WOLF ? MONSTER_BY_ID.get('her') : undefined
      const near = her ? this.freeNear(x, y, 2) : null
      if (her && near) this.spawn(her, near[0], near[1], false)
    }
    // Gods and shrines: some levels keep a shrine to one of the gods in a room.
    if (this.meta.gods && !WOLF && lv.rooms.length > 1 && this.rng.chance(0.45)) {
      const room = lv.rooms[this.rng.int(1, lv.rooms.length - 1)]
      const [x, y] = randomFloorInRoom(lv, this.rng, room)
      if (tileAt(lv, x, y) === T.FLOOR && !lv.items.some(i => i.x === x && i.y === y)) {
        lv.tiles[idx(lv, x, y)] = T.SHRINE
        lv.shrines = [{ x, y, god: this.rng.pick(SHRINE_GODS).id, used: false, omen: this.castOmen() }]
      }
    }
    const items = Math.round(this.rng.int(4, 8) * Math.min(2.2, area))
    for (let i = 0; i < items; i++) {
      const it = this.pickItem(this.lootDepth(d))
      const [x, y] = this.randomFloor(lv)
      it.x = x
      it.y = y
      lv.items.push(it)
    }
    const gold = Math.round(this.rng.int(3, 6) * Math.min(2.2, area))
    for (let i = 0; i < gold; i++) this.dropGold(...this.randomFloor(lv))
    // Secret rooms are worth finding: better loot, and gold.
    for (const r of lv.rooms.filter(r => r.secret)) {
      for (let k = this.rng.int(2, 3); k > 0; k--) {
        const it = this.pickItem(this.lootDepth(Math.min(MAX_DEPTH, d + 2)))
        ;[it.x, it.y] = randomFloorInRoom(lv, this.rng, r)
        lv.items.push(it)
      }
      this.dropGold(...randomFloorInRoom(lv, this.rng, r))
    }
    if (WOLF || d >= MAX_DEPTH) return
    // Now and then someone from Eridu has come down and set up here (visitors.ts).
    if (d >= 2 && this.rng.chance(VISITOR_CHANCE)) {
      const kind = VISITOR_WEIGHTS[weightedIndex(this.rng, VISITOR_WEIGHTS.map(w => w[1]))][0]
      placeVisitor(this, kind)
    }
    // Very rarely, a tablet that was never meant for you.
    if (!this.town.nanni && !this.p.inv.some(i => i.id === 'nanni') && this.rng.chance(NANNI_CHANCE)) {
      const it = this.makeItem('nanni')
      ;[it.x, it.y] = this.randomFloor(lv)
      lv.items.push(it)
    }
  }

  private dropGold(x: number, y: number): void {
    const d = Math.max(1, this.scaleDepth)
    const g: Item = { id: 'gold', kind: 'gold', qty: this.rng.int(d * 8 + 5, d * 30 + 25), hit: 0, dmg: 0, ac: 0, charges: 0, x, y }
    this.lv.items.push(g)
  }

  /**
   * The depth a level's monsters are drawn for: in a later telling, at least TELLING.floor levels a
   * victory past 50 ft (a level then draws as that deeper one does, its usual spread of shallower
   * kinds included), and TELLING.deeper levels a victory deeper.
   */
  monsterDepth(depth: number): number {
    // The Kigal eases in (BELOW.start); the brutal way starts at its worst.
    if (depth > 0 && this.p?.below) return this.p.brutal ? MAX_DEPTH - 1 : Math.min(MAX_DEPTH - 1, BELOW.start - 1 + Math.ceil(this.p.below / 2))
    if (depth <= 0 || !this.telling) return depth
    return Math.min(MAX_DEPTH - 1, Math.max(depth + TELLING.deeper * this.telling, 1 + TELLING.floor * this.telling))
  }

  pickMonster(depth: number): MonsterDef | null {
    depth = this.monsterDepth(depth)
    const lo = Math.max(1, depth - 3)
    const hi = Math.min(MAX_DEPTH - 1, depth + (this.rng.chance(0.06) ? 1 : 0))
    const present = new Set(this.lv.monsters.map(m => m.def.id))
    const pool = MONSTERS.filter(m =>
      m.depth >= lo && m.depth <= hi && !m.flags?.includes('town') && !m.flags?.includes('boss') && !m.flags?.includes('illusion') && !m.flags?.includes('visitor') &&
      !(m.flags?.includes('unique') && (this.killedUniques.has(m.id) || present.has(m.id))))
    if (!pool.length) return null
    const weights = pool.map(m => (m.depth === depth ? 3 : 1) * (m.flags?.includes('unique') ? 0.6 : 1))
    return pool[weightedIndex(this.rng, weights)]
  }

  /**
   * Something lying in the dungeon at `depth`. Gear leans toward the depth it is found at (an old
   * starter piece turns up less the deeper you go), comes more often than it used to, and is more
   * often enchanted, by more the deeper it lies, now and then a great deal more: the dungeon is
   * where the best gear is (shops never sell a named piece; see town.ts).
   */
  pickItem(depth: number): Item {
    const pool = ITEMS.filter(i => i.freq > 0 && i.depth <= depth + 1)
    // Gear as a whole comes LOOT.gear times as often as its frequencies say; within it, each piece
    // fades by LOOT.lag for every level it lies below its own depth.
    const lean = (i: ItemDef) => i.freq * Math.pow(LOOT.lag, Math.max(0, depth - i.depth))
    const gear = pool.filter(isGearDef)
    const scale = (gear.reduce((a, i) => a + i.freq, 0) * LOOT.gear) / Math.max(1e-9, gear.reduce((a, i) => a + lean(i), 0))
    // A ladder (the healing potions) keeps its share of the finds, but its weaker rungs fade below
    // their fadeFrom, so Cure Light Wounds gives way to Serious and then Critical.
    const fade = (i: ItemDef) => i.freq * Math.pow(LOOT.lag, Math.max(0, depth - (i.fadeFrom ?? depth)))
    const rungs = pool.filter(i => i.ladder)
    const ladder = rungs.reduce((a, i) => a + i.freq, 0) / Math.max(1e-9, rungs.reduce((a, i) => a + fade(i), 0))
    const weight = (i: ItemDef) => (isGearDef(i) ? lean(i) * scale : i.ladder ? fade(i) * ladder : i.freq)
    const def = pool[weightedIndex(this.rng, pool.map(weight))]
    const qty = def.kind === 'ammo' ? this.rng.int(6, 16) : def.kind === 'food' || def.kind === 'potion' ? this.rng.int(1, 2) : 1
    const it = this.makeItem(def.id, qty)
    if (isGearDef(def) && def.kind !== 'light' && this.rng.chance(LOOT.enchant)) {
      // Bonuses climb with depth at both ends, so deeper pieces are never the weakest of their kind;
      // but no further than two levels past the piece's own (an old dagger rarely comes out +8).
      const e = Math.min(depth, def.depth + 2)
      const lo = Math.floor(e * LOOT.floor)
      let top = Math.max(lo + 1, 1 + Math.floor(e * LOOT.climb))
      // A great piece: the dice favor it twice over.
      if (this.rng.chance(LOOT.great)) top += 1 + Math.floor(e / 3)
      if (def.kind === 'armor') it.ac = this.rng.int(Math.max(1, lo), top)
      else {
        it.hit = this.rng.int(lo, top)
        it.dmg = this.rng.int(Math.max(1, lo), top)
      }
    }
    // The Kigal: gear found there carries half the level as a bonus.
    const below = this.p?.below ?? 0
    if (below > 1 && isGearDef(def) && def.kind !== 'light') {
      const bonus = Math.floor(below / 2) * (this.p?.brutal ? BRUTAL.gear : 1)
      if (def.kind === 'armor') it.ac += bonus
      else {
        it.hit += bonus
        it.dmg += bonus
      }
    }
    return it
  }

  spawn(def: MonsterDef, x: number, y: number, awake: boolean): Monster {
    const roll = this.rng.roll(def.hp)
    const below = this.depth > 0 ? this.p?.below ?? 0 : 0
    const scaled = (this.telling || below) && this.depth > 0 && !def.flags?.includes('illusion')
    const hp = Math.max(1, scaled ? Math.round(roll * (1 + TELLING.hp * this.telling) * (1 + BELOW.hp * below * this.climb)) : roll)
    const m: Monster = { uid: this.uid++, def, x, y, hp, mhp: hp, awake, energy: this.rng.next(), seenAt: -1, confused: 0 }
    this.lv.monsters.push(m)
    return m
  }

  monsterAt(x: number, y: number): Monster | undefined {
    return this.lv.monsters.find(m => m.x === x && m.y === y && m.hp > 0)
  }

  /** Only Eridu's scruffy dogs can be befriended; dungeon beasts and the other game keep their rules. */
  isTownDog(m: Monster): boolean { return !WOLF && this.depth === 0 && m.def.id === 'dog' }
  isTameDog(m: Monster): boolean { return this.isTownDog(m) && m.tamed === true }
  monsterGlyph(m: Monster): string { return this.isTameDog(m) ? 'd' : m.def.glyph }

  private tameDog(m: Monster): boolean {
    if (!this.isTownDog(m)) return false
    if (!m.tamed) {
      this.say('The scruffy little dog relaxes and wags its tail. You have made a friend.', C.good)
      this.emit({ t: 'spell', spell: 'New friend', x: m.x, y: m.y })
      m.energy = -1
    }
    m.tamed = true
    m.hp = m.mhp
    m.awake = true
    m.confused = 0
    delete m.held
    return true
  }

  /** A square in a room for a visitor: not the room you arrive in, never on stairs or an item. */
  visitorSpot(): [number, number] | null {
    const lv = this.lv
    const rooms = lv.rooms.filter(r => !(this.p.x >= r.x1 && this.p.x <= r.x2 && this.p.y >= r.y1 && this.p.y <= r.y2) && !r.secret)
    for (let k = 0; k < 30 && rooms.length; k++) {
      const [x, y] = randomFloorInRoom(lv, this.rng, this.rng.pick(rooms))
      if (tileAt(lv, x, y) === T.FLOOR && !this.monsterAt(x, y) && !lv.items.some(i => i.x === x && i.y === y)) return [x, y]
    }
    return null
  }

  freeNear(x: number, y: number, r: number): [number, number] | null {
    const spots: [number, number][] = []
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx
        const ny = y + dy
        if (tileAt(this.lv, nx, ny) === T.FLOOR && !this.monsterAt(nx, ny) && !this.encounterAt(nx, ny) && (nx !== this.p.x || ny !== this.p.y)) spots.push([nx, ny])
      }
    }
    return spots.length ? this.rng.pick(spots) : null
  }

  // ── Visibility ───────────────────────────────────────────────────────────────────────
  /** Sunlight follows a recent prayer; the existing prayer turn is enough to restore it. */
  sunlightTurns(): number {
    const prayedAt = this.p.prayedAt
    if (WOLF || this.p.god !== 'samas' || prayedAt === undefined || prayedAt < 0 || prayedAt > this.p.turns) return 0
    return Math.max(0, SAMAS_LIGHT_TURNS - (this.p.turns - prayedAt))
  }

  prayerWait(): number {
    return Math.max(0, (this.p.prayedAt ?? -PRAYER_COOLDOWN) + PRAYER_COOLDOWN - this.p.turns)
  }

  lightRadius(): number {
    const base = this.p.light ? (this.itemDef(this.p.light).radius ?? 1) : 1
    // The gods' gifts grow with your light; older gifts keep their extra squares too.
    const mood = WOLF ? band(BAND.light, this.moodLv()) : 0
    const bonus = (this.p.god === 'samas' ? 0.25 : 0) + (this.p.boons?.light ?? 0)
    return this.depth === 0 ? 30 : Math.max(this.sunlightTurns() ? SAMAS_LIGHT_RADIUS : 1, withBoon(base, bonus) + (this.p.lightBonus ?? 0) + mood)
  }

  updateFov(): void {
    const lv = this.lv
    if (this.visible.length !== lv.w * lv.h) this.visible = new Uint8Array(lv.w * lv.h)
    this.scrollView()
    const los = lineOfSight(lv, this.p.x, this.p.y, 24)
    const r = this.lightRadius()
    for (let y = 0; y < lv.h; y++) {
      for (let x = 0; x < lv.w; x++) {
        const i = idx(lv, x, y)
        const near = Math.max(Math.abs(x - this.p.x), Math.abs(y - this.p.y)) <= r
        const v = los[i] && (near || lv.lit[i]) ? 1 : 0
        this.visible[i] = v
        if (v) lv.seen[i] = 1
      }
    }
  }

  canSee(x: number, y: number): boolean {
    return inBounds(this.lv, x, y) && this.visible[idx(this.lv, x, y)] === 1
  }

  monsterVisible(m: Monster): boolean {
    if (this.canSee(m.x, m.y) || this.p.turns <= this.detectUntil) return true
    // Nanna-Suen's gift: monsters close by, even in the dark.
    return this.p.god === 'suen' && Math.max(Math.abs(m.x - this.p.x), Math.abs(m.y - this.p.y)) <= 3
  }

  private checkSightings(): void {
    const now = new Set<number>()
    for (const m of this.lv.monsters) {
      if (m.hp <= 0 || !this.canSee(m.x, m.y)) continue
      now.add(m.uid)
      // Becoming Even can reveal an observation missed on the first sighting.
      if (WOLF && this.moodLv() === 3 && !m.def.flags?.includes('illusion')) this.remember(`${moodText(m.def.name, 3)}: ${m.def.sight[0]}`)
      if (!this.visibleMons.has(m.uid) && !this.isTameDog(m) && !(this.depth === 0 && this.auto && this.auto.kind !== 'rest')) this.disturb()
      if (m.seenAt < 0) m.seenAt = this.p.turns
      if (!this.seenTypes.has(m.def.id)) {
        this.seenTypes.add(m.def.id)
        // A named foe announces itself: its line slams in as capitals and settles.
        const line = this.rng.pick(m.def.sight)
        if (m.def.flags?.includes('unique') || m.def.flags?.includes('boss')) this.styled(line, this.depth >= 7 ? C.eldritch : C.sys, 'Shout')
        else this.sys(line)
        if (m.def.flags?.includes('boss')) this.emit({ t: 'boss' })
        if (m.def.flags?.includes('boss')) this.emit({ t: 'cue', text: `${moodNow(m.def.name).split(',')[0]} is here`, tone: 'bad' })
      }
    }
    this.visibleMons = now
  }

  disturb(): void {
    this.auto = null
  }

  // ── Input ────────────────────────────────────────────────────────────────────────────
  key(k: string, shift = false, ctrl = false): void {
    if (k === 'scroll:up' || k === 'scroll:down') { this.menuScroll = Math.max(0, this.menuScroll + (k === 'scroll:up' ? -12 : 12)); return }
    if (this.mode === 'inv' && k.startsWith('#')) {
      const letter = k.slice(1)
      if (this.invAt(letter)) this.packChoice = this.packChoice === letter ? null : letter
      return
    }
    if ((this.mode === 'inv' || this.mode === 'info') && (k.startsWith('verb:') || k === 'about')) {
      const item = this.mode === 'info' ? this.infoItem : this.packChoice ? this.invAt(this.packChoice) : null
      if (!item) return
      if (k === 'about') return this.inspectItem(item)
      const verb = k.slice(5) as PackVerb
      if (packVerbs(item).some(v => v.verb === verb)) this.packCommand(item, verb)
      return
    }
    if (this.menuPages && ['inv', 'info', 'store', 'spells', 'guide', 'help', 'journal', 'lookinfo', 'encounter', 'more', 'note', 'lesson', 'history', 'dead', 'won', 'saves'].includes(this.mode) && (k === 'PageUp' || k === 'PageDown')) {
      const next = k === 'PageUp' ? this.menuPages.previous : this.menuPages.next
      if (next !== null) this.menuScroll = next
      return
    }
    if (this.menuPages && ['help', 'journal', 'lookinfo', 'encounter', 'more', 'note', 'lesson', 'history', 'dead', 'won'].includes(this.mode)) {
      if (k === 'Home' || k === 'End') { this.menuScroll = k === 'Home' ? 0 : Number.MAX_SAFE_INTEGER; return }
      if (k === 'ArrowUp' || k === 'ArrowDown') return this.key(k === 'ArrowUp' ? 'PageUp' : 'PageDown')
    }
    // A downloaded app shows the license as a page of the game: the title's link has no text file
    // to open there and come back from.
    if (k === 'title:license') { if (SHELL && !WOLF && this.mode === 'title') { this.menuScroll = 0; this.mode = 'note' } return }
    if (k === 'more:open' && ['play', 'dir', 'stairs'].includes(this.mode)) { this.auto = null; this.menuScroll = 0; this.mode = 'more'; return }
    if (k === 'descent-guide' || k === 'D' && this.mode === 'help') return this.openLesson(null, true)
    if (k === 'god:info') return this.openLesson('god')
    if (k === 'tip:read' && this.pendingTip) return this.openLesson(this.pendingTip)
    if (k === 'tip:skip' && this.pendingTip) {
      this.lessonTopic = this.pendingTip
      this.finishLesson()
      this.lessonTopic = null
      return
    }
    if ((k === 'learn:recall' || k === '?') && this.mode === 'info' && this.infoItem?.id === 'recall' && this.known.has('recall')) return this.openLesson('recall')
    if ((k === 'learn:spells' || k === '?') && this.mode === 'spells') return this.openLesson('spells')
    switch (this.mode) {
      case 'more': return this.keyMore(k)
      case 'note':
        // Naqbu's note is the license, read from the title; Selfawarewolf's is its first-visit note.
        if (!WOLF) { if (k === 'Enter' || k === 'Escape') this.mode = 'title'; return }
        if (k === 'note:calm') { this.prefs.calm = true; this.emit({ t: 'prefs' }) }
        if (['Enter', 'Escape', 'note:calm'].includes(k)) { this.mode = 'title'; this.emit({ t: 'note' }) }
        return
      case 'look': return this.keyLook(k)
      case 'lookinfo':
        if (['Escape', 'Enter', 'Backspace', 'look:back'].includes(k)) this.mode = 'look'
        return
      case 'lesson': return this.keyLesson(k)
      case 'saves':
        return this.keySaves(k)
      case 'title':
        if (k === 's' || k === 'S') {
          this.settingsPage = 0
          this.settingsBack = 'title'
          this.mode = 'settings'
          return
        }
        // Selfawarewolf's journal on L, and H and K too.
        if (WOLF && 'kKlLhH'.includes(k) && k.length === 1) return this.openJournal('title')
        if (['g', 'G', 'i', 'I', '/'].includes(k) && !WOLF) return this.openGuide('title')
        if (k === 'f' || k === 'F') {
          this.prefs.calm = !this.prefs.calm
          this.emit({ t: 'prefs' })
          return
        }
        if (k === 'v' || k === 'V') return this.openSaves()
        if (this.savedSummary) {
          if (k === 'c' || k === 'C' || k === 'Enter' || k === ' ') this.emit({ t: 'load' })
          else if (k === 'n' || k === 'N') this.askRetire()
          return
        }
        this.startCreation()
        return
      case 'name':
        return this.keyName(k)
      case 'intro':
        return this.keyIntro(k)
      case 'stairs':
        return this.keyStairs(k, shift, ctrl)
      case 'settings':
        return this.keySettings(k)
      case 'help':
        // Tab or the side arrows turn the page; any other key returns.
        if (k === 'Tab' || k === 'ArrowLeft' || k === 'ArrowRight') {
          this.helpPage = (this.helpPage + 1) % 2
          this.menuScroll = 0
          return
        }
        this.helpPage = 0
        this.mode = 'play'
        return
      case 'history':
        return this.keyHistory(k)
      case 'encounter':
        return this.keyEncounter(k)
      case 'journal':
        if (k === 'Escape') this.mode = this.journalBack
        return
      case 'inv':
        return this.keyInv(k)
      case 'spells':
        return this.keySpells(k)
      case 'info':
        return this.keyInfo(k)
      case 'store':
        return this.keyStore(k)
      case 'dir':
        return this.keyDir(k, shift, ctrl)
      case 'dead':
      case 'won':
        // Selfawarewolf's journal comes back to this screen, so the heir is still offered after a look.
        if (WOLF && (k === 'k' || k === 'K')) return this.openJournal(this.mode)
        if (Date.now() - this.deathAt <= 1200) return
        if (this.mode === 'won' && !WOLF && (k === 'g' || k === 'G')) return this.goOn()
        // After a death the next of the line steps out of the family home; Escape goes to the title.
        if (this.heirWaiting && k !== 'Escape') {
          // The first death tells what passes on (the intro's legacy page); later ones go straight on.
          if (this.meta.deaths === 1 && !WOLF) {
            this.introKind = 'legacy'
            this.introAll = false
            this.introStep = 0
            this.mode = 'intro'
            return
          }
          return this.newHeir()
        }
        this.mode = 'title'
        return
      case 'guide':
        return this.keyGuide(k)
      case 'play':
        return this.keyPlay(k, shift, ctrl)
    }
  }

  /**
   * Enter or the stairs key go; Escape stays. Anything else stays and does that instead, so a
   * vi-keys player's y or n still moves diagonally off the stairs.
   */
  private keyStairs(k: string, shift: boolean, ctrl: boolean): void {
    this.mode = 'play'
    if (k === 'Enter' || k === (this.stairsDir === 'down' ? '>' : '<')) return this.act(() => (this.stairsDir === 'down' ? this.descend() : this.ascend()))
    if (k === 'Escape') return
    this.keyPlay(k, shift, ctrl)
  }

  moreActions(): { key: string; label: string }[] {
    const on = (value: boolean) => value ? 'On' : 'Off'
    return [
      { key: '?', label: 'Help' }, { key: ';', label: 'Look' },
      ...(WOLF ? [{ key: 'J', label: 'Journal' }] : [{ key: '/', label: 'Item guide' }]),
      ...(!WOLF && this.p.god ? [{ key: 'god:info', label: 'Your god' }] : []),
      ...(this.lv.items.some(i => i.x === this.p.x && i.y === this.p.y && i.kind !== 'gold') ? [{ key: 'g', label: 'Pick up here' }] : []),
      ...(this.p.cls === 'asipu' ? [{ key: 'f', label: 'Fire' }] : []),
      { key: 'W', label: 'Equip ranged' },
      ...(this.meta.gods && this.p.god && this.p.turns >= (this.p.prayedAt ?? -PRAYER_COOLDOWN) + PRAYER_COOLDOWN ? [{ key: 'R', label: 'Rest' }] : []),
      { key: 'more:zoom:in', label: 'Zoom in' }, { key: 'more:zoom:out', label: 'Zoom out' },
      { key: 'more:pref:calm', label: `Reduced motion and effects: ${on(this.prefs.calm || this.reducedMotion)}` },
      { key: 'more:pref:cleanDisplay', label: `Clean display: ${on(!!this.prefs.cleanDisplay)}` },
      ...(!WOLF ? [{ key: 'more:pref:hints', label: `Tutorial hints: ${on(this.prefs.hints !== false)}` }] : []),
      { key: 'more:pref:cues', label: `Event labels: ${on(!!this.prefs.cues)}` },
      { key: 'more:settings', label: 'Settings' },
      { key: 'more:refresh', label: 'Refresh App' },
      ...(this.refreshNotice.startsWith('Could not save.') ? [{ key: 'more:export', label: 'Export game' }] : []),
      { key: 'more:save', label: 'Save and quit' },
    ]
  }

  private keyMore(k: string): void {
    if (k === 'Escape') { this.mode = 'play'; return }
    if (k.startsWith('more:pref:')) {
      const pref = k.slice(10)
      if (pref === 'hints') return this.setHints(this.prefs.hints === false)
      if (pref === 'calm' || pref === 'cleanDisplay' || pref === 'cues') {
        this.prefs[pref] = !this.prefs[pref]
        this.emit({ t: 'prefs' })
      }
      return
    }
    if (k === 'more:zoom:in' || k === 'more:zoom:out') { this.emit({ t: 'zoom', step: k.endsWith('in') ? -1 : 1 }); return }
    if (k === 'more:refresh') { this.emit({ t: 'refresh' }); return }
    if (k === 'more:export') { this.emit({ t: 'saves', op: 'export-live' }); return }
    if (k === 'more:settings') { this.settingsBack = 'more'; this.settingsPage = 0; this.mode = 'settings'; return }
    if (k === 'more:save') { this.mode = 'play'; this.key('x', false, true); return }
    if (!this.moreActions().some(a => a.key === k)) return
    this.mode = 'play'
    this.key(k)
  }

  /** `action` marks a line that does something once (export, load) rather than switching a setting. */
  settingsLines(): { key: string; label: string; value: string; note: string; toggle: () => void; action?: boolean }[] {
    const rule = this.inheritance
    const set = (r: Partial<Inheritance>) => (this.meta.inherit = { ...rule, ...r })
    const share = INHERIT_SHARES.includes(rule.share) ? rule.share : INHERIT_DEFAULT.share
    return [
      {
        key: '1', label: 'Heirs inherit bank gold', value: rule.gold ? 'On' : 'Off',
        note: 'Gold in the House of Egibi passes to your next character.',
        toggle: () => set({ gold: !rule.gold }),
      },
      {
        key: '2', label: 'Heirs inherit experience', value: share ? `${Math.round(share * 100)}%` : 'Off',
        note: 'Your next character starts with this share of your experience.',
        toggle: () => set({ share: INHERIT_SHARES[(INHERIT_SHARES.indexOf(share) + 1) % INHERIT_SHARES.length] }),
      },
      {
        key: '3', label: 'Reduced motion and effects', value: this.prefs.calm || this.reducedMotion ? 'On' : 'Off',
        note: 'Less motion and fewer effects. F does the same in play.',
        toggle: () => (this.prefs.calm = !this.prefs.calm),
      },
      {
        key: '4', label: 'Event labels', value: this.prefs.cues ? 'On' : 'Off',
        note: 'Short labels for level-ups, upgrades and danger. V in play.',
        toggle: () => (this.prefs.cues = !this.prefs.cues),
      },
      // The display settings sit together: reduced motion, event labels, clean display.
      { key: '5', label: 'Clean display', value: this.prefs.cleanDisplay ? 'On' : 'Off', note: 'Crisp, steady letters without the screen treatments.', toggle: () => (this.prefs.cleanDisplay = !this.prefs.cleanDisplay) },
      {
        key: '6', label: 'Gods and shrines', value: this.meta.gods ? 'On' : 'Off',
        note: 'A personal god and shrines. The name screen asks as well.',
        toggle: () => (this.meta.gods = !this.meta.gods),
      },
      {
        key: '7', label: 'Export game and character', value: '', action: true,
        note: 'Your saved run and family record in one file.',
        toggle: () => this.emit({ t: 'saves', op: 'export' }),
      },
      {
        key: '8', label: 'Load game and character', value: '', action: true,
        note: `Replaces the run and record ${SAVED_HERE} with a file's.`,
        toggle: () => this.emit({ t: 'saves', op: 'load' }),
      },
      ...(!WOLF ? [{ key: '9', label: 'Tutorial hints', value: this.prefs.hints === false ? 'Off' : 'On', note: 'Optional advice; the Descent guide stays in Help.', toggle: () => this.setHints(this.prefs.hints === false) }] : []),
      { key: 'R', label: 'Refresh App', value: '', action: true, note: SHELL ? 'Reload the game. Your saved run is kept.' : 'Reload the app with the latest available version.', toggle: () => this.emit({ t: 'refresh' }) },
      ...(PRIVACY_URL ? [{ key: 'P', label: 'Privacy policy', value: '', action: true, note: 'Opens the privacy page outside the game.', toggle: () => this.emit({ t: 'link', href: PRIVACY_URL }) }] : []),
    ]
  }

  /** Flips the concealed god mode (the hero keeps a mark of it, `godMode`, for as long as the run lasts). */
  toggleGod(): void {
    // A store's app has no testing mode: its keys and taps do nothing there.
    if (STORE_BUILD) return
    this.prefs.god = !this.prefs.god
    if (this.prefs.god && this.p) this.p.godMode = true
    this.say(this.prefs.god ? 'The gods are watching over you.' : 'The gods look away.', C.dim)
    this.emit({ t: 'cue', text: this.prefs.god ? 'God mode on' : 'God mode off', tone: 'good' })
    this.emit({ t: 'prefs' })
  }

  /** The ? screen's page (view.ts HELP_PAGES). */
  helpPage = 0

  /** The title key line's word under the mouse or keyboard focus (its key), drawn lit. */
  titleHover: string | null = null

  /** Taps on the Settings title: five within two and a half seconds flip god mode. */
  private godTaps: number[] = []

  tapSettingsTitle(): void {
    const now = Date.now()
    this.godTaps = [...this.godTaps.filter(t => now - t < 2500), now]
    if (this.godTaps.length >= 5) {
      this.godTaps = []
      this.toggleGod()
    }
  }

  private keySettings(k: string): void {
    if (k === 'settings:title') return this.tapSettingsTitle()
    if (k === 'G') return this.toggleGod()
    if (['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'].includes(k)) {
      const pages = Math.ceil(this.settingsLines().length / this.settingsPageSize)
      const step = k === 'ArrowLeft' || k === 'PageUp' ? -1 : 1
      this.settingsPage = (this.settingsPage + step + pages) % pages
      return
    }
    // Privacy policy answers to either case of its letter.
    const line = this.settingsLines().find(l => l.key === k || k === 'p' && l.key === 'P')
    if (line) {
      line.toggle()
      this.emit({ t: 'prefs' })
      return
    }
    if (['Escape', 'Enter', 'Backspace', 's', 'S'].includes(k)) this.mode = this.settingsBack
  }

  /** The item guide's section (GUIDE_TABS), how far its list is scrolled, and the screen it returns to. */
  guideTab = 0
  guideScroll = 0
  guideBack: Mode = 'title'

  openGuide(back: Mode, tab = this.guideTab): void {
    this.guideBack = back
    this.guideTab = tab
    this.guideScroll = 0
    this.menuScroll = 0
    this.menuPages = null
    this.mode = 'guide'
  }

  /** Tab, the side arrows or 1-8 pick a section; up and down (and the page keys) scroll; Escape goes back. */
  private keyGuide(k: string): void {
    const n = GUIDE_TABS.length
    const turn = (to: number) => {
      this.guideTab = (to + n) % n
      this.guideScroll = 0
      this.menuScroll = 0
      this.menuPages = null
    }
    if (k === 'Tab' || k === 'ArrowRight' || k === 'l') return turn(this.guideTab + 1)
    if (k === 'ArrowLeft' || k === 'h') return turn(this.guideTab - 1)
    if (/^[1-9]$/.test(k) && Number(k) <= n) return turn(Number(k) - 1)
    if (this.menuPages && ['ArrowDown', 'j', ' ', 'ArrowUp', 'k'].includes(k)) {
      return this.key(k === 'ArrowUp' || k === 'k' ? 'PageUp' : 'PageDown')
    }
    if (k === 'ArrowDown' || k === 'j') this.guideScroll++
    else if (k === 'ArrowUp' || k === 'k') this.guideScroll = Math.max(0, this.guideScroll - 1)
    else if (k === 'PageDown' || k === ' ') this.guideScroll += 10
    else if (k === 'PageUp') this.guideScroll = Math.max(0, this.guideScroll - 10)
    else if (['Escape', 'Enter', 'Backspace', 'q', 'i', 'I', '/'].includes(k)) this.mode = this.guideBack
  }

  /** The story page has shown every letter of its paragraph (a key before Next finishes the reveal). */
  introAll = false
  /** Which paragraph of the story the page shows: one at a time. */
  introStep = 0

  /** How many paragraphs the story has (view.ts introPage writes them): the god's only if you worship. */
  introPages(): number {
    return this.introKind === 'legacy' ? 5 : this.meta.gods && !WOLF ? 5 : 4
  }
  /** Which story page the intro screen shows: the descent before a first run, or the generations after a first death. */
  introKind: 'story' | 'legacy' = 'story'
  /** Set by the host on a portrait phone: the first hints speak of taps, not keys. */
  touchHints = false

  /**
   * The story before a new character goes down, a paragraph at a time. Enter, Space or the right
   * arrow shows the rest of the paragraph, then turns to the next, and on the last begins; the left
   * arrow (or Backspace) turns back; Tab skips to the descent; Esc goes back to the name screen.
   */
  private keyIntro(k: string): void {
    if (k === 'Escape') {
      this.mode = this.introKind === 'legacy' ? 'title' : 'name'
      return
    }
    if (k === 'ArrowLeft' || k === 'Backspace') {
      if (this.introStep > 0) {
        this.introStep--
        this.introAll = true
      }
      return
    }
    if (k !== 'Tab' && k !== 's' && k !== 'S') {
      if (k !== 'Enter' && k !== ' ' && k !== 'ArrowRight') {
        this.introAll = true
        return
      }
      if (!this.introAll) {
        this.introAll = true
        return
      }
      // The next paragraph arrives whole: the page turn is its transition (a morph, main.ts).
      if (this.introStep < this.introPages() - 1) {
        this.introStep++
        this.introAll = true
        return
      }
    }
    // After a first death: the heir steps out of the family home.
    if (this.introKind === 'legacy') {
      this.mode = 'dead'
      return this.newHeir()
    }
    this.newGame(this.nameBuf.trim())
    // Then Eridu, and what to do in it.
    this.styled('Welcome to Eridu, the first city. Buy what you need in its shops, then find the stairway down: >', C.gold, 'Typewriter')
    this.say(
      this.touchHints
        ? 'Tap the map to walk, or use the pad. Walk into a numbered door to shop. More lists every command.'
        : 'Move with the arrow keys, the number pad or hjkl. Walk into a numbered door to shop. ? lists every command.',
      C.dim,
    )
  }

  /** The pages of making a character, in order: class, gear, a god (optional), then the name. */
  nameSteps(): NameStep[] {
    return WOLF ? ['name'] : ['class', 'kit', 'god', 'name']
  }

  /** The page showing now. */
  get nameStepId(): NameStep {
    const steps = this.nameSteps()
    return steps[Math.max(0, Math.min(this.nameStep, steps.length - 1))]
  }

  /** New game: making a character starts on its first page. */
  startCreation(): void {
    this.nameStep = 0
    this.mode = 'name'
  }

  /** The choices a page offers, as ids: classes, gear pairs, or 'none' and the personal gods. */
  nameOptions(step: NameStep): string[] {
    if (step === 'class') return Object.keys(CLASSES)
    if (step === 'kit') return CLASSES[this.classChoice].kits.map((_, i) => String(i))
    if (step === 'god') return ['none', ...PERSONAL_GODS.map(g => g.id)]
    return []
  }

  /** The choice a page has now. */
  nameChoice(step: NameStep): string {
    if (step === 'class') return this.classChoice
    if (step === 'kit') return String(this.kitChoice)
    if (step === 'god') return this.meta.gods ? this.godChoice : 'none'
    return ''
  }

  /** Makes a choice on a page. Choosing a god turns on the Gods and shrines variant; No god turns it off. */
  chooseName(step: NameStep, id: string): void {
    if (step === 'class' && CLASSES[id as ClassId]) {
      this.classChoice = id as ClassId
      if (!CLASSES[this.classChoice].kits[this.kitChoice]) this.kitChoice = 0
    } else if (step === 'kit' && CLASSES[this.classChoice].kits[Number(id)]) this.kitChoice = Number(id)
    else if (step === 'god' && !WOLF) {
      const on = id !== 'none' && PERSONAL_GODS.some(g => g.id === id)
      if (on) this.godChoice = id
      if (!!this.meta.gods !== on || on) {
        this.meta.gods = on
        this.emit({ t: 'prefs' })
      }
    }
  }

  /** The dice beside the name: a name from the old records, never the one already there. */
  rollName(): void {
    const pool = HERO_NAMES.filter(n => n !== this.nameBuf)
    this.nameBuf = pool[Math.floor(Math.random() * pool.length)]
  }

  private keyName(k: string): void {
    const steps = this.nameSteps()
    const step = this.nameStepId
    if (k === 'name:focus') return
    if (k === 'name:roll') return this.rollName()
    if (k === 'name:next') k = 'Enter'
    if (k === 'name:back') k = 'Escape'
    for (const page of ['class', 'kit', 'god'] as const) {
      if (k.startsWith(`name:${page}:`)) return this.chooseName(page, k.slice(page.length + 6))
    }
    if (k === 'Escape') {
      if (this.nameStep > 0) this.nameStep--
      else this.mode = 'title'
      return
    }
    if (k === 'Enter') {
      if (this.nameStep < steps.length - 1) {
        this.nameStep++
        return
      }
      // Naqbu tells the story first (the intro screen); the other game goes straight in.
      if (WOLF) return this.newGame(this.nameBuf.trim())
      this.introAll = false
      this.introKind = 'story'
      this.introStep = 0
      this.mode = 'intro'
      return
    }
    // Typing a letter on any page goes to the name page and types it there, keeping the choices so far.
    if (step !== 'name' && k.length === 1 && /[A-Za-z]/.test(k)) {
      this.nameStep = steps.indexOf('name')
      if (this.nameBuf.length < 12) this.nameBuf += k
      return
    }
    if (step !== 'name') {
      // Arrows step through a page's choices; a digit picks one (0 is No god on the god page).
      const options = this.nameOptions(step)
      const at = Math.max(0, options.indexOf(this.nameChoice(step)))
      if (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'ArrowDown' || k === 'ArrowRight') {
        const by = k === 'ArrowUp' || k === 'ArrowLeft' ? -1 : 1
        this.chooseName(step, options[(at + by + options.length) % options.length])
      } else if (/^[0-9]$/.test(k)) {
        const i = step === 'god' ? Number(k) : Number(k) - 1
        if (options[i]) this.chooseName(step, options[i])
      }
      return
    }
    // The name page: typing from outside the native field (it handles its own keys).
    if (k === 'Backspace') this.nameBuf = this.nameBuf.slice(0, -1)
    else if (k.length === 1 && /[\w '-]/.test(k) && this.nameBuf.length < 12) this.nameBuf += k
  }

  private keyPlay(k: string, shift: boolean, ctrl: boolean): void {
    this.auto = null
    this.msgMark = this.msgs.length
    if (ctrl && (k === 's' || k === 'S')) {
      this.emit({ t: 'save' })
      this.say('Game saved.', C.ui)
      return
    }
    if (ctrl && (k === 'x' || k === 'X')) {
      this.emit({ t: 'save', quiet: true })
      this.mode = 'title'
      return
    }
    if (ctrl && (k === 'p' || k === 'P')) return this.openHistory()
    // J is the journal in this game, before vi's upper-case run command.
    if (WOLF && k === 'J') return this.openJournal('play')
    const dir = DIRS[k] ?? DIRS[k.toLowerCase()]
    if (dir && (k.length > 1 || /[1-9]/.test(k) || k === k.toLowerCase()) && !shift) return this.act(() => this.move(dir[0], dir[1]))
    if (dir && (shift || (k.length === 1 && k !== k.toLowerCase()))) {
      this.auto = { kind: 'run', dx: dir[0], dy: dir[1], tx: 0, ty: 0, steps: 0 }
      return
    }
    switch (k) {
      case '5': case 'Clear':
        return this.actHere()
      case ';': return this.openLook()
      case '.': case 's':
        if (this.enterShopHere()) return
        // Waiting a turn also searches the squares around you, thoroughly.
        this.searching = true
        return this.act(() => true)
      case 'p':
        return this.act(() => this.pray())
      case 'R':
        if (WOLF && this.moodLv() === 5) return this.say(MEDS_TEXT.wired, C.warn)
        // Rest stops at Hungry; eat before starting another one.
        if (!WOLF && this.p.food <= HUNGRY) return this.say('You are too hungry to rest. Eat something first.', C.warn, 'food')
        this.auto = { kind: 'rest', dx: 0, dy: 0, tx: 0, ty: 0, steps: 0, turns0: this.p.turns, food0: this.p.food }
        this.say(`You begin resting${this.restForecast()}`, C.dim)
        return
      case 'g': case ',':
        return this.act(() => this.pickup())
      case '>':
        return this.act(() => this.descend())
      case '<':
        return this.act(() => this.ascend())
      case 'i':
        return this.openInv('view')
      case 'q':
        return this.openInv('quaff')
      case 'r':
        return this.openInv('read')
      case 'w':
        return this.openInv('wield')
      case 'W':
        return this.openInv('ready')
      case 'E':
        return this.openInv('eat')
      case 'a': case 'z':
        // A wand already in the ranged slot is aimed from there.
        if (!this.invFiltered('aim').length && this.p.ranged?.kind === 'wand') return this.fire()
        return this.openInv('aim')
      case 'f':
        return this.fire()
      case 'v':
        return this.chooseFire()
      case 'c':
        return this.openSpells()
      case 'x':
        return this.openInv('use')
      case 'd':
        return this.openInv('drop')
      case '?':
        this.mode = 'help'
        return
      case 'M':
        return this.openHistory()
      case '/':
        if (!WOLF) this.openGuide('play')
        return
    }
  }

  /** What `5` (or a tap on yourself) does where you stand: take the stairs, pick up, or wait. */
  /**
   * What 5 does where you stand, first that applies: pick up, use a shrine, take the stairs; fire at
   * the nearest foe with a clear shot (below the town, with anything that can reach it: the ready
   * launcher or wand, else an aimed incantation or a wand from the pack, see quickShot); eat when you
   * are hungry and nothing hostile is in view; otherwise wait, which also searches around you.
   */
  hereAction(): 'shop' | 'descend' | 'ascend' | 'pickup' | 'shrine' | 'fire' | 'eat' | 'wait' {
    const t = tileAt(this.lv, this.p.x, this.p.y)
    if (t >= T.SHOP) return 'shop'
    if (this.lv.items.some(i => i.x === this.p.x && i.y === this.p.y && i.kind !== 'gold')) return 'pickup'
    if (t === T.SHRINE && this.shrineHere()) return 'shrine'
    if (t === T.DOWN) return 'descend'
    if (t === T.UP) return 'ascend'
    if (this.depth > 0 && (this.readyToFire() || this.quickShot())) {
      const foe = this.nearestTarget()
      if (foe && !foe.def.flags?.includes('friendly')) return 'fire'
    }
    if (this.p.food <= HUNGRY && this.p.inv.some(i => i.kind === 'food')) {
      const hostile = this.depth > 0 && this.lv.monsters.some(m => m.hp > 0 && this.monsterVisible(m) && !m.def.flags?.includes('friendly'))
      if (!hostile) return 'eat'
    }
    return 'wait'
  }

  enterShopHere(): boolean {
    const tile = tileAt(this.lv, this.p.x, this.p.y)
    if (tile < T.SHOP) return false
    this.storeN = buildingAt(this.town, tile - T.SHOP).n
    this.storeSell = false
    this.auto = null
    this.mode = 'store'
    this.refreshHomeTip(this.storeN === HOME.n)
    return true
  }

  actHere(): void {
    if (this.enterShopHere()) return
    const what = this.hereAction()
    if (what === 'pickup') return this.act(() => this.pickup())
    if (what === 'descend') return this.act(() => this.descend())
    if (what === 'ascend') return this.act(() => this.ascend())
    if (what === 'shrine') return this.act(() => this.offerAtShrine())
    if (what === 'fire') {
      // As f then f: the ready launcher or wand, at the nearest foe along the true line; with
      // nothing ready, an incantation or a wand from the pack, aimed the same way.
      const quick = this.readyToFire() ? null : this.quickShot()
      if (!quick) this.fire()
      else {
        if ('spell' in quick) this.pendingSpell = quick.spell
        else this.pendingWand = quick.wand
        this.mode = 'dir'
      }
      if ((this.mode as string) === 'dir') this.key('f')
      return
    }
    if (what === 'eat') {
      const food = this.p.inv.find(i => i.kind === 'food')!
      return this.act(() => this.useItem(food))
    }
    this.searching = true
    this.act(() => true)
  }

  // ── Gods and shrines (an optional variant; see data/gods.ts) ───────────────────────────
  shrineHere(): { x: number; y: number; god: string; used: boolean } | undefined {
    return this.lv.shrines?.find(s => s.x === this.p.x && s.y === this.p.y && !s.used)
  }

  /** p: ask your personal god for help, once in a long while. */
  pray(): boolean {
    const p = this.p
    const god = PERSONAL_GODS.find(g => g.id === p.god)
    if (!god) {
      this.say('You have no personal god to pray to. (Settings: Gods and shrines.)', C.dim)
      return false
    }
    const wait = this.prayerWait()
    if (wait > 0) {
      this.say(`${god.name} is silent. Ask again in ${wait} turns.`, C.dim)
      return false
    }
    if (god.id === 'nidaba' && this.packFull() && !p.inv.some(it => it.id === 'ration')) {
      this.say('Make room in your pack for Nidaba\'s rations, then pray again.', C.dim)
      return false
    }
    p.prayedAt = p.turns
    const inView = () => this.lv.monsters.filter(m => m.hp > 0 && this.monsterVisible(m) && !m.def.flags?.includes('town'))
    switch (god.id) {
      case 'samas':
        this.magicMap(SAMAS_MAP_RADIUS)
        this.applyEffect('light')
        // More on the dead: ghosts, wraiths, the vampiric dead and the walking corpses (by their letters).
        for (const m of inView()) this.damageMonster(m, Math.ceil(m.mhp * ('GWVz'.includes(m.def.glyph) && !m.def.flags?.includes('illusion') ? 0.4 : 0.2)))
        this.say(`Šamaš reveals halls within ${SAMAS_MAP_RADIUS} squares. Sunlight reaches at least ${SAMAS_LIGHT_RADIUS} squares for ${SAMAS_LIGHT_TURNS} turns; pray again in ${PRAYER_COOLDOWN} turns.`, C.good)
        break
      case 'suen':
        this.magicMap(20)
        this.say('Nanna-Suen rises over the halls and shows you their shape.', C.good)
        break
      case 'istar':
        p.furyUntil = p.turns + 20
        this.say('Ištar fills you with battle fury.', C.good)
        break
      case 'gula':
        p.hp = Math.min(p.mhp, p.hp + Math.ceil(p.mhp * 0.5))
        p.fx.poison = 0
        this.say('Gula lays her hands on you. Your pain eases.', C.good)
        break
      case 'nabu':
        for (const it of p.inv) if (it.kind === 'potion' || it.kind === 'scroll') this.known.add(it.id)
        this.say('Nabû reads your pack to you, item by item.', C.good)
        break
      case 'nergal':
        for (const m of inView()) this.damageMonster(m, Math.ceil(m.mhp * 0.2))
        this.say('Nergal sends plague among your enemies.', C.good)
        break
      case 'nidaba':
        this.addToInv(this.makeItem('ration', 2))
        this.say('Nidaba fills your sack with bread.', C.good)
        break
      case 'ninurta':
        p.sarur = 3
        this.say('Šarur, the mace of Ninurta, guides your arm.', C.good)
        break
    }
    this.emit({ t: 'cue', text: god.name, tone: 'good' })
    return true
  }

  /** 5 (or a tap on yourself) at a shrine: an offering of gold for that god's boon. */
  offerAtShrine(): boolean {
    const shrine = this.shrineHere()
    const god = shrine && SHRINE_GODS.find(g => g.id === shrine.god)
    if (!shrine || !god) return false
    const p = this.p
    const cost = shrineCost(this.scaleDepth)
    if (p.gold < cost) {
      this.say(`${god.name} asks an offering of ${cost} gold. You have ${p.gold}.`, C.dim)
      return false
    }
    // A god who could do nothing for you now takes nothing: the shrine says why and keeps the gold.
    const ammoDef = p.ranged && p.ranged.kind === 'launcher' ? ITEMS.find(d => d.kind === 'ammo' && d.ammo === this.itemDef(p.ranged!).ammo) : undefined
    const ammoId = ammoDef?.id ?? 'ironshot'
    const wont: Record<string, string | false> = {
      girra: !p.weapon && 'Girra would warm a weapon, and you wield none.',
      zababa: !p.weapon && 'Zababa would bless a weapon, and you wield none.',
      ningiszida: !p.armor && 'Ningišzida would bless armor, and you wear none.',
      nuska: (p.boons?.light ?? 0) >= 0.5 && 'Nuska\'s lamp already burns as bright for you as it can.',
      iskur: ![...p.inv, ...(p.ranged ? [p.ranged] : [])].some(it => it.kind === 'wand') && 'Iškur would charge a wand, and you carry none.',
      gestinanna: !p.inv.some(it => (it.kind === 'potion' || it.kind === 'scroll') && !this.known.has(it.id)) && 'Geštinanna has nothing to tell you: you know all you carry.',
      pabilsag: this.packFull() && !p.inv.some(it => it.id === ammoId) && 'Your pack has no room for Pabilsag\'s arrows.',
    }
    if (wont[god.id]) {
      this.say(wont[god.id] as string, C.dim)
      return false
    }
    p.gold -= cost
    shrine.used = true
    this.bestow(god, ammoId)
    this.say(`You leave ${cost} gold at the shrine of ${god.name}. ${god.boon}`, C.good)
    this.emit({ t: 'cue', text: god.name, tone: 'good' })
    this.sound('magic')
    return true
  }

  /** A shrine god's boon, by offering or by omen. */
  private bestow(god: ShrineGod, ammoId: string): void {
    const p = this.p
    const grant = (kind: keyof NonNullable<Player['boons']>, amount: number) => {
      const boons = (p.boons ??= {})
      boons[kind] = Math.round(((boons[kind] ?? 0) + amount) * 100) / 100
    }
    switch (god.id) {
      case 'an': {
        const before = p.mhp
        p.baseMhp ??= before
        grant('health', 0.2)
        p.mhp = withBoon(p.baseMhp, p.boons!.health!)
        p.hp += p.mhp - before
        break
      }
      case 'enlil': p.fx.haste = Math.max(p.fx.haste, 40); break
      case 'ereskigal': p.ward = true; break
      case 'girra': grant('damage', 0.1); break
      case 'nuska': grant('light', 0.25); this.updateFov(); break
      case 'papsukkal': this.magicMap(25); for (const [x, y] of this.lv.down) this.lv.seen[idx(this.lv, x, y)] = 1; break
      case 'zababa': grant('accuracy', 0.1); grant('damage', 0.1); break
      case 'iskur':
        for (const it of [...p.inv, ...(p.ranged ? [p.ranged] : [])]) {
          if (it.kind === 'wand') it.charges += Math.max(1, Math.ceil((this.itemDef(it).charges?.[1] ?? 1) * 0.5))
        }
        break
      case 'ninazu': p.hp = p.mhp; p.fx.poison = 0; p.fx.confused = 0; break
      case 'gestinanna': for (const it of p.inv) this.known.add(it.id); break
      case 'pabilsag':
        this.addToInv(this.makeItem(ammoId, 20))
        break
      case 'ningiszida': grant('armor', 0.1); break
    }
  }

  /** A shrine's omen, cast when the shrine is placed: this level's strongest creature, or a count. */
  private castOmen(): Omen {
    const d = Math.max(1, this.lv.depth)
    const skip = ['friendly', 'visitor', 'unique', 'boss', 'illusion', 'town']
    const foes = this.lv.monsters.filter(m => !m.def.flags?.some(f => skip.includes(f)))
    if (foes.length && this.rng.chance(0.5)) {
      const top = foes.reduce((a, b) => (b.def.xp > a.def.xp ? b : a))
      return { kind: 'one', def: top.def.id, need: 1, got: 0 }
    }
    return { kind: 'many', need: Math.min(8, 3 + Math.floor(d / 2)), got: 0 }
  }

  /** The omen in words: "Omen: if the clay giant of this level falls by your hand, Ningišzida will harden your armor." */
  omenText(shrine: NonNullable<Level['shrines']>[number]): string | null {
    const o = shrine.omen
    const god = SHRINE_GODS.find(g => g.id === shrine.god)
    if (!o || !god || shrine.used) return null
    const what = o.kind === 'one' ? `the ${MONSTER_BY_ID.get(o.def ?? '')?.name ?? 'great one'} of this level falls` : `${o.need} of the living things of this level fall`
    const sofar = o.kind === 'many' && o.got > 0 ? ` (${o.got} so far)` : ''
    return `Omen: if ${what} by your hand, ${god.name} will ${OMEN_PROMISE[god.id] ?? 'favor you'}${sofar}.`
  }

  /** A kill on a level with an omen counts toward it; fulfilled, the god grants the boon without an offering. */
  private omenKill(m: Monster): void {
    const shrine = this.lv.shrines?.[0]
    const o = shrine?.omen
    if (!shrine || !o || shrine.used || m.def.flags?.includes('illusion') || m.def.flags?.includes('friendly')) return
    if (o.kind === 'one' && m.def.id !== o.def) return
    o.got++
    if (o.got < o.need) return
    const god = SHRINE_GODS.find(g => g.id === shrine.god)
    if (!god) return
    shrine.used = true
    const p = this.p
    const ammoDef = p.ranged && p.ranged.kind === 'launcher' ? ITEMS.find(x => x.kind === 'ammo' && x.ammo === this.itemDef(p.ranged!).ammo) : undefined
    // A god who could do nothing for you fills the bowl with the offering's worth instead.
    const idle = (god.id === 'girra' || god.id === 'zababa') && !p.weapon || god.id === 'ningiszida' && !p.armor ||
      god.id === 'iskur' && ![...p.inv, ...(p.ranged ? [p.ranged] : [])].some(it => it.kind === 'wand') ||
      god.id === 'nuska' && (p.boons?.light ?? 0) >= 0.5 ||
      god.id === 'gestinanna' && !p.inv.some(it => (it.kind === 'potion' || it.kind === 'scroll') && !this.known.has(it.id))
    this.styled(`The omen is fulfilled: ${god.name} keeps the promise.`, C.good, 'Stamped seal')
    if (idle) {
      const gift = shrineCost(this.scaleDepth)
      p.gold += gift
      this.say(`${god.name} has nothing for you now; the shrine's bowl holds ${gift} gold instead.`, C.gold)
    } else {
      this.bestow(god, ammoDef?.id ?? 'ironshot')
      this.say(god.boon, C.good)
    }
    this.emit({ t: 'cue', text: god.name, tone: 'good' })
    this.sound('magic')
  }

  /** Runs a player action and, if it consumed a turn, advances the world. */
  act(fn: () => boolean): void {
    if (this.mode !== 'play' || this.p.hp <= 0) return
    this.stairsAsk = null
    const tookTurn = fn()
    const mode = this.mode as Mode
    if (tookTurn && mode !== 'dead' && mode !== 'won') this.endTurn()
    const ask = this.stairsAsk
    this.stairsAsk = null
    if (ask && this.mode === 'play' && this.p.hp > 0 && tileAt(this.lv, this.p.x, this.p.y) === (ask === 'down' ? T.DOWN : T.UP)) {
      this.stairsDir = ask
      this.mode = 'stairs'
    }
  }

  /** Stairs to ask about once the current action's turn has passed. */
  private stairsAsk: 'down' | 'up' | null = null

  click(col: number, row: number): void {
    if (this.mode === 'play' && this.tutorialVisible && this.pendingTip) {
      const tip = this.menuTaps?.find(t => (t.key === 'tip:read' || t.key === 'tip:skip') && t.row === row && t.x0 !== undefined && t.x1 !== undefined && col >= t.x0 && col < t.x1)
      if (tip) return this.key(tip.key)
    }
    if (this.mode === 'look' && !this.menuTaps?.some(t => t.row === row && (t.x0 === undefined || col >= t.x0) && (t.x1 === undefined || col < t.x1))) {
      if (col >= MAP_X && col < MAP_X + MAP_W && row >= MAP_Y && row < MAP_Y + MAP_H) this.lookAt(col - MAP_X + this.viewX, row - MAP_Y + this.viewY)
      return
    }
    // Menu taps act on the same bounded cells that draw the control.
    if (this.menuTaps && !['play', 'dir', 'stairs'].includes(this.mode)) {
      const hit = this.menuTaps.find(t => t.row === row && (t.x0 === undefined || col >= t.x0) && (t.x1 === undefined || col < t.x1))
      if (!hit) return
      // A pack item is chosen first; its actions appear below. A second tap lets it go.
      if (hit.key === 'scroll:up' || hit.key === 'scroll:down') {
        this.menuScroll = Math.max(0, this.menuScroll + (hit.key === 'scroll:up' ? -1 : 1) * 12)
        return
      }
      if (hit.key.startsWith('#')) {
        const letter = hit.key.slice(1)
        this.packChoice = this.packChoice === letter ? null : letter
        return
      }
      return this.key(hit.key)
    }
    // The wide item guide: a click on a section's name opens it.
    if (this.mode === 'guide') {
      const span = row === GUIDE_TABS_ROW ? guideTabSpans().find(s => col >= s.x0 && col < s.x1) : undefined
      if (span) this.key(String(span.tab + 1))
      return
    }
    if (this.mode === 'settings') {
      if (row === this.settingsTitleRow) return this.tapSettingsTitle()
      // The narrow layout's lines, where it drew them.
      if (this.settingsTaps) {
        const hit = this.settingsTaps.find(t => t.row === row)
        if (hit) this.key(hit.key)
        return
      }
      // A line's own row first: the save actions sit on adjacent rows with no note under them.
      let i = SETTINGS_ROWS.indexOf(row)
      if (i < 0) i = SETTINGS_ROWS.findIndex(r => row === r + 1)
      return this.key(i >= 0 ? String(i + 1) : 'Escape')
    }
    if (this.mode === 'stairs') {
      // The prompt on the message rows: its two choices; a tap on yourself also goes.
      const prompt = stairsPrompt(this)
      const onPrompt = (MSG_ROWS as readonly number[]).includes(row)
      if (onPrompt && col >= prompt.yes[0] && col < prompt.yes[1]) return this.key('Enter')
      if (onPrompt && col >= prompt.no[0] && col < prompt.no[1]) return this.key('Escape')
      if (col === this.cellX(this.p.x) && row === this.cellY(this.p.y)) return this.key('Enter')
      this.mode = 'play'
    }
    if (this.mode === 'title' && this.savedSummary && row === TITLE_CHOICE.row) {
      // With a run saved, the line offers two things: the left half continues, the right starts anew.
      const x0 = Math.floor((80 - TITLE_CHOICE.text.length) / 2)
      const split = x0 + TITLE_CHOICE.text.indexOf('[ N ]') - 3
      return this.key(col < split ? 'c' : 'n')
    }
    if (this.mode === 'title' && row === TITLE_KEYS_ROW) {
      const hit = titleKeys().spans.find(s => col >= s.x0 && col < s.x1)
      if (hit) return this.key(hit.key)
    }
    if (this.mode === 'title' || this.mode === 'help') return this.key('Enter')
    if (this.mode === 'dead' || this.mode === 'won') return this.key('Enter')
    // The intro: a click shows every line, a second begins.
    if (this.mode === 'intro') return this.key('Enter')
    // The native character form owns its choices and Begin; background taps do nothing.
    if (this.mode === 'name') return
    if (this.mode === 'spells') {
      const i = row - SPELLS_TOP
      const known = this.knownSpells()
      return this.key(i >= 0 && i < known.length && col >= INV_X - 6 ? String.fromCharCode(97 + i) : 'Escape')
    }
    // Overlays: a tapped row acts on what is drawn there (invLayout and buildingMenu feed both
    // the renderer and this); a tap anywhere else closes. Items and shops work without keys.
    if (this.mode === 'inv') {
      const lay = this.invLayout()
      if (lay.tabs && row === INV_TOP && col >= INV_X) {
        const hit = this.invTabStrip().find(t => col >= t.x - 1 && col <= t.x + t.label.length)
        if (hit) this.invTab = hit.tab
        return
      }
      if (col >= INV_X && row === lay.footer) return this.key('?')
      const action = lay.actions[row - lay.first - Math.max(lay.items.length, 1)]
      if (col >= INV_X && action) return this.key(action.key)
      const it = col >= INV_X && row >= lay.first ? lay.items[row - lay.first] : undefined
      if (it) return this.key(this.invLetter(it))
      return this.key(this.invInspect ? '?' : 'Escape')
    }
    if (this.mode === 'info') {
      const hit = this.infoTaps.find(t => t.row === row && col >= t.x0 && col < t.x1)
      this.key(hit?.key ?? 'Escape')
      return
    }
    if (this.mode === 'store') {
      if (col < MENU_BOX.x || row < MENU_BOX.y || row >= MENU_BOX.y + MENU_BOX.h) return this.key('Escape')
      const menu = buildingMenu(this)
      if (menu.tabs && row === MENU_TABS_ROW) return this.key('Tab')
      const line = menu.lines[row - MENU_LINES_TOP]
      return line?.key ? this.key(line.key) : undefined
    }
    if (this.mode === 'dir') {
      const dx = Math.sign(col - this.cellX(this.p.x))
      const dy = Math.sign(row - this.cellY(this.p.y))
      const dir = Object.keys(DIRS).find(k => DIRS[k][0] === dx && DIRS[k][1] === dy)
      return this.key(dir ?? 'Escape')
    }
    if (this.mode !== 'play') return
    this.msgMark = this.msgs.length
    // The side panel's quick list: a click uses the item (or opens the pack from its "more" line).
    if (col < MAP_X - 1) {
      const side = this.sidePanel()
      // A loadout row opens the pack on its Gear tab, to switch what you wear or wield.
      if (row >= side.gearAt && row < side.gearAt + 4) {
        if (row === side.gearAt + 3) return this.key('W')
        this.key('i')
        if ((this.mode as string) === 'inv') this.invTab = 'gear'
        return
      }
      const i = row - side.packAt - 1
      if (i >= 0 && i < side.pack.length) return this.usePanelItem(side.pack[i])
      if (side.more && i === side.pack.length) return this.key('i')
      return
    }
    // Only the map area travels: a click on the messages, the side panel or the status line does not.
    if (col < MAP_X || row < MAP_Y || row >= MAP_Y + MAP_H) return
    const x = col - MAP_X + this.viewX
    const y = row - MAP_Y + this.viewY
    if (!inBounds(this.lv, x, y)) return
    const dx = x - this.p.x
    const dy = y - this.p.y
    if (!dx && !dy) return this.actHere()
    if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) return this.act(() => this.move(dx, dy))
    if (!this.lv.seen[idx(this.lv, x, y)]) return
    this.auto = { kind: 'travel', dx: 0, dy: 0, tx: x, ty: y, steps: 0 }
  }

  // ── Autopilot: running, traveling, resting ──────────────────────────────────────────
  /**
   * What a rest begun now may take, said as it starts: the turns to heal and the food that time
   * and healing eat, by the rules passTurn heals by. Poison keeps it from being worked out.
   */
  private restForecast(): string {
    const p = this.p
    const hp = Math.max(0, p.mhp - p.hp)
    const sp = Math.max(0, (p.msp ?? 0) - (p.sp ?? 0))
    if (WOLF || p.fx.poison > 0 || (!hp && !sp)) return '.'
    const period = Math.max(2, 18 - p.lvl)
    const healing = Math.ceil(hp / Math.max(1, Math.floor(p.mhp / 60))) * period - Math.min(this.regen, period)
    const hpTurns = hp ? Math.ceil(Math.max(1, healing) / (p.god === 'gula' ? 2 : 1)) : 0
    const spTurns = sp ? Math.max(1, sp * Math.max(2, 9 - Math.floor(p.lvl / 2)) - this.spRegen) : 0
    const turns = Math.max(hpTurns, spTurns)
    const food = turns * (p.fx.haste > 0 ? 2 : 1) + Math.round((hp * MEAL * REGEN_MEALS.hp) / p.mhp) + (sp ? Math.round((sp * MEAL * REGEN_MEALS.sp) / (p.msp ?? 1)) : 0)
    if (p.food - food <= HUNGRY) return '. Hunger will stop it before you are whole.'
    return `: about ${Math.max(5, Math.round(turns / 5) * 5)} turns and ${mealWords(food)}, unless disturbed.`
  }

  autoStep(restTurns = 8): void {
    const a = this.auto
    if (!a || this.mode !== 'play') {
      this.auto = null
      return
    }
    a.steps++
    if (a.steps > 400) return this.disturb()
    if (a.kind === 'rest') {
      // What the rest took: its turns, and the food that time and healing ate.
      const took = () => (WOLF || a.turns0 === undefined ? '' : ` after ${this.p.turns - a.turns0} turns; it cost ${mealWords(Math.max(0, (a.food0 ?? this.p.food) - this.p.food))}`)
      for (let i = 0; i < restTurns && this.auto; i++) {
        if (!WOLF && this.p.food <= HUNGRY) {
          this.say(`You stop resting${took()}.`, C.warn)
          return this.disturb()
        }
        if (this.p.hp >= this.p.mhp && (this.p.sp ?? 0) >= (this.p.msp ?? 0) && !this.p.fx.poison && !this.p.fx.confused) {
          this.say(`You feel rested${took()}.`, C.dim)
          return this.disturb()
        }
        const hp = this.p.hp
        this.searching = true
        this.act(() => true)
        if (this.p.hp < hp) this.disturb()
        // Getting hungry ends a rest, so you can eat and rest again.
        else if (!WOLF && this.p.food <= HUNGRY) {
          this.say(`You stop resting${took()}.`, C.warn)
          return this.disturb()
        }
      }
      return
    }
    if (a.kind === 'travel') {
      if (this.p.x === a.tx && this.p.y === a.ty) return this.disturb()
      const target = tileAt(this.lv, a.tx, a.ty)
      if (!isPassable(target) && target !== T.DOOR) return this.disturb()
      const blocked = new Set(this.lv.monsters
        .filter(m => m.hp > 0 && !this.isTameDog(m) && this.monsterVisible(m))
        .map(m => idx(this.lv, m.x, m.y)))
      const dist = distanceMap(this.lv, a.tx, a.ty, (x, y) => {
        // A shop is a destination, never a shortcut. Its door also has to let us leave.
        if (x === this.p.x && y === this.p.y) return true
        return (tileAt(this.lv, x, y) < T.SHOP || (x === a.tx && y === a.ty)) && !blocked.has(idx(this.lv, x, y)) && (!this.encounterAt(x, y) || (x === a.tx && y === a.ty))
      })
      let best: [number, number] | null = null
      let bestD = dist[idx(this.lv, this.p.x, this.p.y)]
      if (bestD < 0) return this.disturb()
      // Many steps are equally short on a grid. Take the one that stays closest to the straight
      // line toward the target, so the walk interleaves straight and diagonal steps like a drawn
      // line instead of going all diagonal, then all straight.
      if (a.ox === undefined || a.oy === undefined) {
        a.ox = this.p.x
        a.oy = this.p.y
      }
      const lx = a.tx - a.ox
      const ly = a.ty - a.oy
      const len = Math.hypot(lx, ly) || 1
      const offLine = (x: number, y: number) => Math.abs(lx * (y - a.oy!) - ly * (x - a.ox!)) / len
      let bestOff = Infinity
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = this.p.x + dx
          const ny = this.p.y + dy
          if (!inBounds(this.lv, nx, ny)) continue
          const occupant = this.monsterAt(nx, ny)
          if (occupant && !this.isTameDog(occupant)) continue
          const d = dist[idx(this.lv, nx, ny)]
          const off = offLine(nx, ny) + Math.hypot(a.tx - nx, a.ty - ny) * 1e-3
          if (d >= 0 && (d < bestD || (d === bestD && best && off < bestOff))) {
            bestD = d
            bestOff = off
            best = [dx, dy]
          }
        }
      }
      if (!best) return this.disturb()
      // A detour (around a pillar, through a door) starts a new straight leg from here.
      if (bestOff > 1.5) {
        a.ox = this.p.x + best[0]
        a.oy = this.p.y + best[1]
      }
      const [dx, dy] = best
      this.act(() => this.move(dx, dy))
      return
    }
    // Run: straight in rooms, following single-path corridors.
    const lv = this.lv
    const here = idx(lv, this.p.x, this.p.y)
    let { dx, dy } = a
    const open = (x: number, y: number) => {
      const occupant = this.monsterAt(x, y)
      return isPassable(tileAt(lv, x, y)) && !this.encounterAt(x, y) && (!occupant || this.isTameDog(occupant))
    }
    if (lv.room[here] < 0 && dx !== 0 && dy === 0 || lv.room[here] < 0 && dy !== 0 && dx === 0) {
      const sides = [[dy, dx], [-dy, -dx]].filter(([sx, sy]) => open(this.p.x + sx, this.p.y + sy))
      const ahead = open(this.p.x + dx, this.p.y + dy)
      if (a.steps > 1 && ahead && sides.length) return this.disturb()
      if (!ahead) {
        if (sides.length !== 1) return this.disturb()
        ;[dx, dy] = sides[0]
        a.dx = dx
        a.dy = dy
      }
    }
    const nx = this.p.x + dx
    const ny = this.p.y + dy
    if (!open(nx, ny)) return this.disturb()
    const beforeRoom = lv.room[here]
    this.act(() => this.move(dx, dy))
    if (!this.auto) return
    const now = idx(lv, this.p.x, this.p.y)
    const t = tileAt(lv, this.p.x, this.p.y)
    if (lv.room[now] !== beforeRoom || t !== T.FLOOR || lv.items.some(i => i.x === this.p.x && i.y === this.p.y)) return this.disturb()
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const nt = tileAt(lv, this.p.x + ox, this.p.y + oy)
      if (this.encounterAt(this.p.x + ox, this.p.y + oy) || nt === T.DOOR || nt === T.OPEN || nt === T.DOWN || nt === T.UP || nt >= T.SHOP) return this.disturb()
    }
  }

  // ── Player actions (return true when a turn passes) ──────────────────────────────────
  move(dx: number, dy: number): boolean {
    const p = this.p
    if (p.fx.confused > 0 && this.rng.chance(0.4)) {
      dx = this.rng.int(-1, 1)
      dy = this.rng.int(-1, 1)
      if (!dx && !dy) dx = 1
      this.say('You are confused.', C.warn)
    }
    const nx = p.x + dx
    const ny = p.y + dy
    const encounter = this.encounterAt(nx, ny)
    if (encounter) {
      this.menuScroll = 0
      this.encounterId = encounter.id
      this.encounterReply = null
      this.disturb()
      this.mode = 'encounter'
      return false
    }
    const m = this.monsterAt(nx, ny)
    if (m && !this.isTameDog(m)) return this.tameDog(m) ? true : m.def.flags?.includes('friendly') ? this.thank(m) : this.attack(m)
    const t = tileAt(this.lv, nx, ny)
    if (t === T.DOOR) {
      this.lv.tiles[idx(this.lv, nx, ny)] = T.OPEN
      this.say('You open the door.', C.dim)
      this.sound('door')
      return true
    }
    if (t === T.SECRET) {
      // Walking into one finds it for certain: the stone gives under your hand.
      this.revealSecret(nx, ny, 'The wall gives under your hand. A secret door!')
      this.sound('door')
      return true
    }
    if (t === T.LAVA) {
      this.say(WOLF ? 'The water is too deep to cross here.' : 'The lava hisses. That would be unwise.', C.warn)
      return false
    }
    if (!isPassable(t)) {
      if (this.auto) this.disturb()
      else this.say(t === T.PERM && this.depth === 0 ? 'The town wall is too high to climb.' : 'There is a wall in the way.', C.dim)
      this.sound('bump')
      return false
    }
    if (m) {
      // Nudge a friend ahead; in a tight corner it can step into the square we leave.
      const safe = (x: number, y: number) => {
        const tile = tileAt(this.lv, x, y)
        return (tile === T.FLOOR || tile === T.OPEN) && !this.monsterAt(x, y) && !this.encounterAt(x, y)
      }
      const ahead: [number, number] = [nx + dx, ny + dy]
      const back: [number, number] = [p.x, p.y]
      const aside = NEIGHBORS.map(([ox, oy]): [number, number] => [nx + ox, ny + oy]).find(([x, y]) => safe(x, y))
      const to = safe(...ahead) ? ahead : safe(...back) ? back : aside
      if (!to) return false
      ;[m.x, m.y] = to
      m.energy = -1
    }
    p.x = nx
    p.y = ny
    this.sound('step')
    if (t >= T.SHOP) {
      this.storeN = buildingAt(this.town, t - T.SHOP).n
      this.refreshHomeTip(this.storeN === HOME.n)
      this.storeSell = false
      this.mode = 'store'
      return false
    }
    // Auto-pickup gold; announce other items.
    const here = this.lv.items.filter(i => i.x === nx && i.y === ny)
    for (const g of here.filter(i => i.kind === 'gold')) {
      // Nidaba's gift: a quarter more.
      if (p.god === 'nidaba') g.qty = Math.round(g.qty * 1.25)
      p.gold += g.qty
      this.say(WOLF ? `You find $${g.qty}.` : `You have found ${g.qty} gold pieces worth of ${goldName(g.qty)}.`, C.gold)
      this.lv.items.splice(this.lv.items.indexOf(g), 1)
      this.sound('pickup')
    }
    // Also scoop up potions, scrolls and charged wands (unless known to be bad), ammunition for a
    // launcher you carry, and anything that stacks with what is already carried.
    const shoots = (i: Item) => [p.ranged, ...p.inv].some(l => l?.kind === 'launcher' && this.itemDef(l).ammo === this.itemDef(i).ammo)
    const bad = (i: Item) => KNOWN_JUNK.has(i.id) && this.known.has(i.id)
    const magic = (i: Item) => i.kind === 'potion' || i.kind === 'scroll' || (i.kind === 'wand' && i.charges > 0)
    const wanted = (i: Item) => !bad(i) && (magic(i) || (i.kind === 'ammo' && shoots(i)) || (stackable(i) && p.inv.some(x => x.id === i.id)))
    for (const it of here.filter(i => (stackable(i) || i.kind === 'wand') && wanted(i))) {
      if (!this.addToInv(it)) continue
      this.lv.items.splice(this.lv.items.indexOf(it), 1)
      const held = p.inv.includes(it) ? it : p.inv.find(x => x.id === it.id)!
      this.say(`You have ${this.itemName(held)} (${this.invLetter(held)}).`)
      this.sound('pickup')
    }
    // And gear that beats everything you own for its slot.
    for (const it of here.filter(i => this.lv.items.includes(i) && this.beatsOwned(i))) {
      if (!this.addToInv(it)) continue
      this.lv.items.splice(this.lv.items.indexOf(it), 1)
      const worn = it.kind === 'launcher' ? [p.ranged, ...p.inv].find(x => x && x !== it && x.kind === 'launcher' && this.sameAmmo(x, it)) : this.equipped(slotOf(it)!)
      // A good find glints; a legendary one brings Ištar's stars down around you.
      this.styled(`You pick up ${this.itemName(it)}${worn ? `, better than your ${this.itemDef(worn).name}` : ''}.`, C.good, 'Glint', `You pick up ${this.itemName(it)}`)
      if (this.rarity(it) >= 4) this.emit({ t: 'spell', spell: "Ištar's starfall", x: this.p.x, y: this.p.y, power: 1 })
      // And put it on (equip says so), unless it is a different ranged tool from the one ready.
      if (!this.autoEquip(it)) {
        this.say(`It is in your pack (${this.invLetter(it)}).`, C.dim)
        this.emit({ t: 'cue', text: 'Upgrade found', tone: 'good' })
      }
      this.sound('pickup')
    }
    // Out of ammunition for the launcher in hand, and just picked up some for another: switch.
    if (here.length) this.rearm()
    if (t === T.SHRINE) {
      const shrine = this.shrineHere()
      const god = shrine && SHRINE_GODS.find(g => g.id === shrine.god)
      if (god) this.say(`A shrine to ${god.name}, god of ${god.domain}. Press 5 to leave an offering of ${shrineCost(this.scaleDepth)} gold.`, C.gold)
      const omen = shrine && this.omenText(shrine)
      if (omen) this.say(omen, C.sys)
      else this.say('A shrine, its offering bowl already filled.', C.dim)
    }
    const rest = this.lv.items.filter(i => i.x === nx && i.y === ny && i.kind !== 'gold')
    if (rest.length === 1) this.say(`You see ${this.itemName(rest[0])}.`)
    else if (rest.length > 1) this.say(`You see a pile of ${rest.length} items.`)
    // Stairs ask, so there is no button for them: stopping on them (a step, the end of a trip,
    // or a run) offers the way down or up.
    const a = this.auto
    if ((t === T.DOWN || t === T.UP) && (!a || a.kind === 'run' || (a.kind === 'travel' && a.tx === nx && a.ty === ny))) {
      this.auto = null
      // Asked once the step's turn is over (act), so stepping onto stairs is not a free turn.
      this.stairsAsk = t === T.DOWN ? 'down' : 'up'
    }
    return true
  }

  /** Gear on the floor that beats both what is worn and what is carried for its slot. */
  beatsOwned(it: Item): boolean {
    // A launcher competes only with launchers, so a first bow is worth picking up beside a wand.
    return this.wouldUpgrade(it)
  }

  /** Where the stairs prompt leads, for its text. */
  stairsTarget(): number {
    return this.stairsDir === 'down' ? this.depth + 1 : this.depth - 1
  }

  pickup(): boolean {
    const here = this.lv.items.filter(i => i.x === this.p.x && i.y === this.p.y && i.kind !== 'gold')
    if (!here.length) {
      this.say('There is nothing here to pick up.', C.dim)
      return false
    }
    for (const it of here) {
      if (!this.addToInv(it)) {
        this.noteHomeNeed('pack')
        this.say('You cannot carry any more.', C.warn, 'pack')
        return true
      }
      this.lv.items.splice(this.lv.items.indexOf(it), 1)
      // Name the whole stack it joined, not just what was picked up.
      const stack = this.p.inv.find(x => x === it || (x.id === it.id && stackable(x))) ?? it
      // A rare find or better glints as it goes in the pack.
      if (this.rarity(stack) >= 3) this.styled(`You have ${this.itemName(stack)} (${this.invLetter(it)}).`, C.text, 'Glint', this.itemName(stack))
      else this.say(`You have ${this.itemName(stack)} (${this.invLetter(it)}).`)
      if (this.rarity(stack) >= 4) this.emit({ t: 'spell', spell: "Ištar's starfall", x: this.p.x, y: this.p.y, power: 1 })
      const held = this.p.inv.find(x => x === it)
      if (held && this.isUpgrade(held)) {
        const worn = this.equipped(slotOf(held)!)
        this.say(worn ? `It is better than your ${this.itemDef(worn).name}.` : 'You could put it to use.', C.good)
        if (!this.autoEquip(held)) this.emit({ t: 'cue', text: 'Upgrade found', tone: 'good' })
      }
      this.sound('pickup')
    }
    return true
  }

  invLetter(it: Item): string {
    const i = this.p.inv.findIndex(x => x === it || (x.id === it.id && stackable(x)))
    return PACK_LETTERS[Math.max(0, i)] ?? '?'
  }

  /** The pack item a letter names, if any. */
  invAt(k: string): Item | undefined {
    const i = k.length === 1 ? PACK_LETTERS.indexOf(k) : -1
    return i < 0 ? undefined : this.p.inv[i]
  }

  /** Pack slots: 22, more with each bigger pack the house has bought. */
  packSize(): number {
    return PACK_SLOTS[this.town?.packTier ?? 0] ?? MAX_INV
  }

  /** No room for a new stack of `it`: every slot holds something. Scrolls weigh nothing and always fit. */
  packFull(it?: Item): boolean {
    return it?.kind !== 'scroll' && this.p.inv.filter(x => x.kind !== 'scroll').length >= this.packSize()
  }

  addToInv(it: Item): boolean {
    // Nabû's gift: a scroll is read at a glance.
    if (this.p.god === 'nabu' && it.kind === 'scroll' && !this.known.has(it.id)) {
      this.known.add(it.id)
      this.say(`Nabû shows you what it is: ${this.itemName(it)}.`, C.good)
    }
    if (stackable(it)) {
      const same = this.p.inv.find(x => x.id === it.id)
      if (same) {
        same.qty += it.qty
        return true
      }
    }
    if (this.packFull(it)) return false
    this.p.inv.push(it)
    this.p.inv.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
    return true
  }

  removeOne(it: Item): void {
    it.qty--
    if (it.qty <= 0) this.p.inv.splice(this.p.inv.indexOf(it), 1)
  }

  descend(): boolean {
    if (tileAt(this.lv, this.p.x, this.p.y) !== T.DOWN) {
      this.say('There is no down staircase here.', C.dim)
      return false
    }
    if (!this.stairsUnderAttack()) return false
    this.say('You enter a maze of down staircases.', C.dim)
    if (this.p.below) this.goBelow(this.p.below + 1)
    else this.changeLevel(this.depth + 1, 'down')
    return false
  }

  ascend(): boolean {
    if (tileAt(this.lv, this.p.x, this.p.y) !== T.UP) {
      this.say('There is no up staircase here.', C.dim)
      return false
    }
    // Selfawarewolf: having reached her, going back up is letting her go.
    if (WOLF && this.depth === MAX_DEPTH && this.p.metHer) {
      this.win('release')
      return false
    }
    if (!this.stairsUnderAttack()) return false
    this.say('You enter a maze of up staircases.', C.dim)
    if (this.p.below === 1) {
      this.changeLevel(0, 'recall')
      this.say('You climb back out through the Ganzir into Eridu.', C.dim)
    } else if (this.p.below) this.goBelow(this.p.below - 1, 'up')
    else this.changeLevel(this.depth - 1, 'up')
    return false
  }

  /**
   * Stairs are no free exit from a fight (as in Moria): with an awake hostile beside you, taking
   * them costs the round, and what stands beside you strikes first. False if you fell.
   */
  private stairsUnderAttack(): boolean {
    if (WOLF) return true
    const near = this.lv.monsters.some(m => m.hp > 0 && m.awake && !m.def.visitor && !m.def.flags?.includes('friendly') && !this.isTameDog(m) && cheb(m, this.p) <= 1)
    if (!near) return true
    this.say('You turn for the stairs with an enemy at your back.', C.warn)
    this.endTurn()
    return this.mode === 'play' && this.p.hp > 0
  }

  /** Ištar's battle fury is a gift of its own; potions and scrolls keep their usual effects. */
  get fury(): boolean { return (this.p?.furyUntil ?? 0) > 0 && this.p.turns <= this.p.furyUntil! }

  playerAC(): number {
    const a = this.p.armor
    const armor = a ? (this.itemDef(a).ac ?? 0) + a.ac : 0
    return withBoon(armor, (this.p.boons?.armor ?? 0) + (this.fury ? 0.2 : 0)) + (this.p.fx.bless > 0 ? 5 : 0) + (WOLF ? band(BAND.ac, this.moodLv()) : 0)
  }

  weaponDice(): string {
    const w = this.p.weapon
    return w ? this.itemDef(w).dice! : '1d2'
  }

  attack(m: Monster): boolean {
    if (this.tameDog(m)) return true
    const p = this.p
    m.awake = true
    const w = p.weapon
    const mood = WOLF ? band(BAND.hit, this.moodLv()) * 4 : 0
    const baseChance = clamp(75 + 3 * p.lvl + (w?.hit ?? 0) + (p.fx.hero ? 12 : 0) + (p.fx.bless ? 8 : 0) + mood - m.def.ac, 10, 96)
    const accuracy = (p.god === 'ninurta' ? 0.1 : 0) + (p.boons?.accuracy ?? 0) + (this.fury ? 0.2 : 0)
    const chance = Math.min(96, baseChance * (1 + accuracy))
    // Warriors gain extra blows and strength as they level, as in the classic roguelikes.
    const blows = this.blows()
    let hits = 0
    let total = 0
    let crit = false
    for (let b = 0; b < blows; b++) {
      if (!this.rng.chance(chance / 100)) continue
      const baseDamage = this.rng.roll(this.weaponDice()) + (w?.dmg ?? 0) + this.strengthBonus() + (p.fx.hero ? 3 : 0)
      let dmg = withBoon(baseDamage, (p.god === 'istar' ? 0.2 : 0) + (p.boons?.damage ?? 0) + (this.fury ? 0.2 : 0))
      if ((p.sarur ?? 0) > 0) {
        p.sarur!--
        dmg *= 2
      }
      if (this.rng.chance(0.05 + p.lvl * 0.006)) {
        dmg *= 2
        crit = true
      }
      hits++
      total += dmg
      if (total >= m.hp) break
    }
    if (!hits) {
      this.say(`You miss ${this.monName(m)}.`, C.dim)
      this.sound('miss')
      return true
    }
    const times = hits === 1 ? '' : hits === 2 ? ' twice' : ` ${hits} times`
    this.say(`You hit ${this.monName(m)}${times}.${crit ? ' It was a superb hit!' : ''}`)
    this.emit({ t: 'hit', x: m.x, y: m.y, color: m.def.color, crit })
    this.sound('hit')
    this.damageMonster(m, total)
    return true
  }

  get classDef() {
    return CLASSES[this.p?.cls ?? 'warrior']
  }

  /** The level where the floor last tipped (so it is mentioned once a level). */
  private tippedOn = -1

  /**
   * Tipping the map (a phone held tipped hard, or a flung mouse, on the water levels): every item
   * on the floor slides one square along its row or column (dx, dy one of the four steps), the ones
   * nearest the low side first, onto bare floor only: a wall, a door, the stairs, another item or
   * you stop it. Monsters and you hold your ground. Returns how many moved.
   */
  slideItems(dx: number, dy: number): number {
    if (!this.lv || this.mode !== 'play' || (!dx && !dy)) return 0
    const lv = this.lv
    const taken = new Set(lv.items.map(it => idx(lv, it.x, it.y)))
    const order = [...lv.items].sort((a, b) => b.x * dx + b.y * dy - (a.x * dx + a.y * dy))
    let moved = 0
    const open = (x: number, y: number) => inBounds(lv, x, y) && tileAt(lv, x, y) === T.FLOOR && !taken.has(idx(lv, x, y)) && !(x === this.p.x && y === this.p.y)
    for (const it of order) {
      // Down the lean; blocked on a diagonal, along the wall on whichever way is still open, so
      // what slides ends up against the walls rather than caught on a corner.
      const ways: [number, number][] = dx && dy ? [[dx, dy], [dx, 0], [0, dy]] : [[dx, dy]]
      const way = ways.find(([sx, sy]) => open(it.x + sx, it.y + sy))
      if (!way) continue
      taken.delete(idx(lv, it.x, it.y))
      it.x += way[0]
      it.y += way[1]
      taken.add(idx(lv, it.x, it.y))
      moved++
    }
    if (moved && this.tippedOn !== this.depth) {
      this.tippedOn = this.depth
      const seen = lv.items.some(it => this.visible[idx(lv, it.x, it.y)])
      if (seen) this.styled('The floor tips, and what lies on it slides.', C.dim, 'Wave of capitals')
    }
    return moved
  }

  /** Consumables for the side panel's quick list, in pack order (ammo shows on the RNG line instead). */
  panelItems(): Item[] {
    return this.p.inv.filter(it => this.invTabOf(it) === 'consumables' && it.kind !== 'ammo')
  }

  /**
   * The side panel's lower rows, shared by the view and clicks: the monsters in view first, then
   * the quick list of consumables in whatever rows are left (its header at `packAt`), and `more`
   * when they don't all fit (its line opens the pack).
   */
  sidePanel(): { gearAt: number; seenAt: number; seen: Monster[]; packAt: number; pack: Item[]; more: number } {
    const LAST = 27
    // The loadout always shows (weapon, armor, light, ranged), then gold, then the rest.
    const gearAt = 14 + (this.p.cls === 'asipu' ? 2 : 0)
    const seenAt = gearAt + 6
    const seen = this.lv.monsters.filter(m => m.hp > 0 && this.monsterVisible(m)).slice(0, Math.max(0, LAST - seenAt))
    const packAt = seen.length ? seenAt + seen.length + 2 : seenAt
    const all = this.panelItems()
    const room = LAST - packAt
    if (room < 1 || !all.length) return { gearAt, seenAt, seen, packAt, pack: [], more: 0 }
    const fits = all.length <= room ? all.length : room - 1
    return { gearAt, seenAt, seen, packAt, pack: all.slice(0, fits), more: all.length - fits }
  }

  /**
   * A click on the side panel's quick list: use the item at once, as q, r or E would, or aim a wand
   * (a direction next). One worth a second look (a word of recall, aggravation, a known bad potion)
   * opens its About box instead, so a stray click can't spend it.
   */
  usePanelItem(it: Item): void {
    if (this.mode !== 'play' || !this.p.inv.includes(it)) return
    const d = this.itemDef(it)
    if (this.known.has(d.id) && d.effect && SECOND_LOOK.has(d.effect)) {
      this.invPurpose = 'view'
      this.infoBack = null
      this.infoTaps = []
      this.infoItem = it
      this.mode = 'info'
      return
    }
    if (it.kind === 'wand') {
      this.key('a')
      if ((this.mode as string) === 'inv') this.key(this.invLetter(it))
      return
    }
    this.act(() => this.useItem(it))
  }

  classTitle(): string {
    if (WOLF) return this.classDef.name
    const t = this.classDef.titles
    return t[Math.min(t.length - 1, this.p.lvl - 1)]
  }

  blows(): number {
    // Only Warriors gain extra blows.
    return this.p.cls === 'asipu' ? 1 : 1 + Math.floor((this.p.lvl - 1) / 5)
  }

  strengthBonus(): number {
    return Math.floor(this.p.lvl / (this.p.cls === 'asipu' ? 8 : 4))
  }

  /** Incantations the player knows now. */
  /** For the touch Cast button: with only one incantation known, speak it without the list. */
  soleSpell(): string | null {
    return this.knownSpells().length === 1 ? 'a' : null
  }

  knownSpells(): SpellDef[] {
    return this.p.cls === 'asipu' ? SPELLS.filter(s => s.level <= this.p.lvl) : []
  }

  /** c: open the incantations, if the player has any. */
  openSpells(): void {
    if (this.p.cls !== 'asipu') return this.say(WOLF ? "You can't find the words. You never could." : 'You know no incantations.', C.dim)
    this.mode = 'spells'
  }

  /** The incantation Enter speaks again from the list: the last one spoken, if it is still known. */
  againSpell(): SpellDef | null {
    return this.knownSpells().find(s => s.id === this.p.lastSpell) ?? null
  }

  private keySpells(k: string): void {
    const again = k === 'Enter' ? this.againSpell() : null
    if (k === 'Escape' || (k === 'Enter' && !again) || k === ' ') {
      this.mode = 'play'
      return
    }
    // Each incantation has a letter, in the order they are learned; Enter speaks the last again.
    const i = k.length === 1 ? k.charCodeAt(0) - 97 : -1
    if (!again && (i < 0 || i >= SPELLS.length)) return
    const spell = again ?? this.knownSpells()[i]
    if (!spell) return
    this.p.lastSpell = spell.id
    this.mode = 'play'
    if ((this.p.sp ?? 0) < spell.cost) return this.say(`You need ${spell.cost} spell points for that.`, C.dim, 'spells')
    if (spell.aimed) {
      this.pendingSpell = spell
      this.mode = 'dir'
      return
    }
    this.act(() => this.incant(spell, 0, 0))
  }

  /** Speaks an incantation: spends its points, then does what it says. */
  incant(spell: SpellDef, dx: number, dy: number): boolean {
    this.tutorial.newSpells = this.tutorial.newSpells.filter(id => id !== spell.id)
    const p = this.p
    p.sp = (p.sp ?? 0) - spell.cost
    this.sound('magic')
    switch (spell.effect) {
      case 'bolt':
        return this.spellBolt(dx, dy, this.rng.roll('3d4') + Math.floor(p.lvl / 2), 0xff8a3a, 'fire')
      case 'bigbolt':
        return this.spellBolt(dx, dy, this.rng.roll('6d8') + p.lvl * 2, 0x9fd0ff, 'storm-bolt')
      case 'light':
        this.emit({ t: 'spell', spell: 'Šamaš flare', x: p.x, y: p.y })
        this.applyEffect('light')
        return true
      case 'heal':
        this.emit({ t: 'spell', spell: 'Ward of Asalluhi', x: p.x, y: p.y })
        p.hp = Math.min(p.mhp, p.hp + 15 + p.lvl * 2)
        p.fx.poison = 0
        this.say('The seal of Asalluhi closes your wounds.', C.good)
        return true
      case 'blink':
        this.emit({ t: 'spell', spell: 'Namburbi (swirl)', x: p.x, y: p.y })
        this.applyEffect('phase')
        return true
      case 'map':
        this.emit({ t: 'spell', spell: 'Gaze of Šamaš', x: p.x, y: p.y })
        this.applyEffect('map')
        return true
      case 'banish': {
        this.emit({ t: 'spell', spell: 'Banishing (ring)', x: p.x, y: p.y })
        const seen = this.lv.monsters.filter(m => m.hp > 0 && !m.def.visitor && this.monsterVisible(m))
        if (!seen.length) this.say('Your words ring out over nothing.', C.dim)
        for (const m of seen) {
          if (this.tameDog(m)) continue
          this.emit({ t: 'hit', x: m.x, y: m.y, color: 0xffe08a })
          this.damageMonster(m, this.rng.roll('4d8') + p.lvl * 2)
        }
        if (seen.length) this.say('You speak the banishing, and the dark recoils.', C.good)
        return true
      }
      case 'firestorm':
        return this.firestorm(dx, dy)
      case 'cleanse':
        this.emit({ t: 'spell', spell: 'Healing bloom (Gula)', x: p.x, y: p.y })
        p.hp = p.mhp
        p.fx.poison = 0
        p.fx.confused = 0
        this.say(WOLF ? 'You come out of the shower clean.' : 'You step from the bath house whole.', C.good)
        return true
      case 'net':
        return this.castNet()
      case 'exorcise':
        return this.exorcise()
      case 'sendaway':
        return this.sendAway()
    }
  }

  /** Maqlû: a bolt of fire, and where it stops a burst. The burst never touches you. */
  private firestorm(dx: number, dy: number): boolean {
    const path = boltPath(this.lv, this.p.x, this.p.y, dx, dy, 14)
    let end = path.length
    let target: Monster | undefined
    for (let i = 0; i < path.length; i++) {
      target = this.monsterAt(path[i][0], path[i][1])
      if (target) {
        end = i + 1
        break
      }
    }
    this.emit({ t: 'bolt', path: path.slice(0, end), color: 0xff8a3a })
    const stop = path[Math.max(0, end - 1)]
    if (stop) this.emit({ t: 'spell', spell: 'Fire trail (Girra)', x: stop[0], y: stop[1], fx: this.p.x, fy: this.p.y })
    if (!stop) {
      this.say('The fire fades into the dark.', C.dim)
      return true
    }
    if (target && !this.tameDog(target)) {
      this.say(`The fire strikes ${this.monName(target)} and bursts.`)
      this.emit({ t: 'hit', x: target.x, y: target.y, color: 0xff8a3a })
      this.damageMonster(target, this.rng.roll('5d8') + this.p.lvl * 2)
    }
    let caught = 0
    for (const m of [...this.lv.monsters]) {
      if (m.hp <= 0 || m === target) continue
      if (Math.max(Math.abs(m.x - stop[0]), Math.abs(m.y - stop[1])) > 2) continue
      if (this.tameDog(m)) continue
      caught++
      this.emit({ t: 'hit', x: m.x, y: m.y, color: 0xff8a3a })
      this.damageMonster(m, this.rng.roll('2d8'))
    }
    if (!target) this.say(caught ? 'The fire bursts where it stops.' : 'The fire fades into the dark.', caught ? C.text : C.dim)
    return true
  }

  /** Ningirsu's net: everyone in view is held where they stand. Enki shakes it off at once. */
  private castNet(): boolean {
    const p = this.p
    this.emit({ t: 'spell', spell: 'Shadow of Ereškigal', x: p.x, y: p.y })
    const seen = this.lv.monsters.filter(m => m.hp > 0 && !m.def.visitor && this.monsterVisible(m))
    if (!seen.length) {
      this.say('Your words ring out over nothing.', C.dim)
      return true
    }
    let held = 0
    let shook: Monster | undefined
    const per = Math.floor(p.lvl / 4)
    for (const m of seen) {
      if (m.def.id === 'enki') {
        m.held = 0
        shook = m
        continue
      }
      const turns = this.rng.roll('2d4') + per
      m.held = m.def.flags?.includes('unique') ? Math.floor(turns / 2) : turns
      if (m.held > 0) held++
    }
    if (held) this.say(WOLF ? 'Nobody in sight can move.' : "Ningirsu's net holds them where they stand.", C.good)
    if (shook) this.say(`${this.monName(shook, true)} shakes it off at once.`, C.sys)
    return true
  }

  /** Udug-ḫul: 6d8 plus 2 a level to everyone in view, twice that to demons and the dead. */
  private exorcise(): boolean {
    const p = this.p
    this.emit({ t: 'spell', spell: 'Earthquake', x: p.x, y: p.y })
    const seen = this.lv.monsters.filter(m => m.hp > 0 && !m.def.visitor && this.monsterVisible(m))
    if (!seen.length) this.say('Your words ring out over nothing.', C.dim)
    for (const m of [...seen]) {
      if (this.tameDog(m)) continue
      this.emit({ t: 'hit', x: m.x, y: m.y, color: 0xffe08a })
      this.damageMonster(m, (this.rng.roll('6d8') + p.lvl * 2) * (DEMON_OR_DEAD.has(m.def.id) ? 2 : 1))
    }
    if (seen.length) this.say(WOLF ? 'You name every one of them.' : 'You speak the great exorcism, and the dark burns.', C.good)
    return true
  }

  /** The Word of Ea: everyone in view but the great ones is sent far across this level. */
  private sendAway(): boolean {
    const p = this.p
    const seen = this.lv.monsters.filter(m => m.hp > 0 && !m.def.visitor && this.monsterVisible(m))
    const firm = seen.filter(m => m.def.flags?.includes('unique'))
    const sent = seen.filter(m => !m.def.flags?.includes('unique'))
    if (!sent.length) this.emit({ t: 'spell', spell: 'Blink out and in', x: p.x, y: p.y })
    if (!seen.length) this.say('Your words ring out over nothing.', C.dim)
    for (const m of sent) {
      const [fx, fy] = [m.x, m.y]
      const spot = this.farFloor(10)
      m.x = spot[0]
      m.y = spot[1]
      this.emit({ t: 'spell', spell: 'Blink out and in', x: m.x, y: m.y, fx, fy })
    }
    if (sent.length) this.say(WOLF ? 'You ask, and they go.' : 'Ea speaks, and they are sent elsewhere.', C.good)
    if (firm.length) this.say(WOLF ? 'The ones who matter stay where they are.' : 'The great ones stand firm.', C.sys)
    return true
  }

  private spellBolt(dx: number, dy: number, dmg: number, color: number, noun: string): boolean {
    const path = boltPath(this.lv, this.p.x, this.p.y, dx, dy, 14)
    let end = path.length
    let target: Monster | undefined
    for (let i = 0; i < path.length; i++) {
      target = this.monsterAt(path[i][0], path[i][1])
      if (target) {
        end = i + 1
        break
      }
    }
    this.emit({ t: 'bolt', path: path.slice(0, end), color })
    // Its look on the map, from you to where it stops: Girra's fire, or Adad's storm for Marduk's word.
    const stop = path[Math.max(0, end - 1)]
    if (stop) this.emit({ t: 'spell', spell: noun === 'fire' ? 'Fire trail (Girra)' : 'Lightning (Adad)', x: stop[0], y: stop[1], fx: this.p.x, fy: this.p.y })
    if (!target) {
      this.say(`The ${noun} fades into the dark.`, C.dim)
      return true
    }
    if (this.tameDog(target)) return true
    this.say(`The ${noun} strikes ${this.monName(target)}.`)
    this.emit({ t: 'hit', x: target.x, y: target.y, color })
    this.damageMonster(target, dmg)
    return true
  }

  damageMonster(m: Monster, dmg: number): void {
    if (this.tameDog(m) || m.def.visitor) return
    m.hp -= Math.max(0, dmg)
    m.awake = true
    // The noise of a fight carries: sleepers near the one struck may wake (more often the deeper).
    if (!WOLF && this.lv.depth > 0) {
      const wake = Math.min(NOISE.max, NOISE.base + NOISE.perDepth * this.lv.depth)
      for (const o of this.lv.monsters) if (o !== m && !o.awake && o.hp > 0 && cheb(o, m) <= NOISE.radius && this.rng.chance(wake)) o.awake = true
    }
    // The Serpent sheds its skin once, as it did after eating the plant of youth, and is whole again.
    if (m.def.id === 'serpent' && !m.shed && m.hp > 0 && m.hp < m.mhp / 3) {
      m.shed = true
      m.hp = m.mhp
      if (this.monsterVisible(m)) {
        this.styled(WOLF ? WOLF_LINES.shed : 'The Serpent slides out of its old skin and is young again.', C.warn, 'Rewind and retype')
        this.emit({ t: 'spell', spell: 'Blink out and in', x: m.x, y: m.y })
      }
    }
    if (m.hp <= 0) this.killMonster(m)
  }

  killMonster(m: Monster, silent = false): void {
    if (this.tameDog(m)) return
    const p = this.p
    m.hp = 0
    this.lv.monsters.splice(this.lv.monsters.indexOf(m), 1)
    const def = m.def
    const big = !!def.flags?.includes('unique')
    if (!silent) {
      this.say(`You have slain ${this.monName(m)}.`, C.good)
      this.sys(this.rng.pick(def.death))
      // An image of Enki is water, not a kill.
      if (!def.flags?.includes('illusion')) p.kills++
      const gain = def.xp > 0 ? Math.max(1, Math.round((def.xp * Math.max(1, def.depth) * (1 + TELLING.xp * (this.depth > 0 ? this.telling : 0)) * (1 + BELOW.xp * (this.depth > 0 ? p.below ?? 0 : 0)) * (this.depth > 0 && p.below && p.brutal ? BRUTAL.xp : 1)) / p.lvl)) : 0
      this.gainXp(gain)
    }
    this.emit({ t: 'kill', x: m.x, y: m.y, glyph: def.glyph, color: def.color, big })
    if (!silent) this.omenKill(m)
    this.sound('kill')
    if (big) this.killedUniques.add(def.id)
    if (WOLF && p.mood && !silent && !def.flags?.includes('illusion')) push(p.mood, big ? PUSH.unique : PUSH.kill)
    if (!silent && def.depth > 0 && !def.flags?.includes('illusion')) {
      const drops = big ? 2 : this.rng.chance(0.3) ? 1 : 0
      for (let i = 0; i < drops; i++) {
        const spot = i === 0 ? [m.x, m.y] : this.freeNear(m.x, m.y, 1) ?? [m.x, m.y]
        if (this.rng.chance(0.4)) this.dropGold(spot[0], spot[1])
        else {
          const it = this.pickItem(this.lootDepth(Math.min(MAX_DEPTH, this.depth + (big ? 2 : 0))))
          it.x = spot[0]
          it.y = spot[1]
          this.lv.items.push(it)
        }
      }
    }
    if (def.flags?.includes('boss')) this.win('confront')
  }

  /** `quiet`: no level-up messages or cues (an inheritance at the start of a run). */
  gainXp(n: number, quiet = false): void {
    const p = this.p
    p.xp += n
    while (p.lvl < XP_TABLE.length - 1 && p.xp >= XP_TABLE[p.lvl + 1]) {
      p.lvl++
      const cls = this.classDef
      const inc = this.rng.int(cls.hpPerLevel[0], cls.hpPerLevel[1])
      const before = p.mhp
      if (p.baseMhp !== undefined) {
        p.baseMhp += inc
        p.mhp = withBoon(p.baseMhp, p.boons?.health ?? 0)
      } else p.mhp += inc
      p.hp += p.mhp - before
      p.msp = (p.msp ?? 0) + cls.spPerLevel
      p.sp = (p.sp ?? 0) + cls.spPerLevel
      if (quiet) continue
      this.styled(`Welcome to level ${p.lvl}.`, C.good, 'Stamped seal')
      if (WOLF && p.mood) push(p.mood, PUSH.levelUp)
      for (const s of this.knownSpells().filter(s => s.level === p.lvl)) {
        const called = s.name.startsWith('The ') ? s.name[0].toLowerCase() + s.name.slice(1) : `the ${s.name}`
        if (this.canTeach) this.tutorial.newSpells.push(s.id)
        this.say(`You learn ${called}.`, C.good)
        this.emit({ t: 'cue', text: s.name, tone: 'good' })
      }
      this.emit({ t: 'cue', text: `Level ${p.lvl}`, tone: 'good' })
      this.sound('level')
    }
  }

  hurt(dmg: number, by: string): void {
    if (dmg <= 0) return
    const before = this.p.hp
    this.p.hp -= dmg
    // God mode (concealed, for testing): blows land and show, but you never fall. A store's app ignores the setting.
    if (this.prefs.god && !STORE_BUILD) {
      this.p.godMode = true
      this.p.hp = Math.max(1, this.p.hp)
    }
    this.emit({ t: 'hurt', amount: dmg / Math.max(1, this.p.mhp) })
    const low = this.p.mhp * 0.3
    if (WOLF && this.p.mood) {
      if (dmg >= this.p.mhp * 0.2) push(this.p.mood, PUSH.wound)
      if (before >= low && this.p.hp < low) push(this.p.mood, PUSH.nearDeath)
    }
    if (before >= low && this.p.hp < low && this.p.hp > 0) {
      // The label is shown once the turn is over, and several blows can land in one turn: it reads
      // the health you have when it is shown, not what the first of them left.
      const p = this.p
      this.lowCue = { t: 'cue', get text() { return `Low health: ${p.hp}` }, tone: 'warn' }
      this.emit(this.lowCue)
    }
    this.sound('hurt')
    this.disturb()
    if (this.p.hp <= 0 && this.p.ward && this.mode !== 'dead') {
      this.p.ward = false
      this.p.hp = 1
      // Her refusal holds through the turn: the poison that would take the last point at its end is
      // drawn out too, or "still standing" would be a lie for any poisoned hero.
      this.p.fx.poison = 0
      this.say('Ereškigal turns you away from her gate. You are still standing.', C.good)
      this.emit({ t: 'cue', text: 'Ereškigal refuses you', tone: 'good' })
    }
    if (this.p.hp <= 0 && this.mode !== 'dead') {
      // What really did it, as it was: a tombstone is written level.
      this.p.killedBy = moodText(by, 3)
      this.die()
    }
  }

  /** The low health label waiting to be shown, if a blow this turn raised one. */
  private lowCue: GameEvent | null = null

  private die(): void {
    this.p.hp = 0
    this.mode = 'dead'
    this.endNotice = ''
    // A warning raised earlier in the turn that killed says nothing true now.
    const warned = this.lowCue ? this.events.indexOf(this.lowCue) : -1
    if (warned >= 0) this.events.splice(warned, 1)
    this.lowCue = null
    this.deathAt = Date.now()
    this.meta.deaths++
    this.leaveEstate()
    this.say('You die.', C.bad)
    this.emit({ t: 'die' })
    this.emit({ t: 'cue', text: 'You died', tone: 'bad' })
  }

  /** Selfawarewolf's ending: you fought him ('confront'), or let her go ('release'). */
  ending: 'confront' | 'release' | null = null

  /** The mood you were in at the end: the ending's first line reads in it. */
  endMood = 3

  private win(ending: 'confront' | 'release' = 'confront'): void {
    this.ending = WOLF ? ending : null
    this.endMood = this.moodLv()
    this.mode = 'won'
    this.endNotice = ''
    this.deathAt = Date.now()
    this.meta.wins++
    if (!WOLF && this.legacyRun) (this.town.victors ??= []).push({ name: this.p.name, cls: this.p.cls ?? 'warrior', lvl: this.p.lvl, turns: this.p.turns, telling: this.telling + 1 })
    this.leaveEstate()
    this.emit({ t: 'win' })
    this.emit({ t: 'cue', text: 'Victory', tone: 'good' })
  }

  // ── World turn ───────────────────────────────────────────────────────────────────────
  endTurn(): void {
    this.passTurn()
    let guard = 0
    while (this.p.fx.para > 0 && this.p.hp > 0 && this.mode === 'play' && guard++ < 10) {
      this.p.fx.para--
      if (this.p.fx.para === 0) this.paraImmune = 4
      this.passTurn()
    }
  }

  /** Selfawarewolf: a line as you cross into another band, said in that band's voice. */
  private moodShift(from: number, to: number): void {
    if (!WOLF) return
    const [fromBelow, fromAbove] = MOOD_SHIFT[to]
    const line = to > from ? fromBelow : fromAbove
    if (!line) return
    const style = to >= 5 ? 'Shout' : to === 4 ? 'Wave of capitals' : to <= 1 ? 'Ink bleed' : to === 2 ? 'Whisper' : 'Glitch that settles'
    this.styled(line, to >= 4 ? C.gold : to <= 2 ? C.dim : C.sys, style)
    this.emit({ t: 'cue', text: WOLF_TEXT.moods[to - 1], tone: to === 3 ? 'good' : 'warn' })
  }

  /** Selfawarewolf: high enough, you see him where he is not (an illusion a blow passes through). */
  private phantoms(): void {
    if (!WOLF) return
    if (this.depth === 0 || this.moodLv() < 5 || !this.rng.chance(1 / 90)) return
    const image = MONSTER_BY_ID.get('enki-image')
    if (!image || this.lv.monsters.filter(m => m.hp > 0 && m.def === image).length >= 2) return
    const spot = this.freeNear(this.p.x, this.p.y, 6)
    if (spot && Math.max(Math.abs(spot[0] - this.p.x), Math.abs(spot[1] - this.p.y)) >= 3) this.spawn(image, spot[0], spot[1], true)
  }

  /**
   * From 150 ft, now and then a monster arrives on the level (as in Moria), awake, out of sight and
   * 12-20 steps away, so resting and lingering cost something. Capped at half again the level's
   * first count; 50 and 100 ft stay calm.
   */
  private wander(): void {
    const lv = this.lv
    if (WOLF || lv.depth < WANDER.from || !this.rng.chance(1 / WANDER.every)) return
    const alive = lv.monsters.filter(m => m.hp > 0 && !m.def.visitor && !m.def.flags?.includes('friendly')).length
    if (alive >= Math.ceil((lv.populated ?? 20) * WANDER.cap)) return
    const spots: [number, number][] = []
    for (let y = 1; y < lv.h - 1; y++) for (let x = 1; x < lv.w - 1; x++) {
      const i = idx(lv, x, y)
      const d = this.dist[i]
      if (d >= WANDER.near && d <= WANDER.far && lv.tiles[i] === T.FLOOR && !this.visible[i] && !this.monsterAt(x, y) && !this.encounterAt(x, y)) spots.push([x, y])
    }
    const def = spots.length ? this.pickMonster(lv.depth) : null
    if (!def) return
    const [x, y] = this.rng.pick(spots)
    this.spawn(def, x, y, true)
  }

  private passTurn(): void {
    const p = this.p
    const sunlight = this.sunlightTurns()
    p.turns++
    if (sunlight && !this.sunlightTurns()) {
      this.say('Šamaš\'s sunlight fades. Your own light remains.', C.dim)
      this.updateFov()
    }
    if (this.lv.depth > 0) this.search()
    this.searching = false
    const lv = this.lv
    this.dist = distanceMap(lv, p.x, p.y)
    // Selfawarewolf: low, the world gets ahead of you; high, you get ahead of it.
    const factor = (p.fx.haste > 0 ? 0.5 : 1) * (WOLF ? band(BAND.world, this.moodLv()) : 1)
    for (const m of [...lv.monsters]) {
      if (m.hp <= 0) continue
      m.energy += m.def.speed * factor
      while (m.energy >= 1 && m.hp > 0 && p.hp > 0 && this.mode === 'play') {
        m.energy -= 1
        this.monsterAct(m)
      }
      if (this.mode !== 'play') return
    }
    this.wander()
    // Hunger, poison, regeneration and timed effects.
    const fed = p.food
    p.food -= p.fx.haste > 0 ? 2 : 1
    if (WOLF) {
      // The food clock is the medication: running low loosens the mood's hold, nothing more.
      if (fed > 1000 && p.food <= 1000) this.say(MEDS_TEXT.due, C.warn)
      if (fed > 300 && p.food <= 300) this.say(MEDS_TEXT.missed, C.warn)
      if (fed > 0 && p.food <= 0) this.say(MEDS_TEXT.out, C.bad)
      p.food = Math.max(0, p.food)
      if (p.mood) {
        const before = moodLevel(p.mood)
        const after = moodTurn(p.mood, p.food, FOOD_MAX)
        if (after !== before) this.moodShift(before, after)
        if (this.auto?.kind === 'rest') push(p.mood, PUSH.rest)
        this.phantoms()
      }
    }
    if (p.fx.poison > 0) {
      p.fx.poison--
      this.hurt(1, 'poison')
      // Dead of it: the turn ends here, before a recall or anything else can move the body.
      if (p.hp <= 0) return
      if (!p.fx.poison) this.say('You feel better.', C.good)
    } else if (WOLF || p.food > 300) {
      const period = Math.max(2, Math.floor((18 - p.lvl) * (WOLF ? band(BAND.regen, this.moodLv()) : 1)))
      // Gula doubles progress even when an experienced hero already heals every other turn.
      // Waiting at full health can ready one recovery, never bank a whole run's healing.
      this.regen = Math.min(this.regen, period) + (p.god === 'gula' ? 2 : 1)
      if (this.regen >= period && p.hp < p.mhp) {
        this.regen = p.god === 'gula' ? this.regen % period : 0
        const before = p.hp
        p.hp = Math.min(p.mhp, p.hp + Math.max(1, Math.floor(p.mhp / 60)))
        // Healing eats: your whole health back costs half a meal, whatever your level.
        if (!WOLF) p.food -= Math.round(((p.hp - before) * MEAL * REGEN_MEALS.hp) / p.mhp)
      }
      // Spell points come back steadily, faster as the āšipu grows.
      if ((p.msp ?? 0) > 0 && (p.sp ?? 0) < (p.msp ?? 0) && ++this.spRegen >= Math.max(2, 9 - Math.floor(p.lvl / 2))) {
        this.spRegen = 0
        p.sp = (p.sp ?? 0) + 1
        if (!WOLF) p.food -= Math.round((MEAL * REGEN_MEALS.sp) / (p.msp ?? 1))
      }
    }
    if (!WOLF) {
      // Count healing as well as time: either can carry you past a hunger warning this turn.
      if (fed > HUNGRY && p.food <= HUNGRY) this.say('You are getting hungry.', C.warn, 'food')
      if (fed > 300 && p.food <= 300) this.say('You are getting weak from hunger.', C.warn, 'food')
      if (p.food <= 0 && p.turns % 5 === 0) {
        this.say('You are starving!', C.bad, 'food')
        this.hurt(1, 'starvation')
        if (p.hp <= 0) return
      }
    }
    if (p.furyUntil === p.turns) {
      delete p.furyUntil
      this.say('Ištar\'s battle fury leaves you.', C.dim)
    }
    if (this.paraImmune > 0) this.paraImmune--
    for (const k of ['hero', 'haste', 'bless', 'confused'] as const) {
      if (p.fx[k] > 0 && --p.fx[k] === 0) {
        this.say(
          { hero: 'The heroism wears off.', haste: 'You feel yourself slow down.', bless: 'The prayer has expired.', confused: 'You feel less confused now.' }[k],
          C.dim,
        )
      }
    }
    if (p.fx.recall > 0 && --p.fx.recall === 0) {
      this.say('You feel yourself yanked ' + (this.depth > 0 ? 'upwards!' : 'downwards!'), C.sys)
      this.changeLevel(this.depth > 0 ? 0 : Math.max(1, p.maxDepth), 'recall')
      return
    }
    if (p.hp <= 0) return
    this.updateFov()
    this.checkSightings()
    this.ambientTick()
  }

  private ambientTick(): void {
    // Now and then the place speaks: typed out above 350 ft, whispered from there down.
    if (this.rng.chance(1 / 70)) this.styled(this.rng.pick(themeFor(this.depth).ambient), this.depth >= 7 ? C.eldritch : C.sys, this.depth >= 7 ? 'Whisper' : 'Typewriter')
  }

  private monsterAct(m: Monster): void {
    // Held in the net: the turn passes and the hold shortens. A blow does not end it.
    if (m.held) {
      m.held--
      return
    }
    if (this.isTameDog(m)) {
      // Friends drift around the player: sniff, pause, then catch up around buildings.
      const safe = (x: number, y: number) => {
        const tile = tileAt(this.lv, x, y)
        return (tile === T.FLOOR || tile === T.OPEN) && !this.encounterAt(x, y)
      }
      const steps = NEIGHBORS.map(([dx, dy]): [number, number] => [m.x + dx, m.y + dy])
        .filter(([x, y]) => safe(x, y) && !this.monsterAt(x, y) && (x !== this.p.x || y !== this.p.y))
      if (!steps.length) return
      const gap = this.rng.int(2, 4)
      const distance = Math.max(Math.abs(m.x - this.p.x), Math.abs(m.y - this.p.y))
      if (distance > gap && this.rng.chance(0.8)) {
        const path = distanceMap(this.lv, this.p.x, this.p.y, (x, y) => (x === this.p.x && y === this.p.y) || safe(x, y))
        const here = path[idx(this.lv, m.x, m.y)]
        const closer = this.rng.shuffle(steps).filter(([x, y]) => path[idx(this.lv, x, y)] >= 0 && path[idx(this.lv, x, y)] < here)
        closer.sort((a, b) => path[idx(this.lv, ...a)] - path[idx(this.lv, ...b)])
        if (closer.length) [m.x, m.y] = closer[0]
      } else if (distance <= gap && this.rng.chance(0.3)) {
        ;[m.x, m.y] = this.rng.pick(steps)
      }
      return
    }
    const p = this.p
    const def = m.def
    const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y))
    const seesPlayer = this.canSee(m.x, m.y)
    if (!m.awake) {
      if ((seesPlayer && dist <= 10 && this.rng.chance(0.3)) || (dist <= 3 && this.rng.chance(0.25))) m.awake = true
      return
    }
    // An awake monster comes only for what it can sense: it sees you, hears you within HEARING
    // steps along the passages, or you have hurt it. Otherwise the level would file toward you one
    // by one, wherever you stood. A friend bringing a gift always finds you.
    const heard = this.dist[idx(this.lv, m.x, m.y)]
    if (!seesPlayer && !(heard >= 0 && heard <= HEARING) && m.hp >= m.mhp && !def.flags?.includes('friendly')) return
    if (m.confused > 0) {
      m.confused--
      this.stepMonster(m, this.rng.int(-1, 1), this.rng.int(-1, 1))
      return
    }
    // A friend runs to you; once close (a beggar may be in the way of the last step), it hands
    // over its gift.
    if (def.flags?.includes('friendly') && !def.visitor && dist <= 2) {
      this.thank(m)
      return
    }
    if (def.lunge && this.lungeTurn(m, dist, seesPlayer)) return
    if (def.spells && seesPlayer && dist <= 9 && this.rng.int(1, def.spells.freq) === 1) {
      this.cast(m, this.rng.pick(def.spells.list))
      return
    }
    if (dist <= 1 && def.blows.length) {
      this.monsterAttack(m)
      return
    }
    if (def.flags?.includes('stationary')) return
    if (def.erratic && this.rng.chance(def.erratic)) {
      this.stepMonster(m, this.rng.int(-1, 1), this.rng.int(-1, 1))
      return
    }
    // Follow the distance map toward the player.
    const here = this.dist[idx(this.lv, m.x, m.y)]
    let best: [number, number] | null = null
    let bestD = here < 0 ? 9999 : here
    for (const [dx, dy] of this.rng.shuffle(NEIGHBORS.slice())) {
      const nx = m.x + dx
      const ny = m.y + dy
      if (!inBounds(this.lv, nx, ny) || this.monsterAt(nx, ny) || this.encounterAt(nx, ny)) continue
      const d = this.dist[idx(this.lv, nx, ny)]
      if (d >= 0 && d < bestD) {
        bestD = d
        best = [dx, dy]
      }
    }
    if (best) this.stepMonster(m, best[0], best[1])
    else if (here < 0) this.stepMonster(m, Math.sign(p.x - m.x), Math.sign(p.y - m.y))
  }

  private stepMonster(m: Monster, dx: number, dy: number): void {
    const nx = m.x + dx
    const ny = m.y + dy
    if (nx === this.p.x && ny === this.p.y) {
      if (m.def.blows.length && m.awake) this.monsterAttack(m)
      return
    }
    const t = tileAt(this.lv, nx, ny)
    if (t === T.DOOR) {
      this.lv.tiles[idx(this.lv, nx, ny)] = T.OPEN
      if (this.canSee(nx, ny)) this.say('You see a door burst open!', C.dim)
      return
    }
    if (!isPassable(t) || t >= T.SHOP || this.monsterAt(nx, ny) || this.encounterAt(nx, ny)) return
    m.x = nx
    m.y = ny
  }

  /**
   * The lion-man and the bull-man spring (MonsterDef.lunge). From two to five squares off, in a
   * clear line, one gives its tell; on its next turn it leaps along that line to the square you
   * stood on. Still there, you take its blows twice as hard; stepped aside, it lands where you
   * stood and stumbles for a turn.
   */
  private lungeTurn(m: Monster, dist: number, seesPlayer: boolean): boolean {
    const p = this.p
    const lunge = m.def.lunge!
    const clear = (x: number, y: number) => {
      const t = tileAt(this.lv, x, y)
      return isPassable(t) && t < T.SHOP && !this.monsterAt(x, y) && !this.encounterAt(x, y)
    }
    if (m.lunge) {
      // Two actions in one of your turns (a fast mood, a slow hero) still give you the turn to react.
      if (m.lungeAt === p.turns) return true
      const [tx, ty] = m.lunge
      m.lunge = undefined
      m.lungeAt = undefined
      const trail: [number, number][] = [[m.x, m.y]]
      for (const [x, y] of lineTo(m.x, m.y, tx, ty)) {
        if ((x === p.x && y === p.y) || !clear(x, y)) break
        trail.push([x, y])
      }
      ;[m.x, m.y] = trail[trail.length - 1]
      this.emit({ t: 'bolt', path: trail, color: m.def.color })
      if (p.x === tx && p.y === ty && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 1) {
        this.styled(lunge.leap, C.bad, 'Shout')
        this.monsterAttack(m, 2)
      } else {
        this.say(lunge.miss, C.good)
        m.held = Math.max(m.held ?? 0, 1)
      }
      return true
    }
    if (!seesPlayer || dist < 2 || dist > 5 || !this.rng.chance(0.35)) return false
    if (!lineTo(m.x, m.y, p.x, p.y).every(([x, y]) => (x === p.x && y === p.y) || clear(x, y))) return false
    m.lunge = [p.x, p.y]
    m.lungeAt = p.turns
    this.styled(lunge.tell, C.warn, 'Shout')
    this.emit({ t: 'cue', text: 'Step aside!', tone: 'bad' })
    // A rest or a walk stops at the tell, so the step aside is yours to take.
    this.disturb()
    return true
  }

  /** A monster's blows; `mult` scales their dice (a spring lands twice as hard). */
  private monsterAttack(m: Monster, mult = 1): void {
    if (this.isTameDog(m)) return
    const p = this.p
    const def = m.def
    const name = this.monName(m, true)
    for (const blow of def.blows) {
      if (p.hp <= 0 || this.mode !== 'play') return
      const chance = clamp(52 + def.depth * 4 - this.playerAC(), 12, 92)
      if (!this.rng.chance(chance / 100)) {
        this.say(`${name} misses you.`, C.dim)
        continue
      }
      let dmg = blow.dice === '0' ? 0 : this.rng.roll(blow.dice) * mult
      const verb = WOLF ? BLOW_VERBS[blow.verb] ?? blow.verb : blow.verb
      if (dmg === 0 && !blow.effect) {
        this.say(`${name} ${verb} you.`, C.dim)
        continue
      }
      this.say(`${name} ${verb} you.`, C.text)
      switch (blow.effect) {
        case 'poison':
          p.fx.poison += Math.ceil(this.rng.int(3, 7) / (p.god === 'nergal' ? 2 : 1))
          this.styled('You feel very sick.', C.warn, 'Ink bleed')
          break
        case 'para':
          if (p.fx.para === 0 && this.paraImmune === 0 && !this.rng.chance(0.2 + p.lvl * 0.02)) {
            p.fx.para = this.rng.int(1, 3)
            this.say('You are paralyzed!', C.bad)
          }
          break
        case 'drain': {
          const loss = this.rng.int(5, 15) * def.depth
          p.xp = Math.max(0, p.xp - loss)
          this.say('You feel your life draining away!', C.bad)
          break
        }
        case 'fire':
          dmg += this.rng.roll('1d6')
          this.say('You are enveloped in flames!', C.warn)
          this.burnInventory('scroll', 'burns up')
          break
        case 'cold':
          this.burnInventory('potion', 'shatters')
          break
        case 'steal': {
          const amount = Math.min(p.gold, this.rng.int(10, 40) * Math.max(1, this.scaleDepth))
          if (amount > 0) {
            p.gold -= amount
            this.say('Your purse feels lighter.', C.warn)
            const spot = this.farFloor(10)
            m.x = spot[0]
            m.y = spot[1]
            this.say(`${name} touches your purse and vanishes, ${amount} gold the richer.`, C.warn)
            return
          }
          break
        }
        case 'confuse':
          p.fx.confused = Math.max(p.fx.confused, this.rng.int(2, 4))
          this.styled('You feel confused.', C.warn, 'Glitch that settles')
          break
      }
      if (def.hit && this.rng.chance(0.3)) this.sys(this.rng.pick(def.hit))
      const named = moodText(def.name, 3)
      // The whole blow, fire and all, strikes harder in a later telling.
      this.hurt(this.told(dmg), article(named, def) + named)
    }
  }

  private burnInventory(kind: 'scroll' | 'potion', verb: string): void {
    const items = this.p.inv.filter(i => i.kind === kind)
    if (!items.length || !this.rng.chance(0.15)) return
    const it = this.rng.pick(items)
    this.say(WOLF ? `One of your ${kind === 'scroll' ? 'notes' : 'pills'} is ruined!` : `One of your ${kind}s ${verb}!`, C.warn)
    this.removeOne(it)
  }

  private cast(m: Monster, spell: Spell): void {
    const p = this.p
    const name = this.monName(m, true)
    const path = lineTo(m.x, m.y, p.x, p.y)
    const named = moodText(m.def.name, 3)
    const by = article(named, m.def) + named
    switch (spell) {
      case 'missile':
        this.say(`${name} casts a magic missile.`)
        this.emit({ t: 'bolt', path, color: 0x80c0ff })
        this.hurt(this.told(this.rng.roll('2d4') + this.scaleDepth), by)
        break
      case 'frost':
        this.say(`${name} casts a frost bolt.`)
        this.emit({ t: 'bolt', path, color: 0x90e0ff })
        this.hurt(this.told(this.rng.roll('6d6')), by)
        break
      case 'breathFire':
      case 'breathCold': {
        const fire = spell === 'breathFire'
        this.say(`${name} breathes ${fire ? 'fire' : 'frost'}.`, fire ? C.warn : C.sys)
        this.emit({ t: 'bolt', path, color: fire ? 0xff6020 : 0x80d0ff })
        this.hurt(this.told(Math.min(45, Math.max(6, Math.floor(m.hp / 4)))), by)
        // A breath that kills ends there: nothing burns in a dead hero's pack after "You die."
        if (this.mode !== 'dead') this.burnInventory(fire ? 'scroll' : 'potion', fire ? 'burns up' : 'shatters')
        break
      }
      case 'heal':
        m.hp = Math.min(m.mhp, m.hp + this.rng.roll('4d6'))
        this.say(`${name} looks healthier.`)
        break
      case 'blink': {
        const spot = this.freeNear(m.x, m.y, 5)
        if (spot) {
          // Out where it stood, in where it lands.
          const seen = this.monsterVisible(m)
          const [fx, fy] = [m.x, m.y]
          m.x = spot[0]
          m.y = spot[1]
          if (seen || this.monsterVisible(m)) this.emit({ t: 'spell', spell: 'Blink out and in', x: m.x, y: m.y, fx, fy })
          this.say(`${name} blinks away.`)
        }
        break
      }
      case 'summon': {
        this.say(`${name} magically summons help!`, C.warn)
        if (this.monsterVisible(m)) this.emit({ t: 'spell', spell: 'Summoning portal', x: m.x, y: m.y })
        const n = this.rng.int(1, 2)
        for (let i = 0; i < n; i++) {
          const def = this.pickMonster(this.depth)
          const spot = this.freeNear(m.x, m.y, 2)
          if (def && spot) this.spawn(def, spot[0], spot[1], true)
        }
        break
      }
      case 'illusion': {
        // The trickster: two images of himself that cannot hurt you, and you can't tell apart.
        const image = MONSTER_BY_ID.get('enki-image')!
        let made = 0
        for (let i = 0; i < 2; i++) {
          const spot = this.freeNear(m.x, m.y, 3)
          if (spot) {
            this.spawn(image, spot[0], spot[1], true)
            made++
          }
        }
        if (made) this.say(`${name} laughs, and the water shows ${made === 1 ? 'another of him' : 'two more of him'}.`, C.sys)
        break
      }
      case 'swap': {
        const [mx, my] = [m.x, m.y]
        m.x = p.x
        m.y = p.y
        p.x = mx
        p.y = my
        this.say(`${name} trades places with you. You never saw him move.`, C.sys)
        this.scrollView(true)
        this.updateFov()
        break
      }
      case 'mind':
        this.say(`${name} gazes deep into your mind.`, C.eldritch)
        this.hurt(this.told(this.rng.roll('3d8')), by)
        if (this.rng.chance(0.4)) p.fx.confused = Math.max(p.fx.confused, 2)
        break
      case 'confuse':
        if (this.rng.chance(0.3 + p.lvl * 0.02)) this.say(`${name} casts a spell, but you resist.`, C.dim)
        else {
          p.fx.confused = Math.max(p.fx.confused, this.rng.int(2, 4))
          this.styled(`${name} casts a spell. You feel confused.`, C.warn, 'Glitch that settles', 'You feel confused.')
        }
        break
    }
  }

  // ── Inventory & items ────────────────────────────────────────────────────────────────
  openInv(purpose: InvPurpose): void {
    this.packChoice = null
    this.infoBack = null
    this.infoItem = null
    const list = this.invFiltered(purpose)
    if (purpose !== 'view' && purpose !== 'drop' && purpose !== 'ready' && !list.length) {
      this.say(
        (WOLF
          ? { quaff: 'You have nothing to take.', read: 'You have nothing to read.', wield: 'You have nothing to wield or wear.', eat: MEDS_TEXT.out, aim: 'You have nothing with charges.', use: 'You have nothing to use.', fire: 'You have nothing to fire.' }
          : { quaff: 'You have nothing to drink or eat.', read: 'You have no scrolls.', wield: 'You have nothing to wield or wear.', eat: 'You have nothing to eat.', aim: 'You have no wands.', use: 'You have nothing to use.', fire: 'You have nothing to fire.' })[purpose],
        C.dim,
      )
      return
    }
    this.invPurpose = purpose
    this.menuScroll = 0
    if (purpose === 'view' && !this.p.inv.some(i => this.invTabOf(i) === this.invTab)) {
      this.invTab = INV_TABS.find(t => this.p.inv.some(i => this.invTabOf(i) === t)) ?? 'gear'
    }
    this.mode = 'inv'
  }

  // ── Gear comparison, junk and rarity ───────────────────────────────────────────────
  /** One number per slot that says how good a piece is (average damage, AC, light radius). */
  gearScore(it: Item): number {
    const d = this.itemDef(it)
    if (d.kind === 'weapon') return avgDice(d.dice ?? '1d2') + it.dmg + it.hit * 0.3
    if (d.kind === 'armor') return (d.ac ?? 0) + it.ac
    if (d.kind === 'light') return d.radius ?? 0
    if (d.kind === 'launcher') return (d.mult ?? 1) * (2.5 + it.dmg) + it.hit * 0.3
    if (d.kind === 'wand') return it.charges > 0 ? WAND_AVG[d.effect ?? ''] ?? 5 : 0
    return 0
  }

  equipped(slot: Slot): Item | null {
    return this.p[slot]
  }

  /**
   * The strongest piece owned (worn or carried) for a slot; ties go to what is worn. In the ranged
   * slot a wand and a launcher are different tools, and so are a sling, a bow and a crossbow (each
   * fires its own ammunition), so each only competes with its own kind.
   */
  bestInSlot(slot: Slot): Item | null {
    const worn = this.equipped(slot)
    let best = worn
    for (const it of this.p.inv) {
      if (slotOf(it) !== slot || (slot === 'ranged' && worn && (it.kind !== worn.kind || !this.sameAmmo(it, worn)))) continue
      if (!best || this.gearScore(it) > this.gearScore(best)) best = it
    }
    return best
  }

  /**
   * Would this piece (in a shop, or on the floor) beat everything owned for its slot? In the
   * ranged slot a launcher only competes with launchers; wands are tools, never upgrades. Each kind
   * of launcher is its own line of upgrades: a better bow beats your bow and never your sling, and
   * a new kind is an upgrade only when you carry no launcher at all.
   */
  wouldUpgrade(it: Item): boolean {
    const slot = slotOf(it)
    if (!slot || it.kind === 'wand') return false
    const owned = [this.equipped(slot), ...this.p.inv.filter(x => slotOf(x) === slot)].filter((x): x is Item => !!x && x !== it && (slot !== 'ranged' || x.kind === it.kind))
    const rivals = it.kind === 'launcher' ? owned.filter(x => this.sameAmmo(x, it)) : owned
    if (it.kind === 'launcher' && !rivals.length) return !owned.length
    return rivals.every(x => this.gearScore(it) > this.gearScore(x))
  }

  /** Two ranged tools that are the same kind of thing: both wands, or launchers for the same ammunition. */
  sameAmmo(a: Item, b: Item): boolean {
    return a.kind !== 'launcher' || b.kind !== 'launcher' || this.itemDef(a).ammo === this.itemDef(b).ammo
  }

  /**
   * Put a newly picked-up upgrade on at once, unless it would swap the ranged slot between a
   * launcher and a wand (a different tool, not a better one). Returns true when it was put on.
   */
  autoEquip(it: Item): boolean {
    const slot = slotOf(it)
    if (!slot || !this.p.inv.includes(it) || !this.isUpgrade(it)) return false
    const worn = this.equipped(slot)
    if (slot === 'ranged' && worn && worn.kind !== it.kind) return false
    this.equip(it)
    this.emit({ t: 'cue', text: 'Upgrade equipped', tone: 'good' })
    this.emit({ t: 'upgrade', id: it.id, name: this.itemName(it), tier: this.rarity(it) })
    return true
  }

  /**
   * A grateful townsperson's gift, handed over when they reach you (or you walk up to them): a
   * piece that beats what you own if one turns up, otherwise strong potions they name for you.
   * Then they go back into the crowd. Returns true: talking takes the turn.
   */
  /**
   * Selfawarewolf: reaching her. She does not fight; she says what she says, one line a meeting,
   * and from then on going back up the stairs at the bottom is letting her go (the release ending).
   * Fighting him is the other ending.
   */
  meetHer(m: Monster): boolean {
    if (!WOLF) return false
    const p = this.p
    const talk = WOLF_TEXT.her.talk
    const n = m.talked ?? 0
    m.talked = n + 1
    if (!p.metHer) {
      p.metHer = true
      this.remember(talk[0])
    }
    this.styled(talk[Math.min(n, talk.length - 1)], 0xd8c8f0, 'Whisper')
    if (n === 0) this.say('(The stairs up are behind you.)', C.dim)
    return true
  }

  thank(m: Monster): boolean {
    // Once only: a quick friend can get a second move in the same turn after it has gone.
    const at = this.lv.monsters.indexOf(m)
    if (at < 0 || m.hp <= 0) return false
    if (WOLF && m.def.id === 'her') return this.meetHer(m)
    if (m.def.visitor) return openVisitor(this, m)
    const p = this.p
    const who = this.rng.pick(WOLF ? WOLF_TEXT.giftGivers : ['A reed-cutter', 'A servant of the E-abzu', 'A fisherman from the quay', 'A scribe\'s apprentice', 'A boatwright', 'A brewer from the house of Ninkasi'])
    const deep = Math.min(MAX_DEPTH, p.maxDepth + 2)
    let gift: Item | null = null
    for (let k = 0; k < 40 && !gift; k++) {
      const it = this.pickItem(deep)
      if (slotOf(it) && it.kind !== 'wand' && this.wouldUpgrade(it)) gift = it
    }
    if (!gift) {
      const id = this.rng.pick(p.maxDepth >= 4 ? ['ccw', 'speed', 'heroism'] : ['csw', 'heroism', 'speed'])
      gift = this.makeItem(id, 2)
      this.known.add(id)
    }
    // Gone into the crowd: off the level, and out of this turn's moves.
    m.hp = 0
    this.lv.monsters.splice(at, 1)
    if (WOLF) this.say(`${who} ${WOLF_TEXT.giftThanks.replace('{depth}', String(p.maxDepth * 50))}`, C.gold)
    else this.say(`${who} runs up, out of breath. "You went down to ${p.maxDepth * 50} ft, for all of us. Take this."`, C.gold)
    if (this.addToInv(gift)) {
      this.styled(`You receive ${this.itemName(gift)}.`, C.good, 'Rolled seal')
      this.autoEquip(gift)
    } else {
      ;[gift.x, gift.y] = [p.x, p.y]
      this.lv.items.push(gift)
      this.say(`Your pack is full, so they set ${this.itemName(gift)} at your feet.`, C.good)
    }
    this.emit({ t: 'cue', text: 'A gift', tone: 'good' })
    this.sound('pickup')
    return true
  }

  /** A carried piece that beats what is worn in its slot. */
  isUpgrade(it: Item): boolean {
    const slot = slotOf(it)
    if (!slot) return false
    const worn = this.equipped(slot)
    return this.bestInSlot(slot) === it && it !== worn && (!worn || this.gearScore(it) > this.gearScore(worn))
  }

  isJunk(it: Item): boolean {
    if (KNOWN_JUNK.has(it.id) && this.known.has(it.id)) return true
    if (it.kind === 'wand') return it.charges <= 0
    if (it.kind === 'launcher') {
      // Each kind of launcher (sling, bow, crossbow) is its own choice for the ranged slot: the
      // best one of a kind stays in Gear to switch to, and only a worse one of the same kind, worn
      // or carried, is junk. Never next to a wand.
      const ammo = this.itemDef(it).ammo
      const mine = this.gearScore(it)
      const rivals = [this.p.ranged, ...this.p.inv].filter((o): o is Item => !!o && o !== it && o.kind === 'launcher' && this.itemDef(o).ammo === ammo)
      // Ties: the worn one wins, then the one earlier in the pack.
      return rivals.some(o => {
        const theirs = this.gearScore(o)
        return theirs > mine || (theirs === mine && (o === this.p.ranged || this.p.inv.indexOf(o) < this.p.inv.indexOf(it)))
      })
    }
    if (it.kind === 'weapon' || it.kind === 'armor' || it.kind === 'light') {
      const worn = this.equipped(slotOf(it)!)
      return !!worn && worn.kind === it.kind && this.gearScore(it) < this.gearScore(worn)
    }
    return false
  }

  /** 0 common .. 4 legendary, from base depth plus enchantment (consumables: worth, once known). */
  rarity(it: Item): number {
    if (it.kind === 'gold') return 0
    const d = this.itemDef(it)
    let power: number
    if (d.kind === 'weapon' || d.kind === 'launcher') power = d.depth * 0.7 + it.hit * 0.5 + it.dmg
    else if (d.kind === 'armor') power = d.depth * 0.7 + it.ac
    else if (d.kind === 'potion' || d.kind === 'scroll') {
      if (!this.known.has(d.id) || KNOWN_JUNK.has(d.id)) return 0
      power = d.value >= 150 ? 4.5 : d.value >= 60 ? 2.5 : 0
    } else power = d.depth * 0.8
    // Legendary (named) asks more the deeper the piece's own kind: it means exceptional for where it lies.
    const named = Math.max(LOOT.namedMin, LOOT.named + (d.kind === 'weapon' || d.kind === 'launcher' || d.kind === 'armor' ? d.depth * LOOT.namedSlope : 0))
    return power >= named ? 4 : power >= 6 ? 3 : power >= 4 ? 2 : power >= 2 ? 1 : 0
  }

  invTabOf(it: Item): InvTab {
    if (this.isJunk(it)) return 'junk'
    return it.kind === 'weapon' || it.kind === 'armor' || it.kind === 'light' || it.kind === 'launcher' ? 'gear' : 'consumables'
  }

  /** Cheapest things first; equal prices keep their pack order and their original letters. */
  bySaleValue(items: readonly Item[] = this.p.inv): Item[] {
    return [...items].sort((a, b) => this.sellPrice(a) - this.sellPrice(b))
  }

  invTabItems(tab: InvTab = this.invTab): Item[] {
    const items = this.p.inv.filter(it => this.invTabOf(it) === tab)
    return tab === 'junk' ? this.bySaleValue(items) : items
  }

  /** Tab strip labels and their columns, shared by the renderer and touch input. */
  invTabStrip(): { tab: InvTab; label: string; x: number }[] {
    let x = INV_X + 3
    return INV_TABS.map((tab, i) => {
      const label = `${i + 1} ${INV_TAB_LABEL[tab]} ${this.p.inv.filter(it => this.invTabOf(it) === tab).length}`
      const at = x
      x += label.length + 4
      return { tab, label, x: at }
    })
  }

  /** What the inventory overlay shows: tabs (general view only), the rows, where they start. */
  invLayout(): { tabs: boolean; first: number; items: Item[]; more: number; actions: { key: string; label: string }[]; footer: number } {
    const tabs = this.invPurpose === 'view'
    const items = tabs ? this.invTabItems() : this.invFiltered(this.invPurpose)
    const first = this.invPurpose === 'ready' ? INV_TOP + 3 : tabs ? INV_TOP + 2 : INV_TOP
    const r = this.p.ranged
    const actions =
      tabs && this.invTab === 'junk' && items.length ? [{ key: 'D', label: `D) Drop all junk (${items.length})` }]
        : this.invPurpose === 'ready' && r ? [{ key: '0', label: '0) Keep the current ranged weapon' }]
        : this.invPurpose === 'fire' && r && this.slotReady() ? [{ key: '0', label: `0) ${r.kind === 'wand' ? 'Zap' : 'Fire'} ${this.itemName(r)}, ready${r.kind === 'wand' ? '' : ` (${this.ammoFor(r)!.qty} ${AMMO_NAME[this.itemDef(r).ammo!]})`}` }]
          : []
    // The box must fit the 30-row screen; letters still reach anything past the cut.
    const room = 30 - first - 8 - actions.length
    const shown = items.slice(0, room)
    const rows = Math.max(shown.length, 1) + actions.length
    return { tabs, first, items: shown, more: Math.max(0, items.length - room), actions, footer: first + rows + 5 }
  }

  invFiltered(purpose: InvPurpose): Item[] {
    const inv = this.p.inv
    switch (purpose) {
      // Quaff also eats, so one button (the phone's Quaff) covers both: potions first, then food.
      case 'quaff': return [...inv.filter(i => i.kind === 'potion'), ...inv.filter(i => i.kind === 'food')]
      case 'read': return inv.filter(i => i.kind === 'scroll')
      case 'wield': return inv.filter(i => slotOf(i) !== null)
      case 'ready': return inv.filter(i => i.kind === 'launcher' || i.kind === 'wand' && i.charges > 0)
      case 'drop': return this.bySaleValue(inv)
      case 'eat': return inv.filter(i => i.kind === 'food')
      case 'aim': return inv.filter(i => i.kind === 'wand')
      case 'fire': return inv.filter(i => i.kind === 'wand')
      case 'use': return inv.filter(i => i.kind === 'wand' || i.kind === 'potion' || i.kind === 'scroll' || i.kind === 'food')
      default: return inv
    }
  }

  private keyInv(k: string): void {
    this.keyInvInner(k)
    if (this.invFromStore && this.mode === 'play') {
      this.invFromStore = false
      this.mode = 'store'
    } else if (this.mode !== 'inv' && this.mode !== 'info') this.invFromStore = false
  }

  private keyInvInner(k: string): void {
    if (k === 'Escape' || k === ' ' || k === 'Enter') {
      this.mode = 'play'
      this.invInspect = false
      return
    }
    if (k === '?') {
      this.invInspect = !this.invInspect
      return
    }
    if (k === 'D' && this.invPurpose === 'view') return this.dropJunk()
    if (k === 'W') return this.openInv('ready')
    if (k === '0' && this.invPurpose === 'ready') {
      this.mode = 'play'
      return
    }
    if (k === '0' && this.invPurpose === 'fire') {
      this.mode = 'play'
      return this.fire()
    }
    if (this.invInspect && this.invAt(k)) {
      return this.inspectItem(this.invAt(k)!)
    }
    if (this.invPurpose === 'view' && ['Tab', 'ArrowRight', 'ArrowLeft', '1', '2', '3'].includes(k)) {
      const i = INV_TABS.indexOf(this.invTab)
      const n = INV_TABS.length
      this.invTab = /[123]/.test(k) ? INV_TABS[Number(k) - 1] : INV_TABS[(i + (k === 'ArrowLeft' ? n - 1 : 1)) % n]
      return
    }
    const it = this.invAt(k)
    if (!it) return
    const purpose = this.invPurpose
    if (purpose === 'drop') return this.dropFromPack(() => this.drop(it), it)
    if (purpose === 'view' && (it.kind === 'wand' || it.kind === 'launcher')) return this.inspectItem(it)
    this.mode = 'play'
    const allowed = purpose === 'view' || purpose === 'use' || this.invFiltered(purpose).includes(it)
    if (!allowed) {
      this.say('You cannot do that with that.', C.dim)
      return
    }
    // Wielding a wand readies it in the ranged slot instead of aiming it once.
    if ((purpose === 'wield' || purpose === 'ready') && slotOf(it)) return this.act(() => this.equip(it))
    this.act(() => this.useItem(it))
  }

  private inspectItem(it: Item): void {
    this.infoBack = { scroll: this.menuScroll, title: this.menuTitle, tab: this.menuTab }
    this.infoTaps = []
    this.infoItem = it
    this.mode = 'info'
    this.invInspect = false
  }

  private keyInfo(k: string): void {
    const action = this.infoItem && packVerbs(this.infoItem).find(a => a.key === k)
    if (action) return this.packCommand(this.infoItem!, action.verb)
    this.mode = 'inv'
    this.infoItem = null
    this.restorePackPage(this.infoBack)
    this.infoBack = null
  }

  private restorePackPage(page: { scroll: number; title: string; tab: number } | null): void {
    if (!page) return
    this.menuScroll = page.scroll
    this.menuTitle = page.title
    this.menuTab = page.tab
    // The next drawing clamps the old position to the remaining whole-item pages.
    this.menuPages = null
  }

  /** Dropping spends a turn, then leaves the list open unless that turn interrupted it. */
  private dropFromPack(fn: () => boolean, stack?: Item): void {
    const browsing = this.mode === 'inv' || this.mode === 'info'
    const page = this.mode === 'info' ? this.infoBack : { scroll: this.menuScroll, title: this.menuTitle, tab: this.menuTab }
    const player = this.p, level = this.lv
    this.mode = 'play'
    this.invInspect = false
    this.infoItem = null
    this.infoBack = null
    this.packChoice = null
    this.act(fn)
    if (browsing && this.mode === 'play' && this.p.hp > 0 && this.p === player && this.lv === level) {
      this.mode = 'inv'
      this.restorePackPage(page)
      // A remaining stack is still the same item; never choose a different item by its old letter.
      if (stack && this.invPurpose === 'view' && this.p.inv.includes(stack)) this.packChoice = this.invLetter(stack)
    } else this.invFromStore = false
  }

  dropJunk(): void {
    const junk = this.p.inv.filter(it => this.isJunk(it))
    if (!junk.length) return this.say('You have no junk.', C.dim)
    this.dropFromPack(() => {
      for (const it of junk) {
        this.p.inv.splice(this.p.inv.indexOf(it), 1)
        it.x = this.p.x
        it.y = this.p.y
        this.lv.items.push(it)
      }
      this.say(`You drop ${junk.length} piece${junk.length === 1 ? '' : 's'} of junk.`, C.dim)
      return true
    })
  }

  drop(it: Item): boolean {
    if (!this.p.inv.includes(it)) return false
    const one = stackable(it) && it.qty > 1 ? { ...it, qty: 1 } : it
    if (one === it) this.p.inv.splice(this.p.inv.indexOf(it), 1)
    else it.qty--
    one.x = this.p.x
    one.y = this.p.y
    this.lv.items.push(one)
    this.say(`You drop ${this.itemName(one)}.`)
    return true
  }

  useItem(it: Item): boolean {
    const d = this.itemDef(it)
    const p = this.p
    switch (d.kind) {
      case 'weapon':
      case 'armor':
      case 'light':
      case 'launcher':
        return this.equip(it)
      case 'food':
        p.food = Math.min(FOOD_MAX, p.food + (d.food ?? 1000))
        this.removeOne(it)
        if (WOLF && p.mood) {
          // Food is the medication: it steadies the cycle and pulls you toward level now.
          dose(p.mood)
          this.say(MEDS_TEXT.taken, C.good)
          return true
        }
        this.say(d.id === 'slimemold' ? 'That tastes good. Slightly of copper.' : 'That tastes good.')
        if (p.food >= FOOD_MAX - 200) this.say('You are full.', C.dim)
        return true
      case 'potion':
        this.removeOne(it)
        this.sound('quaff')
        this.identify(d)
        this.applyEffect(d.effect!)
        return true
      case 'scroll':
        if (this.depth > 0 && this.p.light === null) {
          this.say('You have no light to read by.', C.dim)
          return false
        }
        if (d.effect === 'nanni') {
          this.known.add(d.id)
          this.styled(NANNI_LINES[0], C.sys, 'Carved in clay')
          for (const line of NANNI_LINES.slice(1)) this.say(line, C.text)
          return true
        }
        this.removeOne(it)
        this.sound('magic')
        this.identify(d)
        this.applyEffect(d.effect!)
        return true
      case 'wand':
        if (it.charges <= 0) {
          this.say(WOLF ? 'It has no charges left.' : 'The wand has no charges left.', C.dim)
          return true
        }
        this.pendingWand = it
        this.mode = 'dir'
        return false
      default:
        return false
    }
  }

  /** Puts an item in its slot, returning what was there to the pack. */
  equip(it: Item): boolean {
    const p = this.p
    const slot = slotOf(it)
    const at = p.inv.indexOf(it)
    if (!slot || p[slot] === it || at < 0) return false
    const old = p[slot]
    p.inv.splice(at, 1)
    p[slot] = it
    if (old && !this.addToInv(old)) p.inv.push(old)
    const verb = slot === 'weapon' ? 'wielding' : slot === 'armor' ? 'wearing' : slot === 'light' ? 'using' : 'ready to fire'
    this.say(`You are ${verb} ${this.itemName(it)}.`)
    if (slot === 'ranged') this.say(`${this.rangedStatus(it)}. f fires it; W changes it.`, C.dim)
    if (slot === 'light') this.updateFov()
    return true
  }

  /**
   * f: fire the ranged slot. A wand zaps; a launcher shoots matching ammo from the pack. A launcher
   * with no ammunition first gives way to a carried one that has some (rearm).
   */
  fire(): void {
    this.rearm()
    const r = this.p.ranged
    if (!r) return this.say(WOLF ? 'You have nothing ready to fire. W chooses what to ready.' : 'You have nothing ready to fire. Press W to ready a sling, bow or wand.', C.dim, 'ammo')
    this.aimRanged(r)
  }

  /** Aim this tool once. It stays in its current slot or in the pack. */
  private aimRanged(r: Item): boolean {
    if (r.kind === 'wand') {
      if (r.charges <= 0) {
        this.say(WOLF ? 'It has no charges left.' : 'The wand has no charges left.', C.dim)
        return false
      }
    } else if (r.kind !== 'launcher') return false
    else if (!this.ammoFor(r)) {
      this.say(`You have no ${AMMO_NAME[this.itemDef(r).ammo!]} for your ${this.itemDef(r).name}.`, C.dim, 'ammo')
      return false
    }
    this.pendingWand = r.kind === 'wand' ? r : null
    this.pendingShot = r.kind === 'launcher' ? r : null
    this.pendingSpell = null
    this.mode = 'dir'
    return true
  }

  /**
   * What 5 fires when the ranged slot is not ready: the cheapest aimed incantation you can afford
   * (spell points come back), else the weakest wand in the pack that has charges, so the strong
   * ones are kept for when you choose them.
   */
  quickShot(): { spell: SpellDef } | { wand: Item } | null {
    const sp = this.p.sp ?? 0
    // The last bolt you chose, while you can afford it; else the cheapest.
    const last = this.againSpell()
    const spell = (last?.aimed && last.cost <= sp ? last : null) ?? this.knownSpells().filter(s => s.aimed && s.cost <= sp).sort((a, b) => a.cost - b.cost)[0]
    if (spell) return { spell }
    const strength = (it: Item) => WAND_AVG[this.itemDef(it).effect ?? ''] ?? 5
    const wand = this.p.inv.filter(i => i.kind === 'wand' && i.charges > 0).sort((a, b) => strength(a) - strength(b))[0]
    return wand ? { wand } : null
  }

  /**
   * True when f can fire now: the ranged slot holds a wand with charges or a launcher with its
   * ammo, or it holds a dry launcher (or nothing) and f would ready a carried launcher that has some.
   */
  readyToFire(): boolean {
    const r = this.p.ranged
    return this.slotReady() || ((!r || r.kind === 'launcher') && !!this.spareLauncher())
  }

  /** The ranged slot itself can fire: a wand with charges, or a launcher with its ammunition. */
  private slotReady(): boolean {
    const r = this.p.ranged
    return !!r && (r.kind === 'wand' ? r.charges > 0 : !!this.ammoFor(r))
  }

  /** The best launcher in the pack that has ammunition, if any. */
  private spareLauncher(): Item | null {
    return this.p.inv.filter(i => i.kind === 'launcher' && !!this.ammoFor(i)).reduce<Item | null>((b, i) => (!b || this.gearScore(i) > this.gearScore(b) ? i : b), null)
  }

  /**
   * Never left holding a launcher with nothing to shoot: when the one ready has no ammunition (or
   * nothing is ready), the best carried launcher that has some takes its place, at no cost in
   * time. A wand in hand is left alone. True when it switched.
   */
  rearm(): boolean {
    const p = this.p
    const r = p.ranged
    if (r && (r.kind !== 'launcher' || this.ammoFor(r))) return false
    const next = this.spareLauncher()
    if (!next) return false
    p.inv.splice(p.inv.indexOf(next), 1)
    p.ranged = next
    if (r && !this.addToInv(r)) p.inv.push(r)
    const left = `${this.ammoFor(next)!.qty} ${AMMO_NAME[this.itemDef(next).ammo!]}`
    this.say(r ? `Your ${this.itemDef(r).name} has no ${AMMO_NAME[this.itemDef(r).ammo!]}; you ready your ${this.itemName(next)}: ${left}.` : `You ready your ${this.itemName(next)}: ${left}.`)
    return true
  }

  /** What this ranged tool can spend: its own charges, or matching ammunition in the pack. */
  rangedStatus(it: Item | null = this.p.ranged): string {
    if (!it) return 'Nothing ready; choose a ranged weapon.'
    if (it.kind === 'wand') return `${it.charges} charge${it.charges === 1 ? '' : 's'}`
    const d = this.itemDef(it)
    return `${this.ammoFor(it)?.qty ?? 0} ${AMMO_NAME[d.ammo!]} · x${d.mult ?? 1} damage`
  }

  rangedPerk(): string {
    return WOLF ? '' : this.classDef.rangedPerk
  }

  /** Training changes the rolled damage once; every shot or charge still costs exactly one. */
  private rangedDamage(base: number, kind: 'wand' | 'launcher'): number {
    const bonus = WOLF ? 0 : kind === 'wand' ? this.classDef.wandDamageBonus : this.classDef.launcherDamageBonus
    return Math.max(1, Math.round(base * (1 + bonus)))
  }

  /**
   * v (and the phone's Fire button): pick what to fire, the way you pick a potion to quaff: the
   * ready launcher or wand, or any wand in the pack. With only one choice it aims straight away.
   */
  chooseFire(): void {
    this.rearm()
    const wands = this.invFiltered('fire')
    const ready = this.readyToFire()
    if ((ready ? 1 : 0) + wands.length <= 1) {
      if (ready || !wands.length) return this.fire()
      this.useItem(wands[0])
      return
    }
    this.invPurpose = 'fire'
    this.mode = 'inv'
  }

  ammoFor(launcher: Item): Item | undefined {
    const type = this.itemDef(launcher).ammo
    return this.p.inv.find(i => i.kind === 'ammo' && this.itemDef(i).ammo === type)
  }

  /** One shot from a launcher: to-hit like melee at range, ammo dice times the multiplier. */
  shoot(launcher: Item, dx: number, dy: number): boolean {
    const ammo = this.ammoFor(launcher)
    if (!ammo) return false
    const ld = this.itemDef(launcher)
    const ad = this.itemDef(ammo)
    this.removeOne(ammo)
    this.sound('miss')
    const path = boltPath(this.lv, this.p.x, this.p.y, dx, dy, 18)
    let end = path.length
    let target: Monster | undefined
    for (let i = 0; i < path.length; i++) {
      target = this.monsterAt(path[i][0], path[i][1])
      if (target) {
        end = i + 1
        break
      }
    }
    this.emit({ t: 'bolt', path: path.slice(0, end), color: ad.color })
    const name = ad.name.toLowerCase()
    if (target && !this.tameDog(target)) {
      const chance = clamp(60 + 3 * this.p.lvl + launcher.hit + ammo.hit - target.def.ac - cheb(target, this.p), 8, 95)
      if (this.rng.chance(chance / 100)) {
        const dmg = this.rangedDamage((this.rng.roll(ad.dice!) + ammo.dmg + launcher.dmg) * (ld.mult ?? 1), 'launcher')
        this.say(`The ${name} hits ${this.monName(target)}.`)
        this.emit({ t: 'hit', x: target.x, y: target.y, color: ad.color })
        this.damageMonster(target, dmg)
      } else this.say(`The ${name} misses ${this.monName(target)}.`, C.dim)
    }
    // Most ammo survives the shot and lands where it stopped; walking over it picks it back up.
    const [lx, ly] = end > 0 ? path[end - 1] : [this.p.x, this.p.y]
    if (this.rng.chance(0.65) && isPassable(tileAt(this.lv, lx, ly))) this.lv.items.push({ ...ammo, qty: 1, x: lx, y: ly })
    // That was the last of it: the next launcher with ammunition comes to hand.
    if (this.p.ranged === launcher && !this.ammoFor(launcher)) this.rearm()
    return true
  }

  /** A known potion's name: "a Potion of Healing", or what it is plainly called (Salt Water, a Spoiled Potion). */
  potionCalled(d: ItemDef, n: number | string = 1): string {
    const called = WOLF ? undefined : d.called
    if (called) return n === 1 ? called.one : called.many.replace('#', String(n))
    return n === 1 ? `a Potion of ${d.name}` : `${n} Potions of ${d.name}`
  }

  private identify(d: ItemDef): void {
    if (this.known.has(d.id)) return
    this.known.add(d.id)
    const what = d.kind === 'potion' ? this.potionCalled(d) : `a Scroll of ${d.name}`
    this.say(`It was ${what}.`, C.dim)
    // The name settles on the message line without its article.
    this.emit({ t: 'identify', text: what.replace(/^an? /, ''), color: d.kind === 'potion' ? 0x9fd0ff : 0xf0dca8 })
  }

  /** The nearest monster in view, for "f again" and the phone's Nearest button. */
  /**
   * The nearest monster you can actually hit from here: in sight, within reach, and the first
   * thing on a clear line to it (straight, diagonal or any angle; walls and other monsters block).
   */
  nearestTarget(): Monster | undefined {
    const reach = this.pendingShot ? 18 : 14
    const lined = this.aimsLauncher()
    return this.lv.monsters
      // Never a friend: Fire again and the phone's Nearest pass over a visitor or a well-wisher.
      .filter(m => m.hp > 0 && !this.isTameDog(m) && !m.def.flags?.includes('friendly') && this.canSee(m.x, m.y) && (!lined || onEightLines(m.x - this.p.x, m.y - this.p.y)) && this.clearShot(m, reach))
      .sort((a, b) => cheb(a, this.p) - cheb(b, this.p))[0]
  }

  /**
   * Whether the shot being aimed (or the one f would take) comes from a bow, sling or crossbow. A
   * launcher shoots only straight or diagonally, as in Moria: the archer steps into line first.
   * Wands and incantations keep any angle.
   */
  aimsLauncher(): boolean {
    if (this.pendingShot) return true
    if (this.pendingWand || this.pendingSpell) return false
    return this.p?.ranged?.kind !== 'wand' && this.readyToFire()
  }

  /** A bolt from you toward `m` reaches it before any wall or other monster. */
  private clearShot(m: Monster, reach: number): boolean {
    for (const [x, y] of boltPath(this.lv, this.p.x, this.p.y, m.x - this.p.x, m.y - this.p.y, reach)) {
      if (x === m.x && y === m.y) return true
      if (this.monsterAt(x, y)) return false
    }
    return false
  }

  private keyDir(k: string, shift = false, ctrl = false): void {
    const it = this.pendingWand
    const shot = this.pendingShot
    const spell = this.pendingSpell
    const cancel = () => {
      this.mode = 'play'
      this.pendingWand = null
      this.pendingShot = null
      this.pendingSpell = null
    }
    if (k === 'Escape' || (!it && !shot && !spell)) return cancel()
    let dir = ctrl ? undefined : DIRS[k]
    // f or v again (or ' * t) aims at the nearest monster in view.
    if (!dir && !ctrl && (k === "'" || k === '*' || k === 't' || k === 'f' || k === 'v')) {
      const target = this.nearestTarget()
      if (!target) return this.say(shot ? 'Nothing in line: a bow, sling or crossbow shoots only straight or diagonally. Step into line, pick a direction, or cancel.' : 'Nothing in sight you could hit from here. Pick a direction, or cancel.', C.dim)
      // Along the true line to it, not just the nearest of the eight directions.
      dir = [target.x - this.p.x, target.y - this.p.y]
    }
    // Another command drops the aim and does that instead, so no button is dead while aiming.
    if (!dir && (ctrl || AIM_PASS.has(k))) {
      cancel()
      return this.keyPlay(k, shift, ctrl)
    }
    if (!dir) return
    this.mode = 'play'
    this.pendingWand = null
    this.pendingShot = null
    this.pendingSpell = null
    if (spell) this.act(() => this.incant(spell, dir[0], dir[1]))
    else if (shot) this.act(() => this.shoot(shot, dir[0], dir[1]))
    else this.act(() => this.zap(it!, dir[0], dir[1]))
  }

  zap(it: Item, dx: number, dy: number): boolean {
    const d = this.itemDef(it)
    it.charges--
    this.sound('magic')
    const path = boltPath(this.lv, this.p.x, this.p.y, dx, dy, 14)
    const color = d.color
    let hitAt = path.length
    let target: Monster | undefined
    for (let i = 0; i < path.length; i++) {
      target = this.monsterAt(path[i][0], path[i][1])
      if (target) {
        hitAt = i + 1
        break
      }
    }
    this.emit({ t: 'bolt', path: path.slice(0, hitAt), color })
    // A wand's own look where its bolt ends (the magic missile is just its bolt).
    const looks: Record<string, string> = { frost: 'Frost', lightning: 'Lightning (Adad)', stink: 'Poison cloud' }
    const stop = path[Math.max(0, hitAt - 1)]
    for (const e of d.fuse ?? [d.effect!]) if (looks[e] && stop) this.emit({ t: 'spell', spell: looks[e], x: stop[0], y: stop[1], fx: this.p.x, fy: this.p.y })
    const dice: Record<string, string> = { missile: '3d4', stink: '12', lightning: '4d8', frost: '6d8' }
    // A fused wand rolls both of its wands, and now and then bucks back at you instead.
    const roll = () => (d.fuse ? d.fuse : [d.effect!]).reduce((n, e) => n + this.rng.roll(dice[e] ?? '2d4'), 0)
    if (d.fuse && this.rng.chance(BACKFIRE)) {
      this.styled(`The Wand of ${d.name} bucks in your hand.`, C.warn, 'Shout')
      this.hurt(Math.ceil(this.rangedDamage(roll(), 'wand') / 2), `a Wand of ${d.name}`)
    } else if (target && !this.tameDog(target)) {
      this.say(`The ${d.name.toLowerCase().replace(/s$/, '')} hits ${this.monName(target)}.`)
      this.emit({ t: 'hit', x: target.x, y: target.y, color })
      this.damageMonster(target, this.rangedDamage(roll(), 'wand'))
    } else if (!target) this.say('The bolt fizzles into the dark.', C.dim)
    if (it.charges <= 0) this.spendWand(it)
    return true
  }

  /**
   * An empty wand is gone: it crumbles out of the pack, or out of your hand, and if it was the one
   * ready to fire, the best thing left that can fire takes its place (a charged wand first, then a
   * launcher you have ammunition for). Nothing empty is ever left to fire or to sort through.
   */
  spendWand(it: Item): void {
    const p = this.p
    const held = p.ranged === it
    if (held) p.ranged = null
    else {
      const at = p.inv.indexOf(it)
      if (at < 0) return
      p.inv.splice(at, 1)
    }
    this.styled(`The Wand of ${this.itemDef(it).name} crumbles to dust, its last charge spent.`, C.dim, 'Cracking tablet')
    if (!held) return
    const next = this.nextToFire()
    if (next) {
      p.inv.splice(p.inv.indexOf(next), 1)
      p.ranged = next
      this.say(`You ready ${this.itemName(next)}.`)
    }
  }

  /** What in the pack could take the ranged slot and fire now: the best charged wand, else the best launcher with ammunition. */
  private nextToFire(): Item | null {
    const wands = this.p.inv.filter(i => i.kind === 'wand' && i.charges > 0)
    const bows = this.p.inv.filter(i => i.kind === 'launcher' && !!this.ammoFor(i))
    const best = (list: Item[]) => list.reduce<Item | null>((b, i) => (!b || this.gearScore(i) > this.gearScore(b) ? i : b), null)
    return best(wands) ?? best(bows)
  }

  private applyEffect(e: string): void {
    const p = this.p
    // Each potion and scroll plays its own effect from the lab's spellbook, around you.
    const around = (spell: string, power?: number) => this.emit({ t: 'spell', spell, x: p.x, y: p.y, ...(power === undefined ? {} : { power }) })
    const heal = (n: number, msg: string, power?: number) => {
      p.hp = Math.min(p.mhp, p.hp + n)
      this.say(msg, C.good)
      // Gula, the healer, blooms around you, wider and brighter the stronger the potion.
      if (power !== undefined) around('Healing bloom (Gula)', power)
    }
    switch (e) {
      case 'heal15': heal(15, 'You feel better.', 0.33); p.fx.poison = Math.max(0, p.fx.poison - 3); break
      case 'heal40': heal(40, 'You feel much better.', 0.66); p.fx.poison = 0; p.fx.confused = 0; break
      case 'heal100': heal(100, 'You feel very good.', 1); p.fx.poison = 0; p.fx.confused = 0; break
      // Ištar, goddess of war, lets her stars fall around you.
      case 'hero': p.fx.hero += this.rng.int(25, 40); heal(10, 'You feel like a killing machine!'); around("Ištar's starfall"); break
      // Marduk's winds carry you.
      case 'speed': p.fx.haste += this.rng.int(20, 30); this.say('You feel yourself moving faster!', C.good); around("Marduk's storm"); break
      case 'enlight':
        this.magicMap(99)
        this.styled('An image of your surroundings forms in your mind.', this.depth >= 7 ? C.eldritch : C.sys, 'Hex dump')
        around('Gaze of Šamaš', 1)
        break
      case 'poison': p.fx.poison += p.god === 'nergal' ? 5 : 10; this.styled('You feel very sick.', C.warn, 'Ink bleed'); around('Poison cloud'); break
      case 'sleep':
        if (this.paraImmune) this.say('You yawn.', C.dim)
        else { p.fx.para = 3; this.say('You fall asleep.', C.warn); around('Shadow of Ereškigal') }
        break
      case 'caravan': {
        if (this.depth === 0) {
          this.say('The caravans are all in Eridu already. The letter crumbles.', C.dim)
          break
        }
        if (this.lv.monsters.some(m => m.def.visitor === 'caravan')) {
          this.say('A caravan is already on this level.', C.dim)
          break
        }
        const m = placeVisitor(this, 'caravan', [p.x, p.y])
        if (m) {
          this.emit({ t: 'spell', spell: 'Summoning portal', x: m.x, y: m.y })
          this.say('Bells, and donkeys: a caravan merchant comes around the corner.', C.good)
        }
        else this.say('There is no room here for a caravan. The letter crumbles.', C.dim)
        break
      }
      case 'salt': p.food = Math.min(p.food, 400); this.say(WOLF ? 'It makes you throw up!' : 'The potion makes you vomit!', C.warn); around("Tiamat's flood"); break
      case 'phase': this.teleportPlayer(4, 10); this.styled('You feel yanked sideways.', C.sys, 'Scatter and reform'); break
      case 'teleport': this.teleportPlayer(20, 99); this.styled('You feel yourself yanked across the level.', C.sys, 'Scatter and reform'); break
      case 'light': {
        const r = this.lv.room[idx(this.lv, p.x, p.y)]
        for (let i = 0; i < this.lv.lit.length; i++) if (r >= 0 && this.lv.room[i] === r) this.lv.lit[i] = 1
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (inBounds(this.lv, p.x + dx, p.y + dy)) this.lv.lit[idx(this.lv, p.x + dx, p.y + dy)] = 1
        this.say('You are surrounded by a white light.', C.good)
        this.updateFov()
        around('Šamaš flare')
        break
      }
      case 'map': this.magicMap(30); this.styled(WOLF ? WOLF_LINES.map : 'You sense the dungeon around you.', C.good, 'Hex dump'); around('Gaze of Šamaš', 0.5); break
      case 'recall':
        // Reading the word wakes the house's obelisk to this hero.
        if (!WOLF && this.town.obelisk && !p.attuned) this.say('Beside your door, the obelisk hums once: it knows you now.', C.eldritch)
        p.attuned = true
        if (p.fx.recall) { p.fx.recall = 0; this.say('A tension leaves the air around you.', C.dim) }
        else if (this.depth === 0 && p.maxDepth === 0) this.say('Nothing happens. There is nowhere to return to yet.', C.dim)
        else {
          // Moria's word of recall: a random delay, but you see it count down (the status line).
          p.fx.recall = this.rng.int(15, 30)
          const to = this.depth > 0 ? `up to ${this.townName()}` : `down to ${Math.max(1, p.maxDepth) * 50} ft`
          this.say(`The air about you becomes charged. In ${p.fx.recall} turns you will be pulled ${to}.`, C.sys, 'recall')
        }
        break
      case 'enchWeapon':
        if (!p.weapon) this.say('You feel a sense of loss.', C.dim)
        else {
          if (this.rng.chance(0.5)) p.weapon.hit++
          else p.weapon.dmg++
          this.styled(`Your ${this.itemDef(p.weapon).name} glows faintly.`, C.good, 'Glint')
          around('Šamaš flare')
        }
        break
      case 'enchArmor':
        if (!p.armor) this.say('You feel a sense of loss.', C.dim)
        else { p.armor.ac++; this.styled(`Your ${this.itemDef(p.armor).name} glows faintly.`, C.good, 'Glint'); around('Šamaš flare') }
        break
      case 'aggravate':
        for (const m of this.lv.monsters) m.awake = true
        this.say('There is a high pitched humming noise.', C.warn)
        around('Earthquake')
        break
      case 'bless': p.fx.bless += this.rng.int(12, 24); this.say('You feel righteous!', C.good); around('Ward of Asalluhi'); break
    }
  }

  magicMap(r: number): void {
    const lv = this.lv
    for (let y = 0; y < lv.h; y++) {
      for (let x = 0; x < lv.w; x++) {
        if (Math.max(Math.abs(x - this.p.x), Math.abs(y - this.p.y)) > r) continue
        const t = lv.tiles[idx(lv, x, y)] as T
        if (t === T.WALL || t === T.PERM) {
          let nearFloor = false
          for (const [dx, dy] of NEIGHBORS) if (isPassable(tileAt(lv, x + dx, y + dy)) || tileAt(lv, x + dx, y + dy) === T.DOOR) nearFloor = true
          if (!nearFloor) continue
        }
        lv.seen[idx(lv, x, y)] = 1
      }
    }
  }

  /** Phase Door and Teleportation: the floor folds in where you stood and opens where you land (Blink out and in). */
  private teleportPlayer(min: number, max: number): void {
    const [fx, fy] = [this.p.x, this.p.y]
    for (let i = 0; i < 300; i++) {
      const [x, y] = this.randomFloor(this.lv)
      const d = Math.max(Math.abs(x - this.p.x), Math.abs(y - this.p.y))
      if (d >= min && d <= max) {
        this.p.x = x
        this.p.y = y
        break
      }
    }
    this.updateFov()
    if (this.p.x !== fx || this.p.y !== fy) this.emit({ t: 'spell', spell: 'Blink out and in', x: this.p.x, y: this.p.y, fx, fy })
  }

  // ── Stores ───────────────────────────────────────────────────────────────────────────
  sellPrice(it: Item): number {
    const d = this.itemDef(it)
    if ((d.kind === 'potion' || d.kind === 'scroll') && !this.known.has(d.id)) return Math.floor(d.value / 4)
    // Cursed (negative) enchantments lower the price, but a sale never costs the seller gold.
    return Math.max(0, Math.floor(d.value / 2) + (it.hit + it.dmg + it.ac) * 15)
  }

  private keyStore(k: string): void {
    this.msgMark = this.msgs.length
    // I: your pack and what you wear, without leaving the shop (letters there are for selling).
    if (k === 'I') {
      this.invFromStore = true
      this.openInv('view')
      return
    }
    // /: the item guide, to read what a thing does before buying it.
    if (k === '/' && !WOLF) return this.openGuide('store')
    const pending = this.tutorial.pending
    buildingKey(this, k)
    this.clearStaleTip()
    if (pending !== this.tutorial.pending && this.tutorialOwner) this.emit({ t: 'save', quiet: true })
  }

  /** The pack was opened from a shop: closing it, or using something, goes back to the shop. */
  invFromStore = false

  /** A store tab tapped on a phone: Buy (Take at home) or Sell (Store), never a toggle. */
  setStoreTab(sell: boolean): void {
    if (this.mode !== 'store') return
    this.storeSell = sell
  }

  /** Item choices shared by the phone's bar and the keyboard's About box. */
  packCommand(it: Item, verb: PackVerb): void {
    if (this.mode !== 'inv' && this.mode !== 'info') return
    if (!this.p.inv.includes(it)) return
    if (verb === 'drop') return this.dropFromPack(() => this.drop(it), it)
    if (verb === 'aim') {
      if (this.aimRanged(it)) {
        this.infoItem = null
        this.infoBack = null
        this.packChoice = null
        this.invFromStore = false
      }
      return
    }
    this.mode = 'play'
    this.invInspect = false
    this.infoItem = null
    this.infoBack = null
    this.packChoice = null
    if (verb === 'ready' && slotOf(it)) this.act(() => this.equip(it))
    else this.act(() => this.useItem(it))
    // Opened from a shop: back to the shop.
    if (this.invFromStore && this.mode === 'play') {
      this.invFromStore = false
      this.mode = 'store'
    }
  }

  // ── Renderer feed ────────────────────────────────────────────────────────────────────
  presentation(): Presentation {
    const inGame = this.mode !== 'title' && this.mode !== 'name' && this.mode !== 'history' && this.mode !== 'lesson' && this.mode !== 'lookinfo' && this.mode !== 'encounter' && this.mode !== 'journal' && !!this.lv
    const depth = inGame ? this.depth : 0
    const chaos = this.mode === 'history' || this.mode === 'lesson' || this.mode === 'lookinfo' || this.mode === 'encounter' || this.mode === 'journal' || this.prefs.cleanDisplay ? 0 : this.mode === 'won' ? 0.04 : inGame ? themeFor(depth).chaos : 0.12
    const res: Presentation = { depth: this.mode === 'won' ? 0 : depth, chaos, player: [54, 15], attractors: [], embers: [], movers: [], loot: [], eyes: [], boss: null }
    if (!inGame) return res
    res.player = [this.cellX(this.p.x), this.cellY(this.p.y)]
    res.movers.push({ id: 0, x: this.cellX(this.p.x), y: this.cellY(this.p.y), glyph: '@', color: 0xffffff })
    for (const it of this.lv.items) {
      if (it.kind === 'gold' || !this.visible[idx(this.lv, it.x, it.y)]) continue
      const tier = this.rarity(it)
      const upgrade = this.wouldUpgrade(it)
      if (tier >= 3 || upgrade) res.loot.push({ x: this.cellX(it.x), y: this.cellY(it.y), color: RARITY_COLOR[tier], tier, upgrade })
    }
    for (const m of this.lv.monsters) {
      if (m.hp <= 0 || !this.monsterVisible(m)) continue
      const cx = this.cellX(m.x)
      const cy = this.cellY(m.y)
      if (this.mode === 'won') break
      res.movers.push({ id: m.uid, x: cx, y: cy, glyph: this.monsterGlyph(m), color: m.def.color })
      if (m.def.fx === 'void') res.attractors.push({ x: cx, y: cy, s: 1 })
      if (m.def.fx === 'embers') res.embers.push({ x: cx, y: cy, color: m.def.color })
      if (m.def.fx === 'eye') res.eyes.push({ x: cx, y: cy })
      // Enki keeps his giant behind the glass and the walls' chill, but no ring or lens of his
      // own: his look is the water-bearer's pose, drawn by his monster style.
      if (m.def.flags?.includes('boss')) res.boss = { x: cx, y: cy }
    }
    return res
  }
}

// ── helpers ──────────────────────────────────────────────────────────────────────────
/** What a saved run leaves when it is given up for a new one: as a death would, with the house. */
function estateOf(d: SaveData): Estate {
  const house: House | undefined = WOLF || !d.town ? undefined : { town: d.town, flavors: d.flavors, known: d.known }
  return { name: d.p.name, gold: d.town?.bank ?? 0, xp: d.p.xp, lvl: d.p.lvl, ...(house && { house }) }
}

function newRunId(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return Array.from({ length: 4 }, () => Math.floor(Math.random() * 2 ** 32).toString(16).padStart(8, '0')).join('-')
  }
}

/** The stairs question on the message line, with the columns of its two answers (for taps). */
export function stairsPrompt(g: Game): { text: string; yes: [number, number]; no: [number, number] } {
  const to = g.stairsTarget()
  const below = g.p?.below ?? 0
  const where = WOLF ? themeFor(to).title : below ? g.stairsDir === 'down' ? `Kigal ${below + 1}, ${kigalFeet(below + 1)} ft` : below === 1 ? g.townName() : `Kigal ${below - 1}, ${kigalFeet(below - 1)} ft` : to === 0 ? g.townName() : `${to * 50} ft`
  const ask = WOLF ? `Continue to ${where}?` : g.stairsDir === 'down' ? `Stairs down to ${where}.` : `Stairs up to ${where}.`
  const yes = WOLF ? '[Enter] Go' : g.stairsDir === 'down' ? '[Enter] Descend' : '[Enter] Climb'
  const no = '[Esc] Stay'
  const yesAt = ask.length + 2
  const noAt = yesAt + yes.length + 3
  return { text: `${ask}  ${yes}   ${no}`, yes: [yesAt, yesAt + yes.length], no: [noAt, noAt + no.length] }
}

/** Commands that, pressed while aiming, cancel the aim and run (direction keys aim instead). */
const AIM_PASS = new Set(['i', 'q', 'r', 'w', 'W', 'E', 'x', 'd', 'a', 'z', 'c', 'g', ',', '<', '>', 'R', 'M', '?'])
const NEIGHBORS: [number, number][] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]
const KIND_ORDER = ['weapon', 'armor', 'light', 'launcher', 'wand', 'ammo', 'scroll', 'potion', 'food']
const AMMO_NAME: Record<string, string> = WOLF ? { shot: 'ball bearings', arrow: 'nails', bolt: 'flare cartridges' } : { shot: 'iron shots', arrow: 'arrows', bolt: 'bolts' }

function stackable(it: Item): boolean {
  return it.kind === 'potion' || it.kind === 'scroll' || it.kind === 'food' || it.kind === 'ammo'
}

function weightedIndex(rng: Rng, weights: number[]): number {
  const total = weights.reduce((a, b) => a + b, 0)
  let r = rng.next() * total
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]
    if (r <= 0) return i
  }
  return weights.length - 1
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

/** A god's share rounds up to a whole point; tiny rounding errors must not add another. */
function withBoon(base: number, bonus: number): number {
  return Math.ceil(base * (1 + bonus) - 1e-9)
}

function cheb(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
}

function sign(n: number): string {
  return n >= 0 ? `+${n}` : String(n)
}

function article(word: string, def?: MonsterDef): string {
  if (def?.flags?.includes('unique') || (WOLF && def?.flags?.includes('illusion'))) return ''
  return /^[aeiou]/i.test(word) ? 'an ' : 'a '
}

function goldName(n: number): string {
  return n < 30 ? 'copper' : n < 80 ? 'silver' : n < 200 ? 'gold' : n < 400 ? 'electrum' : 'lapis lazuli'
}
