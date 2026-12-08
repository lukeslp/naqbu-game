/**
 * A game pack: everything that makes a game on this engine its own, laid over the engine's data by
 * id. A pack keeps every monster, item and place id, their numbers and their mechanics, and replaces
 * only what they are called, what they say, how they look and the words around them. The build
 * picks the pack (VITE_GAME; see src/game/pack.ts); the default is Naqbu, which has no overlay.
 *
 * Any text may vary with the player's mood, in Chorus's syntax (~/apps/vespers/chorus):
 *   {mood: low | level | high}            three bands: 1-2, 3, 4-5
 *   {mood: dep | dys | eu | hypo | mania} one variant per mood
 *   {mood: low | not low}                 two bands
 * A game without a mood reads every variant as level (euthymia).
 */

export interface ThemeOverlay {
  /** The place's name (the cue on arrival, the status line). */
  title: string
  /** Its first words, on first arrival (each a message line). */
  intro: string[]
  /** What the place says now and then. */
  ambient: string[]
  wall?: number
  voidA?: number
  voidB?: number
}

export interface MonsterOverlay {
  name: string
  /** For the side panel's IN VIEW list: at most 11 letters (variants allowed, each within 11). */
  short?: string
  glyph?: string
  color?: number
  /** First time it is seen on a level. */
  sight: string[]
  hit?: string[]
  death: string[]
  /** What sets it apart, for a card. */
  traits?: string
  /** A spring's tell, leap and miss (MonsterDef.lunge), in this telling's words. */
  lunge?: { tell: string; leap: string; miss: string }
}

export interface ItemOverlay {
  name: string
  glyph?: string
  color?: number
}

export interface StoreOverlay {
  name: string
  owner: string
  /** The sign on the building in town: capitals, at most 9 letters. */
  sign: string
}
