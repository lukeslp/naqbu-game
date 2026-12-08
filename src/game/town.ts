import { WOLF_EFFECT_TEXT } from './packs/wolf/vocabulary'
/**
 * The town: its per-run layout seed, the buildings in it, shop stock that restocks on every
 * return and improves with the player's level and each shop's patronage, the bank, the home
 * (storage), and the occasional special building.
 *
 * Every building screen is a `Menu`: lines of text, each optionally bound to the key that acts
 * on it. The renderer draws the menu and touch input taps its rows, so the two never disagree.
 */
import type { Rng } from '../core/rng'
import { EFFECT_TEXT, ITEMS, ITEM_BY_ID, STORES } from './data/items'
import { themeFor } from './data/levels'
import { C, RARITY_COLOR, mealWords, type Game } from './game'
import { WOLF } from './pack'
import type { Item } from './types'
import { CARAVAN_MARKUP, NANNI_DISCOUNT, closeVisitor, visitorBuilding, visitorKey, visitorMenu } from './visitors'

export type BuildingKind = 'shop' | 'home' | 'bank' | 'market' | 'enchanter' | 'sage' | 'obelisk' | 'stele' | 'ganzir' | 'alchemist' | 'smith' | 'caravan'
export type SpecialKind = 'market' | 'enchanter' | 'sage'

export interface Building {
  /** Door number on the map (the digit drawn in the doorway). */
  n: number
  kind: BuildingKind
  name: string
  sign: string
  owner: string
}

export const HOME: Building = { n: 7, kind: 'home', name: 'Your Home', sign: 'HOME', owner: 'Your own four walls, and a stout lock.' }
/**
 * The obelisk the home can raise in Eridu (Naqbu): it stands outside like a door of its own (the
 * map's ▲), and touching it sends you back down to where you last left the dungeon.
 */
export const OBELISK: Building = { n: 10, kind: 'obelisk', name: 'The Obelisk', sign: '', owner: "Black stone, cut with your house's name." }
/**
 * The house's stele in the plaza (Naqbu): a narû, the standing stone on which Mesopotamian kings
 * had their deeds cut. It rises after a victory and names every hero of the house who brought the
 * me home, and the telling the story is on now.
 */
export const STELE: Building = { n: 14, kind: 'stele', name: 'The Stele of the House', sign: '', owner: 'A narû of black stone, cut with those who brought the me home.' }

/**
 * The Ganzir (Naqbu): in Inanna's Descent, the gate of the underworld, the first of seven. It opens
 * in the plaza once the house has slain Enki, onto the Kigal: an endless descent beneath the
 * Abzu, each level harder than the last and each built in the likeness of a place above.
 */
export const GANZIR: Building = { n: 15, kind: 'ganzir', name: 'The Ganzir', sign: '', owner: 'The gate of the Kigal, open since Enki fell.' }

/**
 * The Kigal, per level: monsters' hit points, the force of their blows and spells, and
 * experience; and how often the Ganzir remembers a level the house reached (it opens onto each
 * fifth). Found gear carries a bonus of half the level, rounded down. Its monsters ease in: levels 1
 * and 2 draw them as 300 ft does (`start`, a depth), each two levels after one place deeper, the
 * deepest kinds from level 7 on (measured: bot winners went a median of 6-7 levels down, against 2-3
 * when the deepest kinds came from level 1).
 */
export const BELOW = { hp: 0.12, harm: 0.08, xp: 0.1, every: 5, start: 6 }

/**
 * The brutal way down, chosen at the Ganzir (named plainly: the 200 ft level is already the Road of
 * No Return): the deepest kinds from its first level, the hit points and
 * force climbing twice as fast a level (`climb`), twice the extra crowd, half again the
 * experience, and twice the gear bonus. The house keeps its own record and gates for it.
 */
export const BRUTAL = { climb: 2, crowd: 2, xp: 1.5, gear: 2 }

/** How deep a level of the Kigal lies, going on below the Abzu's 500 ft at 50 ft a level. */
export const kigalFeet = (level: number) => 500 + 50 * Math.max(1, level)

/** The place above whose likeness a level of the Kigal wears: 50 ft to 450 ft, then round again. */
export const belowPlace = (level: number) => ((Math.max(1, level) - 1) % 9) + 1

/** One victory of the house, cut into its stele. */
export interface Victor {
  name: string
  cls: string
  lvl: number
  turns: number
  /** Which telling it was won in: 1 for the first. */
  telling: number
}

/** Each victory tells the story again, harder: at most this many times over. */
export const TELLINGS_MAX = 5
/**
 * Per telling: the shallowest depth the dungeon's monsters come from (`floor` levels a victory
 * past 50 ft, so the first floors hold what lived further down and an heir's head start meets
 * a fight), how many levels deeper every level's monsters come from (`deeper`), their hit
 * points, the force of their blows and spells, and experience.
 */
export const TELLING = { floor: 2, deeper: 0, hp: 0.15, harm: 0.1, xp: 0.1 }
const TABLET = ['I', 'II', 'III', 'IV', 'V', 'VI']
/** "Tablet III": the telling a story is on, as the epics were numbered by their tablets. */
export const tabletName = (telling: number) => `Tablet ${TABLET[Math.min(telling, TABLET.length - 1)]}`

