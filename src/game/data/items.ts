import type { Rng } from '../../core/rng'
import { POTION_GLYPH, SCROLL_GLYPH } from '../../core/term'
import type { Item, ItemKind } from '../types'
import { WOLF } from '../pack'

export type UseEffect =
  | 'heal15' | 'heal40' | 'heal100' | 'hero' | 'speed' | 'enlight' | 'poison' | 'sleep' | 'salt'
  | 'phase' | 'light' | 'map' | 'teleport' | 'recall' | 'enchWeapon' | 'enchArmor' | 'aggravate' | 'bless'
  | 'missile' | 'frost' | 'lightning' | 'stink'
  | 'caravan' | 'nanni' | 'fused'

export interface ItemDef {
  id: string
  kind: ItemKind
  name: string
  /**
   * Once identified, what a potion is called in place of "a Potion of <name>": one, and many (# for
   * how many). Salt water is only water, and a spoiled potion was something once. (Naqbu.)
   */
  called?: { one: string; many: string }
  glyph: string
  color: number
  depth: number
  value: number
  dice?: string
  ac?: number
  radius?: number
  food?: number
  effect?: UseEffect
  charges?: [number, number]
  /** Launchers: damage multiplier, and the ammo they fire. Ammo: its type. */
  mult?: number
  ammo?: AmmoType
  /** Relative spawn frequency in the dungeon (0 = store only). */
  freq: number
  /**
   * A rung on a ladder of the same thing, weaker to stronger (the healing potions). Below
   * `fadeFrom` a rung turns up LOOT.lag as often for each level deeper, and the ladder keeps its
   * share of the finds, so deeper down the stronger rungs take its place.
   */
  ladder?: 'heal'
  fadeFrom?: number
  /** Found only in the dungeon: no shop stocks it (the field guide says so). */
  found?: boolean
  /** A fused wand: the two wand effects it fires at once (Tappūtī makes these; never found). */
  fuse?: [UseEffect, UseEffect]
}

export type AmmoType = 'shot' | 'arrow' | 'bolt'

const d = (x: ItemDef) => x

