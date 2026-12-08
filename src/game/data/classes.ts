/**
 * The two ways down. The Warrior grows in blows and strength; the āšipu, the Mesopotamian
 * exorcist-priest, grows in spell points and learns incantations instead.
 */
export type ClassId = 'warrior' | 'asipu'

/**
 * What a new character carries, besides the class's armor, a torch, three rations and a Phase
 * Door. Both choices carry a weapon for close combat, a launcher and its ammunition. The
 * supplies and gold are the same, whichever pair of weapons you choose.
 */
export interface KitDef {
  weapon: string
  ranged?: string
  ammo?: string
  ammoQty?: number
  /** Potions of Cure Light Wounds. */
  clw: number
  gold: [number, number]
}

export interface ClassDef {
  id: ClassId
  name: string
  blurb: string
  hp: number
  /** Hit points gained per level: [min, max]. */
  hpPerLevel: [number, number]
  /** Starting spell points and the gain per level. */
  sp: number
  spPerLevel: number
  /** Class training changes damage, never the number of charges or shots spent. */
  wandDamageBonus: number
  launcherDamageBonus: number
  rangedPerk: string
  armor: string
  kits: KitDef[]
  titles: string[]
}

export const CLASSES: Record<ClassId, ClassDef> = {
  warrior: {
    id: 'warrior', name: 'Warrior', blurb: 'More health; gains extra blows and strength.',
    hp: 24, hpPerLevel: [7, 13], sp: 0, spPerLevel: 0, armor: 'softleather',
    wandDamageBonus: -0.1, launcherDamageBonus: 0.1,
    rangedPerk: 'Launcher damage +10%; wand damage -10%.',
    kits: [
      { weapon: 'shortsword', ranged: 'sling', ammo: 'ironshot', ammoQty: 20, clw: 1, gold: [80, 160] },
      { weapon: 'dagger', ranged: 'shortbow', ammo: 'arrow', ammoQty: 20, clw: 1, gold: [80, 160] },
    ],
    titles: ['Rookie', 'Private', 'Soldier', 'Mercenary', 'Veteran', 'Swordsman', 'Champion', 'Hero', 'Baron', 'Duke', 'Knight', 'Lord', 'Lord', 'Lord', 'Warlord'],
  },
  asipu: {
    id: 'asipu', name: 'Āšipu', blurb: 'Fewer hit points; learns powerful incantations.',
    hp: 16, hpPerLevel: [5, 9], sp: 6, spPerLevel: 4, armor: 'robe',
    wandDamageBonus: 0.2, launcherDamageBonus: 0,
    rangedPerk: 'Wand damage +20%; launcher damage unchanged.',
    kits: [
      { weapon: 'tamarisk', ranged: 'wmissile', clw: 2, gold: [80, 160] },
      { weapon: 'dagger', ranged: 'shortbow', ammo: 'arrow', ammoQty: 20, clw: 2, gold: [80, 160] },
    ],
    titles: ['Novice', 'Acolyte', 'Chanter', 'Exorcist', 'Incanter', 'Diviner', 'Seer', 'Purifier', 'Sage', 'High Exorcist', 'Master of Rites', 'Voice of Asalluhi', 'Voice of Asalluhi', 'Voice of Asalluhi', 'Chief Āšipu'],
  },
}

export type SpellEffect = 'bolt' | 'light' | 'heal' | 'blink' | 'bigbolt' | 'map' | 'banish' | 'firestorm' | 'cleanse' | 'net' | 'exorcise' | 'sendaway'

export interface SpellDef {
  id: string
  name: string
  level: number
  cost: number
  effect: SpellEffect
  /** Needs a direction (aimed like a wand). */
  aimed: boolean
  text: string
  /** The spellbook effect the game plays for it (a label in src/anim/spells-book.ts; tests/guide.test.ts checks game.ts plays it). */
  fx: string
  /** What it looks like on the map, for the field guide. */
  look: string
}