/** A victor as the stele's line gives them, within a menu line (MENU_LINE_MAX): the turns go first, then the name is cut. */
export function victorLine(v: Victor): string {
  const head = `${tabletName(v.telling - 1)}: `, who = `, ${v.cls === 'asipu' ? 'āšipu' : 'warrior'}, level ${v.lvl}`, turns = `, ${v.turns.toLocaleString('en-US')} turns`
  if ((head + v.name + who + turns).length <= MENU_LINE_MAX) return head + v.name + who + turns
  const room = MENU_LINE_MAX - head.length - who.length
  return head + (v.name.length > room ? `${v.name.slice(0, room - 1)}.` : v.name) + who
}
export const BANK: Building = { n: 8, kind: 'bank', name: 'House of Egibi', sign: 'BANK', owner: 'Itti-Marduk-balāṭu, of the house of Egibi' }
export const SPECIALS: Record<SpecialKind, Building> = {
  market: { n: 9, kind: 'market', name: 'Black Market', sign: 'BLACK MKT', owner: 'A hooded figure who gives no name' },
  enchanter: { n: 9, kind: 'enchanter', name: "Enchanters' Guild", sign: 'ENCHANTER', owner: 'Ninagal-ibni, journeyman of the Guild' },
  sage: { n: 9, kind: 'sage', name: "The Sage's Tower", sign: 'SAGE', owner: 'Adapa the Sage, who knows a little of everything' },
}

/** Who identifies things: the Sage, or Selfawarewolf's therapist (her name, without the note after it). */
const sageName = () => (WOLF ? SPECIALS.sage.owner.split(',')[0] : 'the Sage')
export const SHOP_SIGNS = ['GENERAL', 'ARMORY', 'WEAPONS', 'TEMPLE', 'ALCHEMY', 'MAGIC']

/** Gold spent at a shop unlocks its tiers: deeper stock, better enchantments, a discount. */
export const PATRON_STEPS = [0, 250, 900, 2500]
export const PATRON_TITLES = ['Stranger', 'Regular', 'Valued', 'Friend of the house']
export const BANK_RATES = [0.03, 0.05, 0.08, 0.12]
export const BANK_UPGRADE = [400, 1500, 4000]
export const HOME_SLOTS = [6, 10, 14, 20]
export const HOME_UPGRADE = [250, 900, 2500]
/** Pack slots before the house buys a bigger pack; scrolls take none. */
export const MAX_INV = 22
/** Pack slots (scrolls take none), and what each bigger pack costs at home. The house keeps it. */
export const PACK_SLOTS = [MAX_INV, 26, 30, 34]
export const PACK_UPGRADE = [500, 1500, 4000]
export const OBELISK_COST = 3000
const MARKET_MARKUP = 2.5
export const AMMO_BUNDLE = 10

export interface TownState {
  /** One layout per run: the town is the same place every time you come back up. */
  seed: number
  special: SpecialKind | null
  stock: Record<number, Item[]>
  spent: Record<number, number>
  bank: number
  bankTier: number
  home: Item[]
  homeTier: number
  /** Deepest level already rewarded with a restock and interest (missing in older saves). */
  paidDepth?: number
  /** Deepest level already thanked with a gift from the town (missing in older saves). */
  giftDepth?: number
  /** Bigger packs bought at home (an index into PACK_SLOTS; missing means none). */
  packTier?: number
  /** The home has raised the obelisk (Naqbu). */
  obelisk?: boolean
  /** Ea-nasir has been handed Nanni's tablet: the house pays less at the Magic Shop (Naqbu). */
  nanni?: boolean
  /** The house's victories, cut into its stele; each makes the next telling harder (Naqbu). */
  victors?: Victor[]
  /** The deepest level of the Kigal anyone of the house has reached (Naqbu). */
  deepestBelow?: number
  /** The deepest level of the Kigal the house has reached the brutal way. */
  deepestBrutal?: number
}

/** Which special building the plaza's lot holds, if any: rolled for each run, and again as the town restocks. */
export function rollSpecial(rng: Rng): SpecialKind | null {
  const r = rng.next()
  return r < 0.15 ? 'market' : r < 0.3 ? 'enchanter' : r < 0.45 ? 'sage' : null
}

export function newTown(rng: Rng): TownState {
  const special = rollSpecial(rng)
  return { seed: rng.int(1, 2 ** 30), special, stock: {}, spent: {}, bank: 0, bankTier: 0, home: [], homeTier: 0 }
}

/** Shops 1-6, the home and the bank always; the special building only in some runs. */
export function townBuildings(town: TownState): Building[] {
  const shops: Building[] = STORES.map((s, i) => ({ n: s.n, kind: 'shop', name: s.name, sign: SHOP_SIGNS[i], owner: s.owner }))
  return [...shops, HOME, BANK, ...(town.special ? [SPECIALS[town.special]] : [])]
}

export function buildingAt(town: TownState, n: number): Building {
  if (n === OBELISK.n) return OBELISK
  if (n === STELE.n) return STELE
  if (n === GANZIR.n) return GANZIR
  const visitor = visitorBuilding(n)
  if (visitor) return visitor
  return townBuildings(town).find(b => b.n === n) ?? townBuildings(town)[0]
}

export function patronTier(town: TownState, n: number): number {
  const spent = town.spent[n] ?? 0
  let t = 0
  for (let i = 0; i < PATRON_STEPS.length; i++) if (spent >= PATRON_STEPS[i]) t = i
  return t
}