export const ITEMS: ItemDef[] = [
  // Gear uses the Akkadian or Sumerian word where one is attested, with an English noun after it:
  // patru (dagger), šukur (spear, Sumerian), pāšu (axe), kakku (mace), anbar (iron, Sumerian),
  // kusītu (a robe), siriam (a leather coat reinforced with metal), qaštu (bow), hassinnu (ḫaṣṣinnu, an axe),
  // šibirru (the shepherd's staff of kings and gods, a rod), mittu (a god's mace, the weapon
  // Marduk carries in Enūma Eliš). Ids never change. `found` pieces turn up only in the dungeon.
  // Weapons
  d({ id: 'dagger', kind: 'weapon', name: 'Patru dagger', glyph: '|', color: 0xd0d0e0, depth: 0, value: 10, dice: '1d4', freq: 3 }),
  // Bīnu, tamarisk: the pure wood of the exorcist's rites, carried as a staff.
  d({ id: 'tamarisk', kind: 'weapon', name: 'Bīnu staff', glyph: '\\', color: 0xc8b088, depth: 0, value: 12, dice: '1d5', freq: 1 }),
  d({ id: 'shortsword', kind: 'weapon', name: 'Short sword', glyph: '|', color: 0xd0d0e0, depth: 1, value: 40, dice: '1d7', freq: 3 }),
  d({ id: 'cutlass', kind: 'weapon', name: 'Sickle-sword', glyph: '|', color: 0xd0d0e0, depth: 2, value: 80, dice: '1d8', freq: 3 }),
  d({ id: 'broadsword', kind: 'weapon', name: 'Šukur spear', glyph: '/', color: 0xe0e0f0, depth: 3, value: 160, dice: '2d5', freq: 3 }),
  d({ id: 'hassinnu', kind: 'weapon', name: 'Hassinnu axe', glyph: '/', color: 0xe0d8c8, depth: 4, value: 240, dice: '2d6', freq: 2, found: true }),
  d({ id: 'bastard', kind: 'weapon', name: 'Long sword', glyph: '|', color: 0xe0e0f0, depth: 5, value: 320, dice: '3d4', freq: 2 }),
  d({ id: 'battleaxe', kind: 'weapon', name: 'Pāšu axe', glyph: '/', color: 0xe0e0f0, depth: 6, value: 380, dice: '2d8', freq: 2 }),
  d({ id: 'sibirru', kind: 'weapon', name: 'Šibirru rod', glyph: '\\', color: 0xe8d090, depth: 7, value: 560, dice: '2d9', freq: 2, found: true }),
  d({ id: 'zweihander', kind: 'weapon', name: 'Kakku mace', glyph: '\\', color: 0xf0f0ff, depth: 8, value: 700, dice: '3d6', freq: 2 }),
  d({ id: 'skyiron', kind: 'weapon', name: 'Anbar blade', glyph: '|', color: 0xa0f0ff, depth: 9, value: 1600, dice: '4d5', freq: 1 }),
  d({ id: 'mittu', kind: 'weapon', name: 'Mittu mace', glyph: '\\', color: 0xffe08a, depth: 10, value: 2600, dice: '3d8', freq: 1, found: true }),
  // Armor
  d({ id: 'robe', kind: 'armor', name: 'Kusītu robe', glyph: '[', color: 0x9a8a70, depth: 0, value: 4, ac: 2, freq: 2 }),
  d({ id: 'softleather', kind: 'armor', name: 'Soft leather armor', glyph: '[', color: 0xb08050, depth: 0, value: 18, ac: 3, freq: 3 }),
  d({ id: 'softstudded', kind: 'armor', name: 'Studded jerkin', glyph: '[', color: 0xb08050, depth: 1, value: 35, ac: 4, freq: 3 }),
  d({ id: 'hardleather', kind: 'armor', name: 'Hard leather armor', glyph: '[', color: 0xb08050, depth: 2, value: 60, ac: 5, freq: 3 }),
  d({ id: 'studded', kind: 'armor', name: 'Studded leather', glyph: '[', color: 0xb08050, depth: 3, value: 100, ac: 6, freq: 2 }),
  d({ id: 'leatherscale', kind: 'armor', name: 'Siriam coat', glyph: '[', color: 0xb08050, depth: 3, value: 140, ac: 7, freq: 2 }),
  d({ id: 'chain', kind: 'armor', name: 'Chain mail', glyph: '[', color: 0xc0c0d0, depth: 4, value: 260, ac: 9, freq: 2 }),
  d({ id: 'lamellar', kind: 'armor', name: 'Lamellar coat', glyph: '[', color: 0xc8b890, depth: 5, value: 360, ac: 10, freq: 2, found: true }),
  d({ id: 'augchain', kind: 'armor', name: 'Heavy chain mail', glyph: '[', color: 0xc0c0d0, depth: 6, value: 480, ac: 11, freq: 2 }),
  d({ id: 'plate', kind: 'armor', name: 'Full plate armor', glyph: '[', color: 0xd0d0e0, depth: 7, value: 750, ac: 14, freq: 1 }),
  d({ id: 'bronzescale', kind: 'armor', name: 'Bronze scale', glyph: '[', color: 0xd8a860, depth: 8, value: 1100, ac: 15, freq: 2, found: true }),
  d({ id: 'electrum', kind: 'armor', name: 'Electrum mail', glyph: '[', color: 0xe6d48a, depth: 9, value: 1800, ac: 17, freq: 1 }),
  d({ id: 'lapismail', kind: 'armor', name: 'Lapis mail', glyph: '[', color: 0x6a8ae8, depth: 10, value: 2800, ac: 19, freq: 1, found: true }),
  // Light
  d({ id: 'torch', kind: 'light', name: 'Wooden torch', glyph: '~', color: 0xffb050, depth: 0, value: 2, radius: 2, freq: 2 }),
  d({ id: 'lantern', kind: 'light', name: 'Brass lantern', glyph: '~', color: 0xffd070, depth: 3, value: 120, radius: 4, freq: 1 }),
  // Nūru is Akkadian for light: a stone that glows of itself, the farthest light there is.
  d({ id: 'nurustone', kind: 'light', name: 'Nūru stone', glyph: '~', color: 0x9fe8ff, depth: 6, value: 900, radius: 5, freq: 1 }),
  // Launchers (the ranged slot) and their ammunition, as in the classic roguelikes.
  d({ id: 'sling', kind: 'launcher', name: 'Sling', glyph: '}', color: 0xc8a070, depth: 0, value: 5, mult: 2, ammo: 'shot', freq: 2 }),
  d({ id: 'shortbow', kind: 'launcher', name: 'Qaštu bow', glyph: '}', color: 0xc8a070, depth: 1, value: 50, mult: 2, ammo: 'arrow', freq: 2 }),
  d({ id: 'longbow', kind: 'launcher', name: 'Long bow', glyph: '}', color: 0xd8b080, depth: 3, value: 120, mult: 3, ammo: 'arrow', freq: 2 }),
  d({ id: 'lightxbow', kind: 'launcher', name: 'Crossbow', glyph: '}', color: 0xd0d0e0, depth: 5, value: 240, mult: 3, ammo: 'bolt', freq: 1 }),
  d({ id: 'ironshot', kind: 'ammo', name: 'Iron shot', glyph: '{', color: 0xa0a0b0, depth: 0, value: 1, dice: '1d4', ammo: 'shot', freq: 3 }),
  d({ id: 'arrow', kind: 'ammo', name: 'Arrow', glyph: '{', color: 0xc8a070, depth: 1, value: 1, dice: '1d4', ammo: 'arrow', freq: 3 }),
  d({ id: 'bolt', kind: 'ammo', name: 'Bolt', glyph: '{', color: 0xd0d0e0, depth: 4, value: 2, dice: '1d5', ammo: 'bolt', freq: 2 }),
  // Food
  d({ id: 'ration', kind: 'food', name: 'Ration of Food', glyph: ',', color: 0xc8a070, depth: 0, value: 3, food: 2500, freq: 4 }),
  d({ id: 'slimemold', kind: 'food', name: 'Slime Mold', glyph: ',', color: 0x70e070, depth: 1, value: 2, food: 1500, freq: 2 }),
  // Potions
  d({ id: 'clw', kind: 'potion', name: 'Cure Light Wounds', glyph: POTION_GLYPH, color: 0, depth: 0, value: 20, effect: 'heal15', freq: 8, ladder: 'heal', fadeFrom: 4 }),
  d({ id: 'csw', kind: 'potion', name: 'Cure Serious Wounds', glyph: POTION_GLYPH, color: 0, depth: 3, value: 60, effect: 'heal40', freq: 5, ladder: 'heal', fadeFrom: 7 }),
  d({ id: 'ccw', kind: 'potion', name: 'Cure Critical Wounds', glyph: POTION_GLYPH, color: 0, depth: 6, value: 160, effect: 'heal100', freq: 4, ladder: 'heal' }),
  d({ id: 'heroism', kind: 'potion', name: 'Heroism', glyph: POTION_GLYPH, color: 0, depth: 2, value: 40, effect: 'hero', freq: 3 }),
  d({ id: 'speed', kind: 'potion', name: 'Speed', glyph: POTION_GLYPH, color: 0, depth: 4, value: 150, effect: 'speed', freq: 2 }),
  d({ id: 'enlight', kind: 'potion', name: 'Enlightenment', glyph: POTION_GLYPH, color: 0, depth: 5, value: 200, effect: 'enlight', freq: 1 }),
  d({ id: 'ppoison', kind: 'potion', name: 'Spoiled Potion', called: { one: 'a Spoiled Potion', many: '# Spoiled Potions' }, glyph: POTION_GLYPH, color: 0, depth: 1, value: 0, effect: 'poison', freq: 2 }),
  d({ id: 'psleep', kind: 'potion', name: 'Sleep', glyph: POTION_GLYPH, color: 0, depth: 1, value: 0, effect: 'sleep', freq: 2 }),
  d({ id: 'psalt', kind: 'potion', name: 'Salt Water', called: { one: 'Salt Water', many: '# flasks of Salt Water' }, glyph: POTION_GLYPH, color: 0, depth: 1, value: 0, effect: 'salt', freq: 1 }),
  // Scrolls
  d({ id: 'phase', kind: 'scroll', name: 'Phase Door', glyph: SCROLL_GLYPH, color: 0xf0f0f0, depth: 0, value: 15, effect: 'phase', freq: 6 }),
  d({ id: 'light', kind: 'scroll', name: 'Light', glyph: SCROLL_GLYPH, color: 0xf0f0f0, depth: 0, value: 10, effect: 'light', freq: 3 }),
  d({ id: 'mapping', kind: 'scroll', name: 'Magic Mapping', glyph: SCROLL_GLYPH, color: 0xf0f0f0, depth: 2, value: 80, effect: 'map', freq: 3 }),
  d({ id: 'teleport', kind: 'scroll', name: 'Teleportation', glyph: SCROLL_GLYPH, color: 0xf0f0f0, depth: 3, value: 60, effect: 'teleport', freq: 3 }),
  d({ id: 'recall', kind: 'scroll', name: 'Word of Recall', glyph: SCROLL_GLYPH, color: 0xf0f0f0, depth: 2, value: 150, effect: 'recall', freq: 2 }),
  d({ id: 'enchw', kind: 'scroll', name: 'Enchant Weapon', glyph: SCROLL_GLYPH, color: 0xf0f0f0, depth: 2, value: 120, effect: 'enchWeapon', freq: 3 }),
  d({ id: 'encha', kind: 'scroll', name: 'Enchant Armor', glyph: SCROLL_GLYPH, color: 0xf0f0f0, depth: 2, value: 120, effect: 'enchArmor', freq: 3 }),
  d({ id: 'bless', kind: 'scroll', name: 'Blessing', glyph: SCROLL_GLYPH, color: 0xf0f0f0, depth: 1, value: 25, effect: 'bless', freq: 3 }),
  d({ id: 'aggravate', kind: 'scroll', name: 'Aggravate Monster', glyph: SCROLL_GLYPH, color: 0xf0f0f0, depth: 2, value: 0, effect: 'aggravate', freq: 1 }),
  // A tamkāru's letter of call: the caravan comes to wherever you read it.
  d({ id: 'letter', kind: 'scroll', name: "Merchant's Letter", glyph: SCROLL_GLYPH, color: 0xf0f0f0, depth: 2, value: 160, effect: 'caravan', freq: 1 }),
  // Nanni's complaint to Ea-nasir about his copper (a real tablet, about 1750 BC). Never placed by
  // the usual dice; it is always known, never used up, and Ea-nasir runs Eridu's Magic Shop.
  d({ id: 'nanni', kind: 'scroll', name: 'Tablet for Ea-nasir', glyph: SCROLL_GLYPH, color: 0xc8a070, depth: 1, value: 0, effect: 'nanni', freq: 0, found: true }),
  // Wands
  d({ id: 'wmissile', kind: 'wand', name: 'Magic Missile', glyph: '-', color: 0x80c0ff, depth: 1, value: 200, effect: 'missile', charges: [8, 14], freq: 2 }),
  d({ id: 'wstink', kind: 'wand', name: 'Stinking Cloud', glyph: '-', color: 0x90e060, depth: 2, value: 250, effect: 'stink', charges: [6, 12], freq: 2 }),
  d({ id: 'wlightning', kind: 'wand', name: 'Lightning Bolts', glyph: '-', color: 0xe0e0ff, depth: 4, value: 450, effect: 'lightning', charges: [6, 10], freq: 2 }),
  d({ id: 'wfrost', kind: 'wand', name: 'Frost Bolts', glyph: '-', color: 0x90d0ff, depth: 6, value: 700, effect: 'frost', charges: [5, 9], freq: 1 }),
  // Fused wands: two wands Tappūtī has bound into one. Each zap fires both bolts, and one in eight
  // bucks back at you. Never found or sold; a fusion does not outlive its maker's heir.
  d({ id: 'wfuse-missile-stink', kind: 'wand', name: 'Stench Darts', glyph: '-', color: 0xa0d060, depth: 4, value: 500, effect: 'fused', fuse: ['missile', 'stink'], charges: [4, 8], freq: 0, found: true }),
  d({ id: 'wfuse-missile-lightning', kind: 'wand', name: 'Forked Missiles', glyph: '-', color: 0xd0d0ff, depth: 4, value: 700, effect: 'fused', fuse: ['missile', 'lightning'], charges: [4, 8], freq: 0, found: true }),
  d({ id: 'wfuse-missile-frost', kind: 'wand', name: 'Hailstones', glyph: '-', color: 0xc0e8ff, depth: 6, value: 900, effect: 'fused', fuse: ['missile', 'frost'], charges: [4, 8], freq: 0, found: true }),
  d({ id: 'wfuse-stink-lightning', kind: 'wand', name: 'Foul Lightning', glyph: '-', color: 0xd8e060, depth: 4, value: 800, effect: 'fused', fuse: ['stink', 'lightning'], charges: [4, 8], freq: 0, found: true }),
  d({ id: 'wfuse-stink-frost', kind: 'wand', name: 'Freezing Fog', glyph: '-', color: 0x90e0c0, depth: 6, value: 1000, effect: 'fused', fuse: ['stink', 'frost'], charges: [4, 8], freq: 0, found: true }),
  d({ id: 'wfuse-lightning-frost', kind: 'wand', name: 'Storms', glyph: '-', color: 0xb0c8ff, depth: 6, value: 1300, effect: 'fused', fuse: ['lightning', 'frost'], charges: [4, 8], freq: 0, found: true }),
]

