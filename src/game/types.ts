import type { MonsterDef } from './data/monsters'
import type { MoodState } from './mood'
import type { EncounterSpot } from './encounters'
import type { ExplainTopic } from './history'

export enum T {
  PERM = 0,
  WALL = 1,
  FLOOR = 2,
  DOOR = 3, // closed
  OPEN = 4, // open door
  DOWN = 5,
  UP = 6,
  LAVA = 7,
  SECRET = 8, // a door that looks like wall until it is found
  SHRINE = 9, // a god's shrine (Gods and shrines variant)
  SHOP = 10, // 10 + store number (1..6)
}

import type { ClassId } from './data/classes'

export type ItemKind = 'weapon' | 'armor' | 'light' | 'launcher' | 'ammo' | 'potion' | 'scroll' | 'wand' | 'food' | 'gold'

export interface Item {
  id: string
  kind: ItemKind
  qty: number
  /** Enchantment bonuses (weapons: to-hit/to-dam, armor: AC). */
  hit: number
  dmg: number
  ac: number
  charges: number
  x: number
  y: number
}

export interface Monster {
  uid: number
  def: MonsterDef
  x: number
  y: number
  hp: number
  mhp: number
  awake: boolean
  energy: number
  /** Turn on which the player first saw it (for unskippable ads). */
  seenAt: number
  confused: number
  /**
   * Turns left held where it stands. It cannot move or attack, and a blow does not free it.
   * Older saves lack it.
   */
  held?: number
  /** The Serpent has shed its skin (it does once, and is whole again). */
  shed?: boolean
  /** Selfawarewolf: how many times you have spoken with her. */
  talked?: number
  /** A Naqbu town dog that now trusts the hero. Older saves lack it. */
  tamed?: boolean
  /** A visitor's paid services so far (visitors.ts); older saves lack it. */
  served?: number
  /** Crouched to spring (MonsterDef.lunge): the square it will leap to. Older saves lack it. */
  lunge?: [number, number]
  /** The player's turn when it crouched: it springs on a later one, so the tell is always a warning. */
  lungeAt?: number
}

export interface Room {
  x1: number
  y1: number
  x2: number
  y2: number
  lit: boolean
  /** Reachable only through a secret door; holds extra loot. */
  secret?: boolean
}

export interface Level {
  /** How many monsters the level was made with (the cap on wandering arrivals); not saved. */
  populated?: number
  /** Optional authored layout and non-combat people or story objects. */
  layout?: string
  interactions?: EncounterSpot[]
  depth: number
  w: number
  h: number
  tiles: Uint8Array
  seen: Uint8Array
  lit: Uint8Array
  room: Int16Array
  rooms: Room[]
  items: Item[]
  monsters: Monster[]
  up: [number, number] | null
  down: [number, number][]
  /** Painted signs (town buildings): text drawn over wall cells. */
  labels?: { x: number; y: number; text: string }[]
  /** Shrines to the gods (Gods and shrines variant); each grants one boon, by offering or by its omen. */
  shrines?: { x: number; y: number; god: string; used: boolean; omen?: Omen }[]
}

export interface Effects {
  hero: number
  haste: number
  para: number
  poison: number
  confused: number
  bless: number
  recall: number
}

