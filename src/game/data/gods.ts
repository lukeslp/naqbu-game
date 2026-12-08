/**
 * Gods and shrines, an optional variant, off by default so the game plays like the original.
 * The name screen asks, and Settings has the same switch. Every Mesopotamian had a personal god
 * who spoke for them to the great gods; you pick one when you name your character, for one gift
 * that is always on and one prayer (p) that returns after a long while. Shrines to other gods turn
 * up in some rooms and grant one boon each, for an offering of gold. Domains follow the Oracc
 * "Ancient Mesopotamian Gods and Goddesses" list.
 */

/** The name screen's third advanced choice; typed digits stay in the native name field. */
export const WORSHIP_ASK = 'Worship a god?'
export const WORSHIP_KEY = '3'
export const WORSHIP_NOTE = 'An experimental addition; optional, and not from the originals.'

export interface PersonalGod {
  id: string
  name: string
  /** What the god is, in a few words. */
  domain: string
  /** The always-on gift. */
  gift: string
  /** What the prayer does. */
  prayer: string
}

/** Šamaš shows nearby halls and lends a light that follows the hero. */
export const SAMAS_MAP_RADIUS = 20
export const SAMAS_LIGHT_RADIUS = 12
export const SAMAS_LIGHT_TURNS = 60

export const PERSONAL_GODS: PersonalGod[] = [
  { id: 'samas', name: 'Šamaš', domain: 'the sun, justice', gift: 'Your light reaches 25% further; you are twice as likely to notice secret doors.', prayer: `Reveals halls within ${SAMAS_MAP_RADIUS} squares; light reaches at least ${SAMAS_LIGHT_RADIUS} squares for ${SAMAS_LIGHT_TURNS} turns. Foes in view lose 20% of full health, the dead 40%.` },
  { id: 'suen', name: 'Nanna-Suen', domain: 'the moon', gift: 'You sense monsters within three squares, even in the dark.', prayer: 'The moon shows you the halls within twenty squares.' },
  { id: 'istar', name: 'Ištar', domain: 'love and war', gift: 'Your melee blows do 20% more damage.', prayer: 'Battle fury for twenty turns: +20% melee damage, melee hit chance and armor.' },
  { id: 'gula', name: 'Gula', domain: 'healing, her dogs', gift: 'You recover health 100% faster.', prayer: 'Restores 50% of your full health and cures poison.' },
  { id: 'nabu', name: 'Nabû', domain: 'scribes, wisdom', gift: 'You can read what a scroll is the moment you pick it up.', prayer: 'Names every potion and scroll you carry.' },
  { id: 'nergal', name: 'Nergal', domain: 'plague, the underworld', gift: 'Poison wears off 50% sooner.', prayer: 'Plague takes 20% of each foe\'s full health in view.' },
  { id: 'nidaba', name: 'Nidaba', domain: 'grain, writing, accounts', gift: 'You find 25% more gold.', prayer: 'Two rations appear in your pack.' },
  { id: 'ninurta', name: 'Ninurta', domain: 'war, the plow', gift: 'Your melee hit chance is 10% higher.', prayer: 'Šarur, his mace, guides your next three hits: double damage.' },
]

/** Turns between prayers. */
export const PRAYER_COOLDOWN = 400

export interface ShrineGod {
  id: string
  name: string
  domain: string
  /** What the boon does, said when it is granted. */
  boon: string
}

export const SHRINE_GODS: ShrineGod[] = [
  { id: 'an', name: 'An', domain: 'the sky', boon: 'Your body grows hardier: +20% maximum health, as you grow stronger too.' },
  { id: 'enlil', name: 'Enlil', domain: 'wind and kingship', boon: 'A great wind is at your back: you are fast for forty turns.' },
  { id: 'ereskigal', name: 'Ereškigal', domain: 'queen of the underworld', boon: 'The queen of the dead refuses you once: the next blow that would kill you leaves you standing.' },
  { id: 'girra', name: 'Girra', domain: 'fire', boon: 'Your melee blows burn hotter: +10% damage, with any weapon.' },
  { id: 'nuska', name: 'Nuska', domain: 'the lamp', boon: 'The lamp of Nuska goes with you: +25% light radius, up to +50%.' },
  { id: 'papsukkal', name: 'Papsukkal', domain: 'messenger, keeper of doors', boon: 'The messenger shows you the way: the halls around you, and every staircase on this level.' },
  { id: 'zababa', name: 'Zababa', domain: 'war, Kiš', boon: 'Your melee blows strike truer and harder: +10% hit chance and damage, with any weapon.' },
  { id: 'iskur', name: 'Iškur', domain: 'storms', boon: 'Thunder fills each wand with 50% of its greatest starting charge.' },
  { id: 'ninazu', name: 'Ninazu', domain: 'healing, the underworld', boon: 'You are made whole: full health, poison and confusion gone.' },
  { id: 'gestinanna', name: 'Geštinanna', domain: 'dreams and their meaning', boon: 'She reads your dreams: every item you carry is named.' },
  { id: 'pabilsag', name: 'Pabilsag', domain: 'the archer of the sky', boon: 'A quiver for your launcher: twenty shots.' },
  { id: 'ningiszida', name: 'Ningišzida', domain: 'the tree, the gate of the dead', boon: 'Your armor holds firmer: +10% armor, with whatever you wear.' },
]

/** What each shrine god promises in the shrine's omen (Naqbu), after "<god> will". */
export const OMEN_PROMISE: Record<string, string> = {
  an: 'make you hardier', enlil: 'put a wind at your back', ereskigal: 'turn you back once from her gate',
  girra: 'heat your blows', nuska: 'lend you his lamp', papsukkal: 'show you the way down', zababa: 'guide your arm',
  iskur: 'fill your wands', ninazu: 'make you whole', gestinanna: 'name what you carry', pabilsag: 'fill your quiver',
  ningiszida: 'harden your armor',
}

/** Gold a shrine asks, by depth. */
export const shrineCost = (depth: number) => 60 + depth * 40