export const ITEM_BY_ID = new Map(ITEMS.map(i => [i.id, i]))

/** What enchantment makes of a weapon, launcher or armor: a word before its name and a glyph tint. */
export type Epithet = 'keen' | 'cruel' | 'dread' | 'warded'

export const EPITHETS: Record<Epithet, { word: string; tint: number; rule: string }> = {
  keen: { word: 'Keen', tint: 0xa8d8ff, rule: 'Weapons and launchers with more to hit than to damage' },
  cruel: { word: 'Cruel', tint: 0xd47a3a, rule: 'Weapons and launchers with more to damage, or an even split under +3' },
  dread: { word: 'Dread', tint: 0xe8304a, rule: 'Weapons and launchers with +3 or more to both, neither more than twice the other' },
  warded: { word: 'Warded', tint: 0xffcc40, rule: 'Armor with any bonus to armor class' },
}

/** Which name from myth a legendary piece takes: by what kind of weapon it is, as in the stories. */
export type MythicClass = 'mace' | 'blade' | 'axe' | 'spear' | 'bow' | 'sling' | 'armor'

/** Legendary gear trades its epithet for a name from myth, followed by the item's English noun. */
export const MYTHIC_NAMES: Record<MythicClass, { name: string; note: string }> = {
  mace: { name: 'Šarur', note: 'after the talking mace Ninurta carried against the Asakku' },
  blade: { name: 'Gilgameš\'s', note: 'after the blades the smiths of Uruk cast for Gilgameš before he faced Humbaba' },
  axe: { name: 'Gilgameš\'s', note: 'after the great axes cast for Gilgameš and Enkidu to fell the cedars' },
  spear: { name: 'Ninurta\'s', note: 'after the warrior god whose weapons went before him against the Asakku' },
  bow: { name: 'Marduk\'s', note: 'after the bow Marduk drew against Tiamat' },
  sling: { name: 'Ninurta\'s', note: 'after Ninurta, who brought the Anzû bird down from afar' },
  armor: { name: 'Melammu', note: 'the awe-inspiring radiance the gods wear' },
}