export interface Player {
  /** This run has had god mode on (a testing setting). */
  godMode?: boolean
  /** Selfawarewolf: the mood (src/game/mood.ts), and whether you have reached her at the bottom. */
  mood?: MoodState
  metHer?: boolean
  /** The depth you last came up from into town: where the obelisk sends you back down to. */
  returnDepth?: number
  /**
   * This hero has read a Scroll of Recall: the house's obelisk (an heir's too) answers only a hero
   * who has. Older saves lack it, and read one scroll to wake it.
   */
  attuned?: boolean
  /** The last incantation spoken from the list: Enter (or the Again row) speaks it again. */
  lastSpell?: string
  /** In the Kigal (through the Ganzir, after a victory): the level, from 1. Older saves lack it. */
  below?: number
  /** Going the brutal way through the Kigal (cleared in town). */
  brutal?: boolean
  /** This hero slew Enki and went on, below the Abzu. */
  victor?: boolean
  name: string
  x: number
  y: number
  hp: number
  mhp: number
  lvl: number
  xp: number
  gold: number
  food: number
  weapon: Item | null
  armor: Item | null
  light: Item | null
  /** The ranged slot: a launcher (sling, bow, crossbow) or a wand. Older saves lack it. */
  ranged: Item | null
  /** Class and spell points (older saves lack them: a Warrior with none). */
  cls?: ClassId
  sp?: number
  msp?: number
  inv: Item[]
  fx: Effects
  maxDepth: number
  kills: number
  turns: number
  killedBy: string
  /** Gods and shrines variant: your personal god, when you last prayed, and gifts from shrines. */
  god?: string
  prayedAt?: number
  /** Ereškigal's refusal: the next killing blow leaves you standing. */
  ward?: boolean
  /** Nuska's lamp: extra light radius. */
  lightBonus?: number
  /** Shrine gifts follow this hero as their gear and strength grow (0.1 means 10%). */
  boons?: { damage?: number; accuracy?: number; armor?: number; health?: number; light?: number }
  /** Maximum health before An's gift, including any gifts in an older save. */
  baseMhp?: number
  /** Ištar's prayer: the turn when her percentage gifts to combat wear off. */
  furyUntil?: number
  /** Ninurta's prayer: hits left at double damage. */
  sarur?: number
}

export interface Message {
  text: string
  color: number
  turn: number
  explain?: ExplainTopic
}

export type GameEvent =
  | { t: 'hit'; x: number; y: number; color: number; crit?: boolean }
  | { t: 'kill'; x: number; y: number; glyph: string; color: number; big?: boolean }
  | { t: 'hurt'; amount: number }
  /** A new level, and how it was reached. */
  | { t: 'level'; depth: number; first: boolean; via?: 'down' | 'up' | 'recall' | 'start' }
  | { t: 'bolt'; path: [number, number][]; color: number }
  | { t: 'sound'; id: SoundId }
  | { t: 'boss' }
  /** An upgrade went on (found or bought): the host shows it turning, briefly, in its tier's color. */
  | { t: 'upgrade'; id: string; name: string; tier: number }
  /** An item was identified: its name decodes on the message line. */
  | { t: 'identify'; text: string; color: number }
  /**
   * A spell's look on the map (one of the lab's spellbook, by label), at level square (x, y),
   * coming from (fx, fy) for the ones that travel.
   */
  | { t: 'spell'; spell: string; x: number; y: number; fx?: number; fy?: number; power?: number }
  /**
   * A message written with one of the lab's text styles playing over it (anim/textfx*.ts, by its
   * label): `text` is the part of the line it animates.
   */
  | { t: 'textfx'; style: string; text: string }
  /** A moment worth a visual cue and an immediate screen-reader announcement. */
  | { t: 'cue'; text: string; tone: 'good' | 'warn' | 'bad' }
  | { t: 'die' }
  | { t: 'win' }
  /** The victor goes on into the Kigal: the run is kept again. */
  | { t: 'continue' }
  /** Ask the host to persist the run now; `quit` returns to the title afterwards. */
  | { t: 'save'; quiet?: boolean }
  /** Ask the host to load the saved run. */
  | { t: 'load' }
  /** A setting changed on the settings screen; the host applies and saves it. */
  | { t: 'prefs' }
  /** A journal observation changed; save only the player's own meta record. */
  | { t: 'meta' }
  | { t: 'zoom'; step: -1 | 1 }
  | { t: 'note' }
  /** Settings asks the host to export the game and character to a file, or load them from one. */
  | { t: 'saves'; op: 'export' | 'export-live' | 'load' | 'slots' | 'slot-save' | 'slot-load' | 'slot-delete'; slot?: number }
  /** Fetch the current app without discarding the player's saved game. */
  | { t: 'refresh' }
  /** Ask the host to open a link outside the game (the privacy page). */
  | { t: 'link'; href: string }

export type SoundId = 'step' | 'hit' | 'miss' | 'hurt' | 'kill' | 'pickup' | 'stairs' | 'quaff' | 'level' | 'door' | 'buy' | 'magic' | 'bump'

/**
 * A shrine's omen, read like a diviner's: fell this level's named creature ('one'), or `need` of
 * anything here ('many'), before leaving, and the god grants the boon without an offering.
 */
export interface Omen {
  kind: 'one' | 'many'
  /** For 'one': the monster id to fell. */
  def?: string
  need: number
  got: number
}