/** Fresh shelves, called on every return to town. Better goods follow the player down. */
export function restock(g: Game): void {
  const town = g.town
  const p = g.p
  const reach = Math.max(p.maxDepth, Math.floor(p.lvl / 2))
  for (const s of STORES) {
    const tier = patronTier(town, s.n)
    // Even a new town sells starter-grade gear up to about 150 ft; deeper goods follow the player.
    const cap = 3 + Math.floor(reach * 0.7) + tier
    const pool = s.pool.filter(id => ITEM_BY_ID.get(id)!.depth <= cap)
    // Shelves hold ten (keys 1-9 and 0 in the menu): staples first, then what fits.
    const extra = Math.min(pool.length, 3 + g.rng.int(0, 1) + tier, Math.max(0, 10 - s.staples.length))
    const picks = g.rng.shuffle([...pool]).slice(0, extra)
    const ids = [...s.staples, ...picks].sort((a, b) => ITEM_BY_ID.get(a)!.value - ITEM_BY_ID.get(b)!.value)
    town.stock[s.n] = ids.map(id => shopItem(g, id, reach, tier))
  }
  if (town.special === 'market') {
    // Pieces found only in the dungeon stay there, even on the Black Market.
    const pool = ITEMS.filter(d => d.freq > 0 && !d.found && d.depth <= reach + 3 && d.depth >= Math.max(1, reach - 1))
    town.stock[9] = g.rng.shuffle([...pool]).slice(0, 5).map(d => shopItem(g, d.id, reach + 3, 3))
  }
}

function shopItem(g: Game, id: string, reach: number, tier: number): Item {
  const it = g.makeItem(id)
  const d = ITEM_BY_ID.get(id)!
  if ((d.kind === 'weapon' || d.kind === 'armor' || d.kind === 'launcher') && g.rng.chance(0.12 + tier * 0.12 + g.p.lvl * 0.015)) {
    const top = 1 + Math.floor((reach + tier) / 2)
    if (d.kind === 'armor') it.ac = g.rng.int(1, top)
    else {
      it.hit = g.rng.int(0, top)
      it.dmg = g.rng.int(1, top)
    }
  }
  // Named (legendary) pieces are found, never bought: a shop's best stops at epic.
  while (g.rarity(it) >= 4 && (it.ac > 0 || it.dmg > 0 || it.hit > 0)) {
    if (it.ac > 0) it.ac--
    else if (it.dmg >= it.hit && it.dmg > 0) it.dmg--
    else it.hit--
  }
  return it
}

export function buyPrice(g: Game, it: Item, b: Building): number {
  const d = ITEM_BY_ID.get(it.id)!
  // Ammo is sold by the bundle of AMMO_BUNDLE.
  const base = (d.value + (it.hit + it.dmg + it.ac) * 40) * (d.kind === 'ammo' ? AMMO_BUNDLE : 1)
  if (b.kind === 'market') return Math.ceil(base * MARKET_MARKUP)
  if (b.kind === 'caravan') return Math.ceil(base * CARAVAN_MARKUP)
  // Ea-nasir, once he has Nanni's tablet, charges the house a little less. Copper is not discussed.
  const nanni = b.n === 6 && g.town.nanni ? NANNI_DISCOUNT : 0
  return Math.max(1, Math.round(base * (1 - 0.05 * patronTier(g.town, b.n) - nanni)))
}

/** Interest on the balance each time the player comes back up. */
export function payInterest(g: Game): void {
  const t = g.town
  if (t.bank <= 0) return
  const interest = Math.floor(t.bank * BANK_RATES[t.bankTier])
  if (interest <= 0) return
  t.bank += interest
  g.say(`The bank credits you ${interest} gold in interest.`, C.gold)
}

export function enchantCost(it: Item): number {
  const bonus = it.kind === 'armor' ? it.ac : it.hit + it.dmg
  return 80 + bonus * bonus * 40
}

export function identifyCost(it: Item): number {
  return 20 + Math.floor(ITEM_BY_ID.get(it.id)!.value / 2)
}

