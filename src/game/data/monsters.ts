/**
 * Monster roster: the creatures of Kur, the Mesopotamian underworld, with classic roguelike
 * stats and a few lines of flavor. `fx` hooks a creature
 * into the renderer (embers, a recording eye, a gravity well, static). {name} is the player.
 */
export type BlowEffect = 'poison' | 'para' | 'drain' | 'fire' | 'cold' | 'steal' | 'confuse'
export type Spell = 'missile' | 'frost' | 'breathFire' | 'breathCold' | 'heal' | 'blink' | 'summon' | 'mind' | 'confuse' | 'illusion' | 'swap'
export type MonsterFx = 'embers' | 'eye' | 'void' | 'static'
/**
 * 'illusion': a trickster's image; never placed at random, worth nothing, drops nothing.
 * 'friendly': never attacks and is never attacked; walking into one talks to it.
 * 'visitor': a rare trader in the dungeon (Naqbu): placed by its own rule, never at random,
 * never harmed, and walking into one opens its trade.
 */
export type MonsterFlag = 'stationary' | 'unique' | 'pack' | 'blink' | 'town' | 'boss' | 'illusion' | 'friendly' | 'visitor'

/** What a visitor offers when you walk into one (src/game/visitors.ts). */
export type VisitorKind = 'alchemist' | 'smith' | 'caravan'

/** Each monster spell in words, for the field guide. */
export const SPELL_TEXT: Record<Spell, string> = {
  missile: 'magic missile', frost: 'frost bolt', breathFire: 'breathes fire', breathCold: 'breathes frost', heal: 'heals itself',
  blink: 'blinks away', summon: 'summons help', mind: 'mind blast', confuse: 'confusion', illusion: 'images of itself', swap: 'trades places with you',
}

/** Each flag in words, for the field guide ('town' goes without saying there). */
export const FLAG_TEXT: Record<MonsterFlag, string> = {
  stationary: 'never moves', unique: 'unique', pack: 'comes in packs', blink: 'blinks', town: 'townsfolk', boss: 'the last foe',
  illusion: 'an image', friendly: 'friendly', visitor: 'a visitor',
}

export interface Blow {
  verb: string
  dice: string
  effect?: BlowEffect
}

export interface MonsterDef {
  id: string
  name: string
  glyph: string
  color: number
  depth: number
  hp: string
  ac: number
  speed: number
  xp: number
  blows: Blow[]
  flags?: MonsterFlag[]
  erratic?: number
  spells?: { freq: number; list: Spell[] }
  /**
   * A spring (the lion-man and the bull-man): from two to five squares off, in a clear line, it
   * gives its tell, and on its next turn leaps along that line. You still there take its blows
   * twice as hard; stepped aside, it lands where you stood and stumbles for a turn.
   */
  lunge?: { tell: string; leap: string; miss: string }
  fx?: MonsterFx
  /** What sets it apart that its numbers don't say, for the field guide. */
  traits?: string
  /** A visitor's trade. */
  visitor?: VisitorKind
  /** First time it is seen on a level. */
  sight: string[]
  /** Occasional flavor when it lands a blow. */
  hit?: string[]
  death: string[]
}

const m = (d: MonsterDef) => d