/**
 * Pieces whose story gives them their own name at legendary tier, in place of their class's:
 * Ninurta's two maces, the mace Marduk carries, Enkidu's axe and the skins he wore.
 */
export const MYTHIC_BY_ITEM: Record<string, { name: string; note: string }> = {
  sibirru: { name: 'Šargaz', note: "after Ninurta's other mace, Šarur's twin" },
  mittu: { name: "Marduk's", note: 'after the mace Marduk carries in Enūma Eliš' },
  hassinnu: { name: "Enkidu's", note: 'after the axes cast for Enkidu as for Gilgameš' },
  robe: { name: "Enkidu's", note: 'after the skins Enkidu wore before he came to Uruk' },
  softleather: { name: "Enkidu's", note: 'after the skins Enkidu wore before he came to Uruk' },
  softstudded: { name: "Enkidu's", note: 'after the skins Enkidu wore before he came to Uruk' },
  hardleather: { name: "Enkidu's", note: 'after the skins Enkidu wore before he came to Uruk' },
  studded: { name: "Enkidu's", note: 'after the skins Enkidu wore before he came to Uruk' },
  leatherscale: { name: "Enkidu's", note: 'after the skins Enkidu wore before he came to Uruk' },
}

/** A piece of gear's mythic class, read from its kind and its letter (| blade, / polearm, \\ hafted). */
export function mythicClass(def: ItemDef): MythicClass | null {
  if (def.kind === 'armor') return 'armor'
  if (def.kind === 'launcher') return def.ammo === 'arrow' ? 'bow' : 'sling'
  if (def.kind !== 'weapon') return null
  if (def.glyph === '\\') return 'mace'
  if (def.glyph === '/') return def.name.endsWith('axe') ? 'axe' : 'spear'
  return 'blade'
}