/** Lines that explain an item; used by the pack's inspect view and the sage. */
export function describeItem(g: Game, it: Item): string[] {
  const d = ITEM_BY_ID.get(it.id)!
  const lines: string[] = []
  const effect = WOLF ? WOLF_EFFECT_TEXT[d.effect!] ?? EFFECT_TEXT[d.effect!] : EFFECT_TEXT[d.effect!]
  const tier = g.rarity(it)
  const tierName = ['Common', 'Fine', 'Rare', 'Epic', 'Legendary'][tier]
  if (d.kind === 'weapon') {
    lines.push(`Weapon, ${d.dice} damage${it.hit || it.dmg ? `, ${it.hit >= 0 ? '+' : ''}${it.hit} to hit, ${it.dmg >= 0 ? '+' : ''}${it.dmg} damage` : ''}.`)
    lines.push(`About ${g.gearScore(it).toFixed(1)} damage a blow.`)
  } else if (d.kind === 'armor') {
    lines.push(`Armor, ${(d.ac ?? 0) + it.ac} armor class.`)
  } else if (d.kind === 'light') {
    lines.push(`Light source, radius ${d.radius}.`)
  } else if (d.kind === 'launcher') {
    lines.push(`Launcher, x${d.mult} damage. Fires ${WOLF ? d.ammo === 'shot' ? 'ball bearings' : d.ammo === 'arrow' ? 'nails' : 'flare cartridges' : d.ammo === 'shot' ? 'iron shots' : d.ammo + 's'}.`, `About ${g.gearScore(it).toFixed(1)} damage a shot. ${g.rangedStatus(it)}.`, 'Equip makes this your Fire weapon. Aim once keeps your current equipment.')
  } else if (d.kind === 'ammo') {
    lines.push(`Ammunition, ${d.dice} damage, for ${WOLF ? d.ammo === 'shot' ? 'a slingshot' : d.ammo === 'arrow' ? 'a nail gun' : 'a flare gun' : d.ammo === 'shot' ? 'a sling' : d.ammo === 'arrow' ? 'a bow' : 'a crossbow'}.`, 'Most shots can be picked up again.')
  } else if (d.kind === 'food') {
    lines.push(WOLF ? `Medication reserve: about ${d.food ?? 0} turns. Taking it steadies the mood toward Even.` : `Food: ${mealWords(d.food ?? 0)}, about ${Math.round((d.food ?? 0) / 10) * 10} turns. You hold three meals at most; healing eats into them.`)
  } else if (d.kind === 'wand') {
    lines.push(`${effect} ${it.charges} charge${it.charges === 1 ? '' : 's'} left.`, 'Equip makes this your Fire weapon. Aim once keeps your current equipment.')
  } else if (g.known.has(d.id)) {
    lines.push(effect)
  } else {
    lines.push(`You do not know what this ${d.kind} does yet.`)
    lines.push(d.kind === 'potion' ? WOLF ? 'A purchase identifies these; Dr. Imani can also explain them.' : 'Drink one to find out, or ask a Sage.' : 'Read one to find out, or ask a Sage.')
  }
  const slot = d.kind === 'launcher' || d.kind === 'wand' ? 'ranged' : d.kind === 'weapon' || d.kind === 'armor' || d.kind === 'light' ? d.kind : null
  if (slot) {
    const worn = g.p[slot]
    if (worn && worn !== it) {
      const diff = g.gearScore(it) - g.gearScore(worn)
      lines.push(diff > 0 ? `Better than your ${ITEM_BY_ID.get(worn.id)!.name} (+${diff.toFixed(1)}).` : diff < 0 ? `Worse than your ${ITEM_BY_ID.get(worn.id)!.name} (${diff.toFixed(1)}).` : `As good as your ${ITEM_BY_ID.get(worn.id)!.name}.`)
    }
  }
  lines.push(`${tierName}. Sells for about ${g.sellPrice(it)} gold.`)
  return lines.map(line => g.fmt(line))
}

// ── Menus ─────────────────────────────────────────────────────────────────────────────
export interface MenuLine {
  text: string
  color?: number
  right?: string
  rightColor?: number
  /** A short note drawn just left of `right` (e.g. how many the player already has). */
  note?: string
  /** The piece would beat everything you own for its slot. */
  upgrade?: boolean
  /** Item glyph and color drawn before the text. */
  glyph?: { ch: string; color: number; tier: number }
  /** The key this row sends when tapped. */
  key?: string
}

export interface Menu {
  title: string
  sub: string
  /** Shown above the list; tapping it sends Tab. */
  tabs?: { labels: string[]; on: number }
  lines: MenuLine[]
  hint: string
}

/** Building screen geometry, shared by the renderer and touch input. */
export const MENU_BOX = { x: 14, y: 2, h: 27 }
export const MENU_TABS_ROW = 5
export const MENU_LINES_TOP = 7
export const MENU_MAX_LINES = 16
/** The longest plain line a desktop shop box shows (view.ts drawStore cuts at COLS - MENU_BOX.x - 12), and its subtitle. */
export const MENU_LINE_MAX = 54
export const MENU_SUB_MAX = 62

const digitKey = (i: number) => (i < 9 ? String(i + 1) : '0')
const itemGlyph = (g: Game, it: Item) => ({ ch: ITEM_BY_ID.get(it.id)!.glyph, color: g.itemColor(it), tier: g.rarity(it) })

export function buildingMenu(g: Game): Menu {
  const menu = rawBuildingMenu(g)
  if (!WOLF) return menu
  return { ...menu, sub: g.fmt(menu.sub), hint: g.fmt(menu.hint), lines: menu.lines.map(line => ({ ...line, text: g.fmt(line.text), ...(line.note ? { note: g.fmt(line.note) } : {}) })) }
}

