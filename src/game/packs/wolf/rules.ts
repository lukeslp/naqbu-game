/**
 * Selfawarewolf's rules text: what you notice as your mood shifts band, and what the medication
 * clock says. The places, people and things are in world.ts and beings.ts.
 */

/** Said on entering a band, by where you came from: [from below, from above] for each level 1-5. */
export const MOOD_SHIFT: Record<number, [string, string]> = {
  1: ['', "Your legs are heavy. You can't remember why you came down here."],
  2: ['The worst of it lifts. You can move.', 'Everything takes a little more effort now.'],
  3: ['The grey lifts. You can think.', 'The noise in your head goes quiet. Where are you?'],
  4: ['You feel good. Better than good. You are close.', 'You come down a little. Still sharp.'],
  5: ['EVERYTHING IS CLEAR NOW. You know exactly where they are.', ''],
}

/** The medication clock's messages, as it crosses each mark (the food clock's places). */
export const MEDS_TEXT = {
  taken: 'You take your pills. The edges soften.',
  due: 'Your pills are due.',
  missed: "You've missed a dose. You can feel it coming.",
  out: "You're out of pills.",
  /** Trying to rest while manic. */
  wired: "You can't sit still. Not now. Not when you're this close.",
}

/** What people do when they reach you, in place of the engine's beasts' verbs (followed by "you."). */
export const BLOW_VERBS: Record<string, string> = {
  hits: '{mood: hits | hits | STRIKES}',
  touches: '{mood: grabs | takes hold of | GRABS}',
  'gazes at': '{mood: looks right through | stares at | GLARES AT}',
  crushes: 'shoves',
  claws: 'scratches',
  whips: 'swings at',
  'stamps on': 'kicks',
  mauls: '{mood: lays into | lays into | TRIES TO DESTROY}',
  lashes: 'lashes out at',
  gores: 'barrels into',
  engulfs: 'pins',
  'coils around': 'holds on to',
  begs: 'holds out a paper cup to',
  'drools on': '{mood: clings to | tugs at | GRABS AT}',
  bites: '{mood: turns on | snaps at | BITES}',
}

/** Lines the engine says in its own words, in this game's. */
export const WOLF_LINES = {
  /** The officer who will not quit (the Serpent's one renewal). */
  shed: '{mood: She just keeps coming. They always do. | Officer Reyes takes off her soaked coat, breathes, and starts again, calmer. | THE SHAPESHIFTER SHEDS HER SKIN AND RISES AGAIN!}',
  /** A street map read. */
  map: '{mood: The streets fold out around you. None of them lead anywhere good. | You get your bearings: the streets around you, as they are. | YOU SEE THE WHOLE GRID. EVERY ROUTE. EVERY EXIT HE COULD TAKE!}',
}

/** The meter's colors, low to high. */
export const MOOD_COLORS = [0x7a8a9a, 0x9aa8b0, 0x9fe8b0, 0xffd27a, 0xff6a4a] as const