/** Which epithet a piece of gear has earned; plain +0 gear (and anything else) has none. */
export function epithetOf(it: Pick<Item, 'kind' | 'hit' | 'dmg' | 'ac'>): Epithet | null {
  if (it.kind === 'armor') return it.ac > 0 ? 'warded' : null
  if (it.kind !== 'weapon' && it.kind !== 'launcher') return null
  const hit = Math.max(0, it.hit)
  const dmg = Math.max(0, it.dmg)
  if (hit + dmg === 0) return null
  const lo = Math.min(hit, dmg)
  if (lo >= 3 && Math.max(hit, dmg) <= lo * 2) return 'dread'
  return hit > dmg ? 'keen' : 'cruel'
}

/**
 * The name a piece of gear shows: its base name, the epithet before it ("Keen patru dagger"), or
 * at legendary tier the mythic name and the base name's last word ("Šarur mace", "Gilgameš's dagger").
 */
export function gearTitle(def: ItemDef, epithet: Epithet | null, legendary: boolean): string {
  if (!epithet) return def.name
  const cls = legendary ? mythicClass(def) : null
  const mythic = cls ? MYTHIC_BY_ITEM[def.id] ?? MYTHIC_NAMES[cls] : undefined
  // The plain noun after the mythic name: a sickle-sword is a sword, so the name fits the pack.
  if (mythic) return `${mythic.name} ${def.name.split(/[ -]/).pop()!.toLowerCase()}`
  return `${EPITHETS[epithet].word} ${def.name[0].toLowerCase()}${def.name.slice(1)}`
}