function rawBuildingMenu(g: Game): Menu {
  const town = g.town
  const b = buildingAt(town, g.storeN)
  const gold = (n: number) => `${n}`.padStart(6)
  const junk = g.p.inv.filter(it => g.isJunk(it))
  const junkValue = junk.reduce((n, it) => n + g.sellPrice(it) * it.qty, 0)
  if (b.kind === 'alchemist' || b.kind === 'smith') return visitorMenu(g, b)
  if (b.kind === 'shop' || b.kind === 'market' || b.kind === 'caravan') {
    const tier = patronTier(town, b.n)
    const sub = b.kind === 'market' ? `${b.owner}. Steep prices, real goods.`
      : b.kind === 'caravan' ? `${b.owner}. Caravan prices; he buys as well.`
      : `${b.owner} · ${PATRON_TITLES[tier]}${tier ? ` (${tier * 5}% off)` : ''}${b.n === 6 && town.nanni ? ' · will not discuss copper' : ''}`
    const lines: MenuLine[] = []
    if (!g.storeSell) {
      const stock = town.stock[b.n] ?? []
      stock.slice(0, 10).forEach((it, i) => {
        const price = buyPrice(g, it, b)
        const t = g.rarity(it)
        const have = g.p.inv.filter(x => x.id === it.id).reduce((n, x) => n + x.qty, 0) +
          ([g.p.weapon, g.p.armor, g.p.light, g.p.ranged].some(x => x?.id === it.id) ? 1 : 0)
        const upgrade = g.wouldUpgrade(it)
        lines.push({
          note: upgrade ? 'upgrade' : have ? `have ${have}` : undefined,
          upgrade,
          text: `${digitKey(i)}) ${g.itemName(it.kind === 'ammo' ? { ...it, qty: AMMO_BUNDLE } : it, true)}`.slice(0, 50), glyph: itemGlyph(g, it), key: digitKey(i),
          color: g.p.gold >= price ? (t ? RARITY_COLOR[t] : C.text) : C.dim, right: gold(price), rightColor: g.p.gold >= price ? C.gold : C.dim,
        })
      })
      if (!stock.length) lines.push({ text: 'The shelves are bare.', color: C.dim })
    } else {
      g.bySaleValue().forEach(it => {
        const price = g.sellPrice(it)
        lines.push({
          text: `${g.invLetter(it)}) ${g.itemName(it)}`.slice(0, 50), glyph: itemGlyph(g, it), key: g.invLetter(it),
          color: g.isJunk(it) ? C.dim : price ? C.text : C.dim, right: gold(price), rightColor: price ? C.gold : C.dim,
        })
      })
      if (!g.p.inv.length) lines.push({ text: 'You have nothing to sell.', color: C.dim })
    }
    if (junk.length) lines.push({ text: '' }, { text: `J) Sell all junk (${junk.length} item${junk.length === 1 ? '' : 's'})`, key: 'J', color: C.good, right: gold(junkValue), rightColor: C.gold })
    const tablet = b.n === 6 && b.kind === 'shop' && !WOLF && !town.nanni && g.p.inv.some(it => it.id === 'nanni')
    if (tablet && !g.storeSell) lines.push({ text: '' }, { text: 'P) Give Ea-nasir the tablet from Nanni', key: 'P', color: C.gold })
    if (b.kind === 'shop' && tier < PATRON_STEPS.length - 1) {
      lines.push({ text: '' }, { text: `Spend ${PATRON_STEPS[tier + 1] - (town.spent[b.n] ?? 0)} more here to become ${PATRON_TITLES[tier + 1]}.`, color: C.dim })
    }
    return { title: b.kind === 'caravan' ? b.name : `${b.n}. ${b.name}`, sub, tabs: { labels: ['1-9 Buy', 'Letters Sell'], on: g.storeSell ? 1 : 0 }, lines, hint: 'TAB buy/sell · I your pack · J sell junk · ESC leave' }
  }
  if (b.kind === 'home') {
    const slots = HOME_SLOTS[town.homeTier]
    const lines: MenuLine[] = []
    if (!g.storeSell) {
      town.home.forEach((it, i) => lines.push({ text: `${String.fromCharCode(97 + i)}) ${g.itemName(it)}`.slice(0, 50), glyph: itemGlyph(g, it), key: String.fromCharCode(97 + i), color: C.text }))
      if (!town.home.length) lines.push({ text: 'Nothing is stored here yet.', color: C.dim })
    } else {
      g.p.inv.forEach(it => lines.push({ text: `${g.invLetter(it)}) ${g.itemName(it)}`.slice(0, 50), glyph: itemGlyph(g, it), key: g.invLetter(it), color: C.text }))
      if (!g.p.inv.length) lines.push({ text: 'You are carrying nothing.', color: C.dim })
    }
    lines.push({ text: '' })
    if (town.homeTier < HOME_UPGRADE.length) {
      const cost = HOME_UPGRADE[town.homeTier]
      lines.push({ text: `U) Build more shelves (${slots} -> ${HOME_SLOTS[town.homeTier + 1]} slots)`, key: 'U', color: g.p.gold >= cost ? C.good : C.dim, right: gold(cost), rightColor: C.gold })
    }
    const pack = town.packTier ?? 0
    if (pack < PACK_UPGRADE.length) {
      const cost = PACK_UPGRADE[pack]
      lines.push({ text: `P) A bigger pack (${PACK_SLOTS[pack]} -> ${PACK_SLOTS[pack + 1]} slots)`, key: 'P', color: g.p.gold >= cost ? C.good : C.dim, right: gold(cost), rightColor: C.gold })
    }
    if (!WOLF && !town.obelisk) {
      lines.push({ text: 'O) Raise an obelisk that sends you back down', key: 'O', color: g.p.gold >= OBELISK_COST ? C.good : C.dim, right: gold(OBELISK_COST), rightColor: C.gold })
    }
    return { title: `${b.n}. ${b.name}`, sub: `${b.owner} ${town.home.length}/${slots} slots used.`, tabs: { labels: ['Take', 'Store'], on: g.storeSell ? 1 : 0 }, lines, hint: 'TAB take/store · letter moves an item · ESC leave' }
  }
  if (b.kind === 'ganzir') {
    const deepest = town.deepestBelow ?? 0, brutal = town.deepestBrutal ?? 0
    const gate = Math.floor(deepest / BELOW.every) * BELOW.every
    const brutalGate = Math.floor(brutal / BELOW.every) * BELOW.every
    const levels = (n: number) => `${n} level${n === 1 ? '' : 's'}`
    const lines: MenuLine[] = [
      // Two whole sentences: a phone rewraps each line on its own, so none may break mid-sentence.
      { text: 'Below the Abzu, the descent goes on without end.', color: C.dim },
      { text: 'Each level is harder, built like a place above.', color: C.dim },
      { text: '' },
      { text: '1) Go down into the Kigal, level 1', key: '1', color: C.good },
      ...(gate >= BELOW.every ? [{ text: `2) Go down to level ${gate}, the deepest gate passed`, key: '2', color: C.good }] : []),
      { text: '3) Go down the brutal way, level 1', key: '3', color: C.bad },
      ...(brutalGate >= BELOW.every ? [{ text: `4) Go down the brutal way, level ${brutalGate}`, key: '4', color: C.bad }] : []),
      { text: '   The worst at once, twice as steep, for more.', color: C.dim },
      { text: '' },
      { text: deepest ? `The house has gone ${levels(deepest)} below.` : 'No one of the house has gone below yet.', color: C.dim },
      ...(brutal ? [{ text: `The brutal way: ${levels(brutal)}.`, color: C.dim }] : []),
    ]
    const keys = ['1', ...(gate >= BELOW.every ? ['2'] : []), '3', ...(brutalGate >= BELOW.every ? ['4'] : [])]
    return { title: b.name, sub: b.owner, lines, hint: `${keys.join(', ')} go down · ESC leave` }
  }
  if (b.kind === 'stele') {
    const all = town.victors ?? []
    const victors = all.slice(-10)
    const k = g.telling
    const lines: MenuLine[] = [
      ...(all.length > victors.length ? [{ text: `...and ${all.length - victors.length} earlier, worn smooth.`, color: C.dim }] : []),
      ...victors.map((v, i) => ({ text: victorLine(v), color: i === victors.length - 1 ? C.gold : C.text })),
      { text: '' },
      { text: `The story is told again, now on ${tabletName(k)}:`, color: C.ui },
      { text: k ? `floors draw their monsters as ${Math.min(450, 50 * (1 + TELLING.floor * k))} ft does, or deeper;` : 'as it was first told.', color: C.dim },
      ...(k ? [{ text: `they have ${Math.round(TELLING.hp * k * 100)}% more hit points and strike ${Math.round(TELLING.harm * k * 100)}% harder;`, color: C.dim }] : []),
      ...(k ? [{ text: `experience comes ${Math.round(TELLING.xp * k * 100)}% faster.`, color: C.dim }] : []),
    ]
    return { title: b.name, sub: b.owner, lines, hint: 'ESC leave' }
  }
  if (b.kind === 'obelisk') {
    const d = g.p.attuned ? g.p.returnDepth ?? 0 : 0
    const lines: MenuLine[] = !g.p.attuned
      ? [{ text: 'The stone is cold under your hand. It does not know you yet.', color: C.dim }, { text: 'Read a Scroll of Recall once, and it will answer you.', color: C.dim }]
      : d
      ? [{ text: `1) Go back down to ${themeFor(d).title} (${d * 50} ft)`, key: '1', color: C.good }, { text: 'It remembers where you last left the dark.', color: C.dim }]
      : [{ text: 'It remembers no descent of yours yet.', color: C.dim }, { text: 'Go down, and come back up.', color: C.dim }]
    return { title: b.name, sub: b.owner, lines, hint: d ? '1 go down · ESC leave' : 'ESC leave' }
  }
  if (b.kind === 'bank') {
    const rate = Math.round(BANK_RATES[town.bankTier] * 100)
    const lines: MenuLine[] = [
      { text: `Balance: ${town.bank} gold`, color: C.gold },
      { text: `Earns ${rate}% each time you return to town.`, color: C.dim },
      { text: 'Gold in the vault is safe from thieves.', color: C.dim },
      { text: '' },
      { text: '1) Deposit 100 gold', key: '1', color: g.p.gold >= 100 ? C.text : C.dim },
      { text: '2) Deposit everything you carry', key: '2', color: g.p.gold > 0 ? C.text : C.dim },
      { text: '3) Withdraw 100 gold', key: '3', color: town.bank >= 100 ? C.text : C.dim },
      { text: '4) Withdraw everything', key: '4', color: town.bank > 0 ? C.text : C.dim },
    ]
    if (town.bankTier < BANK_UPGRADE.length) {
      const cost = BANK_UPGRADE[town.bankTier]
      lines.push({ text: '' }, { text: `5) Upgrade your vault (${rate}% -> ${Math.round(BANK_RATES[town.bankTier + 1] * 100)}% interest)`, key: '5', color: town.bank + g.p.gold >= cost ? C.good : C.dim, right: gold(cost), rightColor: C.gold, note: 'paid from the vault' })
    }
    return { title: `${b.n}. ${b.name}`, sub: b.owner, lines, hint: 'number chooses · ESC leave' }
  }
  if (b.kind === 'enchanter') {
    const lines: MenuLine[] = [{ text: 'A permanent +1 to what you wield or wear.', color: C.dim }, { text: 'No failures, no refunds.', color: C.dim }, { text: '' }]
    const slot = (key: string, label: string, it: Item | null) => {
      if (!it) return lines.push({ text: `${key}) ${label}: nothing equipped`, color: C.dim })
      const cost = enchantCost(it)
      lines.push({ text: `${key}) ${label}: ${g.itemName(it)}`.slice(0, 50), glyph: itemGlyph(g, it), key, color: g.p.gold >= cost ? C.text : C.dim, right: gold(cost), rightColor: C.gold })
    }
    slot('1', 'Enchant weapon', g.p.weapon)
    slot('2', 'Enchant armor', g.p.armor)
    return { title: `${b.n}. ${b.name}`, sub: b.owner, lines, hint: 'number chooses · ESC leave' }
  }
  // Sage: identify unknown potions and scrolls (identifying one identifies them all).
  const unknown = g.p.inv.filter(it => (it.kind === 'potion' || it.kind === 'scroll') && !g.known.has(it.id))
  const lines: MenuLine[] = [{ text: WOLF ? `Show ${sageName()} an unknown pill or note` : 'Show the Sage an unknown potion or scroll', color: C.dim }, { text: 'and learn what every one like it does.', color: C.dim }, { text: '' }]
  unknown.forEach(it => {
    const cost = identifyCost(it)
    lines.push({ text: `${g.invLetter(it)}) ${g.itemName(it)}`.slice(0, 50), glyph: itemGlyph(g, it), key: g.invLetter(it), color: g.p.gold >= cost ? C.text : C.dim, right: gold(cost), rightColor: C.gold })
  })
  if (!unknown.length) lines.push({ text: 'You carry nothing the Sage could teach you about.', color: C.dim })
  return { title: `${b.n}. ${b.name}`, sub: b.owner, lines, hint: 'letter asks · ESC leave' }
}