export const MONSTERS: MonsterDef[] = [
  // ── Town ────────────────────────────────────────────────────────────────────────────
  m({
    id: 'idiot', name: 'village idiot', glyph: 'p', color: 0xb4b4b4, depth: 0, hp: '1d4', ac: 1, speed: 1, xp: 0,
    blows: [{ verb: 'drools on', dice: '0' }], flags: ['town'], erratic: 0.75,
    sight: ['The village idiot grins at you and points at the sky.', 'The village idiot is counting the cobblestones again.'],
    death: ['The village idiot stops counting.'],
  }),
  m({
    id: 'wretch', name: 'pitiful looking wretch', glyph: 'p', color: 0x9a8a70, depth: 0, hp: '1d4', ac: 1, speed: 1, xp: 0,
    blows: [{ verb: 'begs', dice: '0' }], flags: ['town'], erratic: 0.5,
    sight: ['The pitiful looking wretch holds out a cracked bowl.'],
    death: ['The wretch is past all begging now.'],
  }),
  m({
    id: 'merchant', name: 'aimless looking merchant', glyph: 'p', color: 0xc8a060, depth: 0, hp: '2d4', ac: 2, speed: 1, xp: 0,
    blows: [{ verb: 'hits', dice: '1d2' }, { verb: 'touches', dice: '0', effect: 'steal' }], flags: ['town'], erratic: 0.5,
    sight: ['The aimless merchant eyes your purse.', 'The merchant offers you bread of doubtful age.'],
    death: ['The merchant drops a handful of copper.'],
  }),
  // Visitors (Naqbu): now and then one has come down and set up in a room, from 100 ft. Each is
  // placed by its own rule (visitors.ts), never at random, and nothing can harm one.
  m({
    id: 'tapputi', name: 'Tappūtī the Perfumer', glyph: 'p', color: 0xd8a8ff, depth: 2, hp: '20d10', ac: 30, speed: 1, xp: 0,
    blows: [], flags: ['unique', 'friendly', 'stationary', 'visitor'], visitor: 'alchemist',
    traits: 'The perfumer of the Alchemy Shop, down here with her still. She distils three lesser healing potions into one greater, reworks a dud potion, names one by its smell, and binds two wands into one. Three of those last services, then she packs up.',
    sight: ['Tappūtī the Perfumer has set up her still here, gathering what grows in the dark.', 'A smell of cedar oil and smoke: Tappūtī is distilling in the corner.'],
    death: ['Tappūtī corks her flasks and is gone.'],
  }),
  m({
    id: 'smith', name: 'Ili-iddinam the smith', glyph: 'p', color: 0xff9a50, depth: 2, hp: '20d10', ac: 30, speed: 1, xp: 0,
    blows: [], flags: ['unique', 'friendly', 'stationary', 'visitor'], visitor: 'smith',
    traits: 'A travelling smith with a portable forge. He reforges what you wield or wear with a piece from your pack: it keeps its own form and takes the better bonuses of the two. One forging, for a fee, and one time in eight the metal cracks and the piece from your pack is lost for nothing.',
    sight: ['Ili-iddinam the smith has a small forge going here; the bellows breathe.', 'Hammer on bronze: a travelling smith is at work.'],
    death: ['The smith banks his fire and goes.'],
  }),
  m({
    id: 'tamkaru', name: 'Puzur-Aššur the tamkāru', glyph: 'p', color: 0xffd060, depth: 2, hp: '20d10', ac: 30, speed: 1, xp: 0,
    blows: [], flags: ['unique', 'friendly', 'stationary', 'visitor'], visitor: 'caravan',
    traits: 'A caravan merchant of the Assur trade, with donkeys and packs. He buys what you carry and sells healing, food, ammunition and a few deeper pieces, at caravan prices. A Merchant\'s Letter calls him to you.',
    sight: ['Bells and donkeys: Puzur-Aššur the tamkāru has unpacked his caravan here.', 'A caravan merchant has spread his goods on a cloth.'],
    death: ['The caravan moves on.'],
  }),
  // Never placed at random: someone from the town who runs up with a gift after a deep descent.
  m({
    id: 'grateful', name: 'grateful townsperson', glyph: 'p', color: 0xffd890, depth: 0, hp: '2d4', ac: 1, speed: 2, xp: 0,
    blows: [], flags: ['town', 'friendly'],
    traits: 'Never placed at random: back in Eridu after going deeper than ever, four times in ten one runs up with a gift. Never attacks and is never attacked; walking into one talks to it.',
    sight: ['Someone in the crowd waves and starts running toward you.'],
    death: ['The townsperson falls, and the crowd goes quiet.'],
  }),
  m({
    id: 'dog', name: 'scruffy little dog', glyph: 'D', color: 0xa08060, depth: 0, hp: '1d6', ac: 1, speed: 1, xp: 0,
    blows: [{ verb: 'bites', dice: '1d2' }], flags: ['town'], erratic: 0.3,
    sight: ['A scruffy little dog barks at your torch.'],
    death: ['The scruffy dog yelps once and is still.'],
  }),

  // ── 50 ft ────────────────────────────────────────────────────────
  m({
    id: 'rat', name: 'giant rat', glyph: 'r', color: 0x9c6b3c, depth: 1, hp: '1d5', ac: 1, speed: 1, xp: 1,
    blows: [{ verb: 'bites', dice: '1d3' }],
    sight: ['A giant rat squeals in the dark.', 'Something with a long tail scuttles just out of the light.'],
    hit: ['The rat\'s teeth find your ankle.'],
    death: ['The giant rat twitches and dies.'],
  }),
  m({
    id: 'utukku', name: 'lesser utukku', glyph: 'q', color: 0x5fae5f, depth: 1, hp: '2d6', ac: 3, speed: 1, xp: 3,
    blows: [{ verb: 'hits', dice: '1d5' }],
    sight: ['A lesser utukku hisses and raises a rusty blade.'],
    hit: ['The utukku jabs at you, chattering.'],
    death: ['The lesser utukku comes apart like smoke.'],
  }),
  m({
    id: 'jackal', name: 'jackal', glyph: 'j', color: 0xd2b04c, depth: 1, hp: '1d7', ac: 2, speed: 1, xp: 1,
    blows: [{ verb: 'bites', dice: '1d3' }], flags: ['pack'],
    sight: ['A pack of jackals spills out of the shadows.', 'You hear yipping, too many voices to count.'],
    death: ['A jackal falls, and the pack howls.'],
  }),
  m({
    id: 'worms', name: 'white worm mass', glyph: 'w', color: 0xe8e8e8, depth: 1, hp: '3d4', ac: 1, speed: 0.5, xp: 2,
    blows: [{ verb: 'bites', dice: '1d2', effect: 'poison' }], erratic: 0.6,
    sight: ['A white worm mass heaves on the floor.', 'The floor is moving. It is worms.'],
    death: ['The worm mass bursts and goes still.'],
  }),

  // ── 100 ft ──────────────────────────────────────────────────────
  m({
    id: 'kusarikku', name: 'Kusarikku, the Bull-Man', glyph: 'H', color: 0xf0d080, depth: 2, hp: '6d4', ac: 4, speed: 1, xp: 30,
    blows: [{ verb: 'gores', dice: '1d5' }], flags: ['unique'], erratic: 0.2,
    lunge: { tell: 'Kusarikku paws the floor and lowers his horns.', leap: 'Kusarikku charges!', miss: 'Kusarikku thunders past where you stood and staggers.' },
    traits: 'Paws the floor before he charges down a clear line; step out of it and he staggers past.',
    sight: ['Kusarikku, the Bull-Man, lowers his horns.'],
    death: ['Kusarikku falls to his knees and does not rise.'],
  }),
  m({
    id: 'urmahlullu', name: 'Urmahlullu, the Lion-Man', glyph: 'H', color: 0xe0c070, depth: 2, hp: '7d4', ac: 4, speed: 1, xp: 30,
    blows: [{ verb: 'mauls', dice: '1d7' }], flags: ['unique'], erratic: 0.2,
    lunge: { tell: 'Urmahlullu crouches low, his tail lashing.', leap: 'Urmahlullu springs!', miss: 'Urmahlullu lands where you stood and stumbles.' },
    traits: 'Crouches before he springs down a clear line; step out of it and he stumbles.',
    sight: ['Urmahlullu, the Lion-Man, bares his teeth.'],
    death: ['Urmahlullu will guard no more doorways.'],
  }),
  m({
    id: 'spider', name: 'cave spider', glyph: 'S', color: 0x9a7ae0, depth: 2, hp: '1d4', ac: 2, speed: 2, xp: 1,
    blows: [{ verb: 'bites', dice: '1d4' }], flags: ['pack'],
    sight: ['Cave spiders pour from a crack in the wall.', 'Many legs click on the stone.'],
    death: ['A cave spider curls up its legs.'],
  }),
  m({
    id: 'eye', name: 'floating eye', glyph: 'e', color: 0x9fd8ff, depth: 2, hp: '5d8', ac: 2, speed: 1, xp: 4,
    blows: [{ verb: 'gazes at', dice: '0', effect: 'para' }], flags: ['stationary'], fx: 'eye',
    sight: ['A floating eye hangs in the air, unblinking.', 'A floating eye turns slowly to follow you.'],
    death: ['The floating eye closes at last.'],
  }),
  m({
    id: 'utukku2', name: 'utukku', glyph: 'q', color: 0x3c9f4c, depth: 2, hp: '3d9', ac: 4, speed: 1, xp: 9,
    blows: [{ verb: 'hits', dice: '1d8' }],
    sight: ['An utukku blocks the way, growling.'],
    death: ['The utukku topples and fades.'],
  }),

  // ── 150 ft ────────────────────────────────────────────────────────
  m({
    id: 'gallu1', name: 'gallû whelp', glyph: 'o', color: 0xa9a37c, depth: 3, hp: '4d8', ac: 5, speed: 1, xp: 10,
    blows: [{ verb: 'hits', dice: '1d8' }], flags: ['pack'],
    sight: ['A gallû whelp sneers at you from the dark.', 'Gallû whelps jeer in a tongue older than writing.'],
    death: ['The gallû whelp falls with a curse.'],
  }),
  m({
    id: 'gallu2', name: 'gallû', glyph: 'o', color: 0x7c9f5a, depth: 3, hp: '5d8', ac: 6, speed: 1, xp: 15,
    blows: [{ verb: 'hits', dice: '1d8' }], flags: ['pack'],
    sight: ['Gallû swarm out of a side passage.', 'You smell the gallû before you see them.'],
    death: ['A gallû drops, snarling.'],
  }),
  m({
    id: 'humbaba', name: 'Humbaba, Guardian of the Cedars', glyph: 'P', color: 0xe0b060, depth: 3, hp: '10d10', ac: 8, speed: 1, xp: 90,
    blows: [{ verb: 'hits', dice: '1d10' }, { verb: 'hits', dice: '1d10' }], flags: ['unique'],
    sight: ['Humbaba, Guardian of the Cedars, roars, and the passage shakes.', 'Humbaba\'s face is a coil of entrails. It sees you.'],
    death: ['Humbaba falls. The cedars are safe from him now.'],
  }),
  m({
    id: 'jelly', name: 'yellow jelly', glyph: 'J', color: 0xe8e050, depth: 3, hp: '10d8', ac: 1, speed: 1, xp: 15,
    blows: [{ verb: 'touches', dice: '1d6', effect: 'poison' }], flags: ['stationary'],
    sight: ['A yellow jelly glistens wetly against the wall.', 'The yellow jelly pulses slowly.'],
    death: ['The yellow jelly sags into a puddle.'],
  }),

  // ── 200 ft ────────────────────────────────────────────────────────
  m({
    id: 'lamashtu', name: 'Lamashtu, Daughter of Anu', glyph: 'B', color: 0x6fcf6f, depth: 4, hp: '15d10', ac: 10, speed: 1, xp: 150,
    blows: [{ verb: 'hits', dice: '1d5' }, { verb: 'touches', dice: '0', effect: 'steal' }], flags: ['unique'],
    spells: { freq: 4, list: ['missile', 'heal', 'blink'] },
    sight: ['Lamashtu, Daughter of Anu, smiles thinly.', 'Lamashtu murmurs sweet poison.'],
    hit: ['Lamashtu whispers lies as she strikes.', 'Lamashtu\'s hand is in your pack.'],
    death: ['Lamashtu gasps a last curse upon your name.'],
  }),
  m({
    id: 'gallu3', name: 'black gallû', glyph: 'o', color: 0x6c6c88, depth: 4, hp: '6d10', ac: 10, speed: 1, xp: 20,
    blows: [{ verb: 'hits', dice: '1d10' }], flags: ['pack'],
    sight: ['A band of black gallû marches out of the dark.', 'Black gallû, armed and grim.'],
    death: ['The black gallû falls with a clatter.'],
  }),
  m({
    id: 'zombie', name: 'zombified human', glyph: 'z', color: 0x8a9a7a, depth: 4, hp: '10d10', ac: 6, speed: 0.5, xp: 18,
    blows: [{ verb: 'hits', dice: '1d8' }, { verb: 'hits', dice: '1d8' }],
    sight: ['A zombified human shambles toward you.', 'Something dead is walking.'],
    death: ['The zombie stops moving. Again.'],
  }),
  m({
    id: 'cultist', name: 'shadow cultist', glyph: 'p', color: 0x9a8ad0, depth: 4, hp: '6d10', ac: 9, speed: 1, xp: 25,
    blows: [{ verb: 'hits', dice: '1d8' }], spells: { freq: 5, list: ['missile', 'confuse'] },
    sight: ['A shadow cultist steps from the dark, chanting.'],
    death: ['The shadow cultist crumples without a sound.'],
  }),
  m({
    id: 'shrieker', name: 'shrieker mushroom patch', glyph: ',', color: 0xffd23f, depth: 4, hp: '1d3', ac: 1, speed: 1, xp: 1,
    blows: [], flags: ['stationary'],
    sight: ['A patch of pale mushrooms quivers as you approach.'],
    death: ['The shrieker gives one last thin scream.'],
  }),

  // ── 250 ft ───────────────────────────────────────────────────
  m({
    id: 'plaguehound', name: 'plague hound', glyph: 'C', color: 0x9a9a9a, depth: 5, hp: '6d8', ac: 8, speed: 2, xp: 30,
    blows: [{ verb: 'bites', dice: '1d8' }], flags: ['pack'],
    sight: ['Plague hounds! Gray shapes circle at the edge of the light.', 'A plague hound howls, and others answer.'],
    death: ['A plague hound falls, and the howling stops.'],
  }),
  m({
    id: 'claygiant', name: 'clay giant', glyph: 'P', color: 0x6a9a5a, depth: 5, hp: '12d10', ac: 12, speed: 1, xp: 60,
    blows: [{ verb: 'hits', dice: '1d12' }, { verb: 'stamps on', dice: '1d10' }],
    sight: ['A clay giant lumbers out of the dark.', 'The ground shakes. A clay giant.'],
    death: ['The clay giant crashes to the ground and cracks.'],
  }),
  m({
    id: 'lahmu', name: 'lahmu', glyph: 'o', color: 0xc09a7a, depth: 5, hp: '13d10', ac: 12, speed: 1, xp: 50,
    blows: [{ verb: 'hits', dice: '2d8' }, { verb: 'hits', dice: '2d8' }],
    sight: ['A lahmu, hairy and huge, bellows and hefts its club.'],
    death: ['The lahmu falls like a felled cedar.'],
  }),
  m({
    id: 'lilu', name: 'lilû', glyph: 'G', color: 0xd8d8ff, depth: 5, hp: '2d6', ac: 5, speed: 3, xp: 8,
    blows: [{ verb: 'touches', dice: '1d2', effect: 'confuse' }], erratic: 0.75, fx: 'static',
    sight: ['Something unseen knocks a stone across the floor.', 'A lilû, a wind-spirit, flickers past your torch.'],
    death: ['The lilû fades with a sigh.'],
  }),

  // ── 300 ft ───────────────────────────────────────────────────────────
  m({
    id: 'basaltgiant', name: 'basalt giant', glyph: 'P', color: 0xa8a898, depth: 6, hp: '15d10', ac: 16, speed: 1, xp: 85,
    blows: [{ verb: 'hits', dice: '1d12' }, { verb: 'hits', dice: '1d12' }, { verb: 'crushes', dice: '3d4' }],
    sight: ['A basalt giant stands like part of the wall, until it moves.'],
    death: ['The basalt giant crumbles into gravel.'],
  }),
  m({
    id: 'edimmu', name: 'edimmu', glyph: 'V', color: 0x8aaa7a, depth: 6, hp: '14d10', ac: 12, speed: 1, xp: 95,
    blows: [{ verb: 'claws', dice: '1d6', effect: 'para' }, { verb: 'bites', dice: '1d8', effect: 'poison' }],
    // The unburied dead strike from a distance too: an archer can no longer stand off for free.
    spells: { freq: 7, list: ['missile'] },
    sight: ['An edimmu, a ghost of the unburied dead, crouches over something.', 'An edimmu whispers your name, {name}.'],
    hit: ['The edimmu\'s touch is cold as a grave.'],
    death: ['The edimmu falls and does not get up.'],
  }),
  m({
    id: 'kurpriest', name: 'priest of Kur', glyph: 'p', color: 0xc070ff, depth: 6, hp: '10d10', ac: 12, speed: 1, xp: 110,
    blows: [{ verb: 'hits', dice: '1d10' }], spells: { freq: 4, list: ['missile', 'confuse', 'heal', 'summon'] },
    sight: ['A priest of Kur raises a hand wreathed in shadow.'],
    death: ['The priest of Kur\'s prayer dies with him.'],
  }),
  m({
    id: 'pazuzu', name: 'Pazuzu, King of the Wind Demons', glyph: 'B', color: 0xe09050, depth: 6, hp: '35d10', ac: 20, speed: 1, xp: 550,
    blows: [{ verb: 'hits', dice: '1d12' }, { verb: 'hits', dice: '1d12' }, { verb: 'hits', dice: '1d10' }], flags: ['unique'],
    sight: ['Pazuzu, King of the Wind Demons, spreads four wings.'],
    death: ['Pazuzu falls. The hot wind dies with him.'],
  }),

  // ── 350 ft ───────────────────────────────────────────────────────────────
  m({
    id: 'zaqiqu', name: 'zaqiqu dream-spirit', glyph: 'G', color: 0xff7ad0, depth: 7, hp: '15d10', ac: 14, speed: 1, xp: 200,
    blows: [{ verb: 'gazes at', dice: '2d6', effect: 'para' }], spells: { freq: 3, list: ['mind', 'confuse'] }, fx: 'void',
    sight: ['A zaqiqu turns toward you. You feel it behind your eyes.', 'A dream-spirit drifts out of the dark.'],
    hit: ['The zaqiqu\'s thoughts scrape at yours.'],
    death: ['The zaqiqu\'s grip on your mind lets go.'],
  }),
  m({
    id: 'gallu4', name: 'gallû warden', glyph: 'o', color: 0x7a8a7a, depth: 7, hp: '10d10', ac: 16, speed: 1, xp: 68, flags: ['pack'],
    blows: [{ verb: 'hits', dice: '1d12' }, { verb: 'hits', dice: '1d12' }],
    sight: ['Gallû wardens march in close order, shields up.', 'A gallû warden barks orders.'],
    death: ['A gallû warden falls in its armor.'],
  }),
  m({
    id: 'vortex', name: 'fire vortex', glyph: 'v', color: 0xff7a2a, depth: 7, hp: '9d9', ac: 10, speed: 2, xp: 100,
    blows: [{ verb: 'engulfs', dice: '3d8', effect: 'fire' }], erratic: 0.5, fx: 'embers',
    sight: ['A fire vortex roars through the corridor.'],
    death: ['The fire vortex gutters out.'],
  }),
  m({
    id: 'illusionist', name: 'illusionist', glyph: 'p', color: 0xe0a0ff, depth: 7, hp: '6d8', ac: 12, speed: 2, xp: 120,
    blows: [{ verb: 'hits', dice: '2d2' }, { verb: 'touches', dice: '1d6', effect: 'confuse' }], flags: ['blink'],
    spells: { freq: 3, list: ['blink', 'confuse'] },
    sight: ['An illusionist is here. Or there. Or both.'],
    death: ['The illusionist was real after all.'],
  }),

  // ── 400 ft ────────────────────────────────────────────────────────────
  m({
    id: 'etemmu', name: 'etemmu', glyph: 'W', color: 0xb0c0e8, depth: 8, hp: '15d10', ac: 18, speed: 1, xp: 280,
    blows: [{ verb: 'hits', dice: '1d8' }, { verb: 'touches', dice: '1d8', effect: 'drain' }], spells: { freq: 6, list: ['confuse', 'missile'] }, fx: 'static',
    sight: ['An etemmu drifts out of the cold.', 'You hear a voice from an old grave.'],
    death: ['The etemmu returns to its grave.'],
  }),
  m({
    id: 'bashmu', name: 'young bašmu', glyph: 'R', color: 0x7ab04a, depth: 8, hp: '29d10', ac: 25, speed: 1, xp: 300,
    blows: [{ verb: 'bites', dice: '2d8', effect: 'poison' }, { verb: 'crushes', dice: '1d10' }, { verb: 'bites', dice: '1d8', effect: 'poison' }],
    sight: ['A young bašmu, a horned serpent, uncoils, venom bright on its fangs.'],
    death: ['The young bašmu thrashes once and lies still.'],
  }),
  m({
    id: 'asakku', name: 'asakku rock-demon', glyph: 'X', color: 0x6a7a9a, depth: 8, hp: '24d10', ac: 25, speed: 1, xp: 400, flags: ['pack'],
    blows: [{ verb: 'hits', dice: '1d12' }, { verb: 'bites', dice: '2d8' }],
    sight: ['Asakku, rock-demons, huge and silent, close in.'],
    death: ['An asakku falls like a landslide.'],
  }),

  // ── 450 ft ───────────────────────────────────────────────────────────────
  m({
    id: 'mushhushshu', name: 'young mušḫuššu', glyph: 'd', color: 0xff4a3a, depth: 9, hp: '30d10', ac: 28, speed: 1, xp: 450,
    blows: [{ verb: 'claws', dice: '1d9' }, { verb: 'bites', dice: '2d10', effect: 'fire' }], spells: { freq: 8, list: ['breathFire'] }, fx: 'embers',
    sight: ['A young mušḫuššu, the serpent-dragon, rises on its eagle hind legs, smoke curling from its jaws.'],
    death: ['The young mušḫuššu dies in a gout of flame.'],
  }),
  // The serpent of the Gilgameš story: it ate the plant of youth while he bathed, and shed its skin.
  m({
    id: 'serpent', name: 'the Serpent', glyph: 'R', color: 0xd8d890, depth: 9, hp: '26d10', ac: 26, speed: 2, xp: 1100, flags: ['unique'],
    blows: [{ verb: 'bites', dice: '2d10', effect: 'poison' }, { verb: 'coils around', dice: '2d8' }, { verb: 'bites', dice: '1d10', effect: 'poison' }],
    spells: { freq: 6, list: ['blink'] },
    traits: 'Below a third of its health it sheds its skin, once, and is whole again.',
    sight: [
      'The Serpent that ate the plant of youth while Gilgameš bathed slides out of the dark, new-skinned.',
      'Something long and pale moves at the edge of your light. An old skin lies behind it.',
    ],
    hit: ['The Serpent\'s coils tighten around you.', 'Cold scales slide over your arm.'],
    death: ['The Serpent lies still. This time there is no new skin under the old.'],
  }),
  m({
    id: 'gidim', name: 'gidim shade', glyph: 'G', color: 0x8a5ac0, depth: 9, hp: '30d10', ac: 30, speed: 1, xp: 600,
    blows: [{ verb: 'touches', dice: '1d12', effect: 'drain' }], spells: { freq: 4, list: ['mind', 'blink', 'frost'] }, fx: 'void',
    sight: ['A gidim shade seeps out of the wall.', 'The gidim moves like you do, a moment behind.'],
    death: ['The gidim shade unravels.'],
  }),
  m({
    id: 'maw', name: 'Maw of Kur', glyph: 'Q', color: 0xff60c0, depth: 9, hp: '6d8', ac: 1, speed: 1, xp: 250,
    blows: [], flags: ['stationary'], spells: { freq: 2, list: ['summon', 'blink'] }, fx: 'void',
    traits: 'Has no blows and never walks, but casts one turn in two: it calls up one or two monsters of this depth, or blinks away.',
    sight: ['A Maw of Kur pulses with sickly light.', 'The Maw calls, and something answers.'],
    death: ['The Maw of Kur collapses inward.'],
  }),
  // The final boss until Enki took his place; the id stays so older saves still load.
  m({
    id: 'nergal', name: 'Nergal, Lord of Plague', glyph: 'B', color: 0xff5a1a, depth: 9, hp: '30d10', ac: 30, speed: 1, xp: 3000,
    blows: [{ verb: 'hits', dice: '2d8', effect: 'fire' }, { verb: 'whips', dice: '2d8' }], flags: ['unique'],
    spells: { freq: 6, list: ['breathFire', 'summon'] }, fx: 'embers',
    sight: ['Nergal, Lord of Plague, steps out of the dark, hot with fever.', 'The heat of Nergal fills the hall.', 'Nergal lifts his mace, and the air turns sick.'],
    hit: ['Nergal\'s mace strikes like the noon sun.', 'Fever and flame wrap you.'],
    death: ['Nergal falls, and the fever goes out of the air.'],
  }),

  // ── 500 ft: The Abzu ──────────────────────────────────────────────────────────────
  m({
    id: 'enki', name: 'Enki, Lord of the Abzu', glyph: 'E', color: 0x30e0ff, depth: 10, hp: '50d20', ac: 30, speed: 1, xp: 3000,
    blows: [{ verb: 'hits', dice: '2d8', effect: 'cold' }, { verb: 'lashes', dice: '2d10' }], flags: ['unique', 'boss'],
    // The trickster: images of himself, and trading places with you, as often as cold water.
    spells: { freq: 4, list: ['illusion', 'swap', 'breathCold', 'confuse', 'illusion'] },
    traits: 'The trickster: he raises two images of himself out of the water, and the side panel can\'t tell them from him. Killing him wins the game.',
    sight: [
      'Enki, Lord of the Abzu, rises out of the sweet water. The me lie heaped behind him.',
      '"Once I drank with Inanna and gave the me away," says Enki. "Never again."',
      'The water around Enki goes still. He knows what you came for.',
    ],
    hit: ['Enki strikes like a flood through a broken levee.', 'Cold sweet water fills your mouth and nose.'],
    death: ['Enki sinks into the Abzu. The me are yours to carry home.'],
  }),
  // Enki's tricks: images of the god that cannot hurt you and dissolve when struck.
  m({
    id: 'enki-image', name: 'image of Enki', glyph: 'E', color: 0x30e0ff, depth: 10, hp: '1d1', ac: 10, speed: 1, xp: 0,
    blows: [], flags: ['illusion'],
    traits: 'Water in Enki\'s shape: it can\'t hurt you, splashes away at a blow, and counts for nothing. Never placed at random.',
    sight: ['Another Enki rises out of the water. Which one is he?'],
    death: ['The image of Enki was only water. It splashes across the floor.'],
  }),
]

export const MONSTER_BY_ID = new Map(MONSTERS.map(d => [d.id, d]))