export interface Store {
  n: number
  name: string
  owner: string
  /** Always on the shelf. */
  staples: string[]
  /** Drawn from on each restock, as the player's level and the shop's tier allow. */
  pool: string[]
}

export const STORES: Store[] = [
  { n: 1, name: 'General Store', owner: 'Ur-Nanshe the Friendly', staples: ['ration', 'torch', 'clw', 'phase'], pool: ['slimemold', 'lantern', 'nurustone', 'light', 'recall', 'letter'] },
  { n: 2, name: 'Armory', owner: 'Lugal-zage the Gruff', staples: ['softleather'], pool: ['robe', 'softstudded', 'hardleather', 'studded', 'leatherscale', 'chain', 'augchain', 'plate', 'electrum'] },
  { n: 3, name: 'Weaponsmith', owner: 'Gimil-Ninurta the Smith', staples: ['dagger', 'sling', 'ironshot', 'arrow'], pool: ['tamarisk', 'shortbow', 'longbow', 'lightxbow', 'bolt', 'shortsword', 'cutlass', 'broadsword', 'bastard', 'battleaxe', 'zweihander', 'skyiron'] },
  { n: 4, name: 'Temple', owner: 'En-hedu the Humble', staples: ['clw'], pool: ['csw', 'ccw', 'bless', 'heroism', 'recall'] },
  { n: 5, name: 'Alchemy Shop', owner: 'Tappūtī the Perfumer', staples: ['clw', 'phase'], pool: ['csw', 'ccw', 'mapping', 'recall', 'teleport', 'enlight', 'speed'] },
  { n: 6, name: 'Magic Shop', owner: 'Ea-nasir the Greedy', staples: ['wmissile'], pool: ['wstink', 'wlightning', 'wfrost', 'enchw', 'encha'] },
]