// ── Actions ───────────────────────────────────────────────────────────────────────────
export function buildingKey(g: Game, k: string): void {
  const town = g.town
  const b = buildingAt(town, g.storeN)
  const p = g.p
  if (b.kind === 'alchemist' || b.kind === 'smith') {
    visitorKey(g, b, k)
    return
  }
  if (k === 'Escape' || k === 'Enter') {
    if (b.kind === 'caravan') closeVisitor(g)
    g.mode = 'play'
    return
  }
  const trades = b.kind === 'shop' || b.kind === 'market' || b.kind === 'caravan'
  const tabbed = trades || b.kind === 'home'
  if (tabbed && (k === 'Tab' || k === 'ArrowLeft' || k === 'ArrowRight')) {
    g.storeSell = !g.storeSell
    return
  }
  // In the buy list, s still switches to selling: items there are numbered, so it is free.
  if (trades && !g.storeSell && k === 's') {
    g.storeSell = true
    return
  }
  if (trades && k === 'J') return sellJunk(g, b)
  if (b.n === 6 && b.kind === 'shop' && k === 'P' && !g.storeSell && !WOLF && !town.nanni) {
    const tablet = p.inv.find(it => it.id === 'nanni')
    if (!tablet) return
    p.inv.splice(p.inv.indexOf(tablet), 1)
    town.nanni = true
    g.sound('buy')
    g.say('Ea-nasir reads the tablet. He turns it face down.', C.dim)
    return g.say('From now on your house pays a tenth less here. Copper is not mentioned.', C.gold)
  }
  if (trades) {
    if (!g.storeSell) {
      const i = k === '0' ? 9 : /^[1-9]$/.test(k) ? Number(k) - 1 : -1
      const it = (town.stock[b.n] ?? [])[i]
      if (!it) return
      const price = buyPrice(g, it, b)
      if (p.gold < price) return g.say('You do not have enough gold.', C.warn)
      const bought = { ...it, qty: it.kind === 'ammo' ? AMMO_BUNDLE : 1 }
      if (!g.addToInv(bought)) return g.say('You cannot carry that many items.', C.warn)
      g.known.add(it.id)
      p.gold -= price
      town.spent[b.n] = (town.spent[b.n] ?? 0) + price
      if (it.qty > 1) it.qty--
      else if (!STORES[b.n - 1]?.staples.includes(it.id)) town.stock[b.n].splice(i, 1)
      g.sound('buy')
      g.say(`You bought ${g.itemName(bought)} for ${price} gold.`, C.gold)
      // Gear better than what you have on goes straight on.
      const held = p.inv.find(x => x === bought)
      if (held && held.kind !== 'wand' && held.kind !== 'ammo') g.autoEquip(held)
      const before = patronTier(town, b.n)
      if (b.kind === 'shop' && before > 0 && (town.spent[b.n] - price) < PATRON_STEPS[before]) g.say(`${b.owner.split(' ')[0]} now counts you a ${PATRON_TITLES[before]}.`, C.good)
      return
    }
    const it = invByLetter(g, k)
    if (!it) return
    const price = g.sellPrice(it)
    if (price <= 0) return g.say(`${b.owner.split(' ')[0]} wrinkles their nose. "No thank you."`, C.dim)
    g.removeOne(it)
    p.gold += price
    g.sound('buy')
    return g.say(`You sell it for ${price} gold.`, C.gold)
  }
  if (b.kind === 'ganzir') {
    const gate = Math.floor((town.deepestBelow ?? 0) / BELOW.every) * BELOW.every
    const brutalGate = Math.floor((town.deepestBrutal ?? 0) / BELOW.every) * BELOW.every
    if (k === '1') return g.enterGanzir(1, false)
    if (k === '2' && gate >= BELOW.every) return g.enterGanzir(gate, false)
    if (k === '3') return g.enterGanzir(1, true)
    if (k === '4' && brutalGate >= BELOW.every) return g.enterGanzir(brutalGate, true)
    return
  }
  if (b.kind === 'obelisk') {
    if (k !== '1' || !p.returnDepth || !p.attuned) return
    g.mode = 'play'
    return g.obeliskDown()
  }
  if (b.kind === 'home') {
    if (k === 'P') {
      const tier = town.packTier ?? 0
      const cost = PACK_UPGRADE[tier]
      if (cost === undefined) return
      if (p.gold < cost) return g.say('You cannot afford the leatherworker.', C.warn)
      p.gold -= cost
      town.packTier = tier + 1
      g.sound('buy')
      return g.say(`The leatherworker sews you a bigger pack. It holds ${PACK_SLOTS[tier + 1]} things now, and scrolls weigh nothing.`, C.good)
    }
    if (k === 'O' && !WOLF && !town.obelisk) {
      if (p.gold < OBELISK_COST) return g.say('You cannot afford the masons.', C.warn)
      p.gold -= OBELISK_COST
      town.obelisk = true
      g.placeObelisk()
      g.sound('buy')
      return g.say('Masons raise an obelisk of black stone beside your door. Touch it to go back down.', C.good)
    }
    if (k === 'U') {
      const cost = HOME_UPGRADE[town.homeTier]
      if (cost === undefined) return
      if (p.gold < cost) return g.say('You cannot afford the carpenter.', C.warn)
      p.gold -= cost
      town.homeTier++
      g.sound('buy')
      return g.say(`New shelves go up. Your home now holds ${HOME_SLOTS[town.homeTier]} items.`, C.good)
    }
    if (!g.storeSell) {
      const it = /^[a-z]$/.test(k) ? town.home[k.charCodeAt(0) - 97] : undefined
      if (!it) return
      if (!g.addToInv({ ...it })) return g.say('You cannot carry any more.', C.warn)
      town.home.splice(town.home.indexOf(it), 1)
      g.sound('pickup')
      return g.say(`You take ${g.itemName(it)}.`)
    }
    const it = invByLetter(g, k)
    if (!it) return
    const same = town.home.find(x => x.id === it.id && (it.kind === 'potion' || it.kind === 'scroll' || it.kind === 'food'))
    if (!same && town.home.length >= HOME_SLOTS[town.homeTier]) { g.noteHomeNeed('shelves'); return g.say('Your home is full. Build more shelves.', C.warn) }
    p.inv.splice(p.inv.indexOf(it), 1)
    if (same) same.qty += it.qty
    else town.home.push(it)
    g.sound('pickup')
    return g.say(`You store ${g.itemName(it)}.`)
  }
  if (b.kind === 'bank') {
    const move = (amount: number, toBank: boolean) => {
      amount = Math.min(amount, toBank ? p.gold : town.bank)
      if (amount <= 0) return
      p.gold += toBank ? -amount : amount
      town.bank += toBank ? amount : -amount
      g.sound('buy')
      g.say(toBank ? `You deposit ${amount} gold.` : `You withdraw ${amount} gold.`, C.gold)
    }
    if (k === '1') return move(100, true)
    if (k === '2') return move(p.gold, true)
    if (k === '3') return move(100, false)
    if (k === '4') return move(town.bank, false)
    if (k === '5') {
      const cost = BANK_UPGRADE[town.bankTier]
      if (cost === undefined) return
      if (town.bank + p.gold < cost) return g.say('The teller looks at your purse, then at you.', C.warn)
      // The upgrade comes out of the vault first; anything it lacks, out of your purse.
      const fromVault = Math.min(town.bank, cost)
      town.bank -= fromVault
      p.gold -= cost - fromVault
      town.bankTier++
      g.sound('buy')
      return g.say(`Your vault now earns ${Math.round(BANK_RATES[town.bankTier] * 100)}% each return.`, C.good)
    }
    return
  }
  if (b.kind === 'enchanter') {
    const it = k === '1' ? p.weapon : k === '2' ? p.armor : null
    if (!it) return
    const cost = enchantCost(it)
    if (p.gold < cost) return g.say('"Come back with more gold," says Ninagal-ibni.', C.warn)
    p.gold -= cost
    if (it.kind === 'armor') it.ac++
    else if (it.hit <= it.dmg) it.hit++
    else it.dmg++
    g.sound('magic')
    return g.say(WOLF ? `Hector finishes the work. ${g.itemName(it)}.` : `Your ${ITEM_BY_ID.get(it.id)!.name} glows. ${g.itemName(it)}.`, C.good)
  }
  // Sage
  const it = invByLetter(g, k)
  if (!it || !(it.kind === 'potion' || it.kind === 'scroll') || g.known.has(it.id)) return
  const cost = identifyCost(it)
  if (p.gold < cost) return g.say(WOLF ? `"The session is paid in advance," says ${sageName()}.` : '"Knowledge costs," says the Sage.', C.warn)
  p.gold -= cost
  g.known.add(it.id)
  g.sound('magic')
  g.say(`"That," says ${sageName()}, "is ${g.itemName({ ...it, qty: 1 })}."`, C.good)
}

function invByLetter(g: Game, k: string): Item | undefined {
  return g.invAt(k)
}

function sellJunk(g: Game, b: Building): void {
  const junk = g.p.inv.filter(it => g.isJunk(it))
  if (!junk.length) return g.say('You have no junk to sell.', C.dim)
  let total = 0
  for (const it of junk) {
    total += g.sellPrice(it) * it.qty
    g.p.inv.splice(g.p.inv.indexOf(it), 1)
  }
  g.p.gold += total
  g.sound('buy')
  g.say(`${b.owner.split(' ')[0]} takes ${junk.length} item${junk.length === 1 ? '' : 's'} off your hands for ${total} gold.`, C.gold)
}