export const SPELLS: SpellDef[] = [
  {
    id: 'fire', name: 'Incantation of Fire', level: 1, cost: 2, effect: 'bolt', aimed: true, text: 'A bolt of fire: 3d4, plus 1 for every two levels.',
    fx: 'Fire trail (Girra)', look: 'Girra\'s fire runs along the floor from you to where the bolt stops, then cools to embers.',
  },
  // Asalluhi, god of exorcism and Enki's son; the id stays 'ea' for older saves.
  {
    id: 'ea', name: 'Seal of Asalluhi', level: 3, cost: 3, effect: 'heal', aimed: false, text: 'Heals 15 hit points plus 2 per level, and cures poison.',
    fx: 'Ward of Asalluhi', look: 'A ward circle is drawn around you and marked with the gods\' star sign, then holds for a few seconds.',
  },
  {
    id: 'samas', name: 'Light of Šamaš', level: 5, cost: 2, effect: 'light', aimed: false, text: 'Lights the room you are in and the area around you.',
    fx: 'Šamaš flare', look: 'Rays of the sun spread from you, turn a little and fade.',
  },
  {
    id: 'namburbi', name: 'Namburbi', level: 7, cost: 4, effect: 'blink', aimed: false, text: 'The ritual of undoing: moves you a short distance away.',
    fx: 'Namburbi (swirl)', look: 'The letters where you stood twist and unwind as it moves you.',
  },
  {
    id: 'marduk', name: 'Word of Marduk', level: 9, cost: 5, effect: 'bigbolt', aimed: true, text: 'A storm-bolt: 6d8, plus 2 for every level.',
    fx: 'Lightning (Adad)', look: 'Adad\'s lightning zigzags through the floor letters from you to where the bolt stops, strikes twice and fades.',
  },
  {
    id: 'net', name: 'The Net of Ningirsu', level: 9, cost: 8, effect: 'net', aimed: false, text: 'Ningirsu\'s battle net: every monster in view is held where it stands for a few turns.',
    fx: 'Shadow of Ereškigal', look: 'The light drains out of the floor around you, then slowly comes back.',
  },
  {
    id: 'gaze', name: 'Gaze of Šamaš', level: 12, cost: 10, effect: 'map', aimed: false, text: 'Maps the dungeon within 30 squares.',
    fx: 'Gaze of Šamaš', look: 'A ripple runs out across the map and lights up the walls it passes, so the shape of the place shows for a moment.',
  },
  {
    id: 'banish', name: 'Banishing the Utukku', level: 15, cost: 15, effect: 'banish', aimed: false, text: 'Strikes every monster in view for 4d8, plus 2 for every level.',
    fx: 'Banishing (ring)', look: 'A ring sweeps out from you through the floor and walls.',
  },
  {
    id: 'maqlu', name: 'Maqlû, the Burning', level: 17, cost: 12, effect: 'firestorm', aimed: true, text: 'A bolt of fire that bursts where it stops: 5d8 plus 2 for every level, and 2d8 to all within two squares.',
    fx: 'Fire trail (Girra)', look: 'Girra\'s fire runs along the floor from you to where the bolt stops, then bursts.',
  },
  {
    id: 'bitrimki', name: 'Bīt rimki, the Bath House', level: 19, cost: 14, effect: 'cleanse', aimed: false, text: 'The ritual bath: heals you fully, and washes away poison and confusion.',
    fx: 'Healing bloom (Gula)', look: 'Flowers open in the floor around you and close again.',
  },
  {
    id: 'udug', name: 'Udug-ḫul, Against Evil Demons', level: 20, cost: 18, effect: 'exorcise', aimed: false, text: 'The great exorcism: 6d8 plus 2 for every level to every monster in view, twice that to demons and the dead.',
    fx: 'Earthquake', look: 'The floor and the walls jitter where you stand, and dust settles.',
  },
  {
    id: 'wordofea', name: 'The Word of Ea', level: 25, cost: 26, effect: 'sendaway', aimed: false, text: 'Ea, lord of incantations, speaks for you: every monster in view is sent elsewhere on this level. The great ones stand firm.',
    fx: 'Blink out and in', look: 'The floor folds in where a monster stood and opens again where it is sent.',
  },
]