export const COLORS: [string, number][] = [
  ['Puce', 0xcc8899], ['Azure', 0x40a0ff], ['Crimson', 0xe03040], ['Smoky', 0x909090], ['Gold', 0xffd040],
  ['Violet', 0xa060ff], ['Icky Green', 0x70c040], ['Light Brown', 0xc09060], ['Bubbling', 0x60e0e0],
  ['Coagulated Crimson', 0xb02030], ['Clear', 0xe0f0ff], ['Tangerine', 0xff9030], ['Gloopy Black', 0x606070],
  ['Magenta', 0xff40c0], ['Pink', 0xffa0c0], ['Vermilion', 0xff5030],
]

export const SYLLABLES = ['ab', 'ag', 'aks', 'ala', 'an', 'ankh', 'blarg', 'bot', 'cran', 'dal', 'dor', 'eek', 'ere', 'fu', 'glo', 'hex', 'ish', 'jor', 'klis', 'lun', 'mur', 'nok', 'oon', 'pha', 'qua', 'rhi', 'sne', 'tor', 'ul', 'vex', 'wex', 'xu', 'yor', 'zun']

export interface Flavors {
  potion: Map<string, { name: string; color: number }>
  scroll: Map<string, string>
}

/** Per-run unidentified appearances: random potion colors and scroll titles, as in Rogue. */
export function rollFlavors(rng: Rng): Flavors {
  const colors = rng.shuffle([...COLORS])
  const potion = new Map<string, { name: string; color: number }>()
  const scroll = new Map<string, string>()
  let i = 0
  for (const it of ITEMS) {
    if (it.kind === 'potion') {
      const [name, color] = colors[i++ % colors.length]
      potion.set(it.id, { name, color })
    } else if (it.kind === 'scroll' && WOLF) {
      // Selfawarewolf's notes are two torn scraps of someone's handwriting.
      const a = rng.pick(SYLLABLES)
      let b = rng.pick(SYLLABLES)
      if (b === a) b = SYLLABLES[(SYLLABLES.indexOf(a) + 1) % SYLLABLES.length]
      scroll.set(it.id, `${a} / ${b}`)
    } else if (it.kind === 'scroll') {
      const words = rng.int(2, 3)
      const title: string[] = []
      for (let w = 0; w < words; w++) title.push(rng.pick(SYLLABLES) + (rng.chance(0.5) ? rng.pick(SYLLABLES) : ''))
      scroll.set(it.id, title.join(' '))
    }
  }
  return { potion, scroll }
}

/** What an identified item does, worded from its actual effect in the rules engine. */
export const EFFECT_TEXT: Record<UseEffect, string> = {
  heal15: 'Heals 15 hit points and eases poison.',
  heal40: 'Heals 40 hit points and cures poison and confusion.',
  heal100: 'Heals 100 hit points and cures poison and confusion.',
  hero: 'Heroism for 25-40 turns: +12 to hit, +3 damage, and 10 hit points back.',
  speed: 'Haste for 20-30 turns: you act twice as often.',
  enlight: 'Maps the entire level around you.',
  poison: 'Poisons you. Best sold, or left on the shelf.',
  sleep: 'Puts you to sleep for a few turns. Dangerous near monsters.',
  salt: 'Makes you vomit, leaving you hungry.',
  phase: 'Teleports you a short distance (4-10 squares). A quick escape.',
  light: 'Lights the room you are in and the area around you.',
  map: 'Maps the dungeon within 30 squares.',
  teleport: 'Teleports you far across the level.',
  recall: 'After 15-30 turns, carries you to town, or from town back to your deepest level.',
  enchWeapon: 'Adds +1 to hit or +1 damage to the weapon you wield.',
  enchArmor: 'Adds +1 armor class to the armor you wear.',
  aggravate: 'Wakes every monster on the level. Best sold.',
  bless: 'Blessing for 12-24 turns: +5 armor class and +8 to hit.',
  missile: 'Fires a magic missile in a line: 3d4 damage.',
  frost: 'Fires a frost bolt in a line: 6d8 damage.',
  lightning: 'Fires a lightning bolt in a line: 4d8 damage.',
  stink: 'Fires a stinking cloud: 12 poison damage.',
  caravan: 'Calls a caravan merchant to where you read it, to buy and sell.',
  nanni: 'A complaint about copper. It is not addressed to you.',
  fused: 'Fires both of the wands it was made from at once; one zap in eight bucks back at you.',
}
