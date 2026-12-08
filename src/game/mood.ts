/**
 * Selfawarewolf's mood: a value from 1 (depression) to 5 (mania), 3 being level (euthymia), the
 * five states of Chorus's mood (~/apps/vespers/chorus). It follows a slow cycle of its own whose
 * swing the medication holds in: well medicated it barely leaves level; out of medication it runs
 * from one extreme to the other. What you do pushes it too: a kill, a stair down, a level gained
 * push it up; wounds and rest pull it down. Each band changes your light, your aim, how quickly the
 * world moves around you, whether you can rest, and what things are called (moodtext.ts).
 *
 * Naqbu has no mood: every function here reads level when the pack has none (pack.ts).
 */
import { WOLF } from './pack'

/** The bands, low to high, as Chorus names them. Index + 1 is the level. */
export const MOODS = ['depression', 'dysthymia', 'euthymia', 'hypomania', 'mania'] as const
export type MoodName = (typeof MOODS)[number]

export const MOOD = {
  /** Turns for one full swing of the cycle, and how far it varies run to run. */
  period: 900,
  /** The cycle's reach either side of level: medicated, and with no medication at all. */
  calm: 0.35,
  wild: 2.5,
  /** How quickly the mood follows where the cycle and your doings put it (per turn). */
  follow: 0.025,
  /** How much a push fades each turn. */
  fade: 0.994,
  /** A dose: how far it pulls you back toward level at once, and how much of the push it settles. */
  dose: 0.4,
} as const

/** Pushes from what you do (added to the mood's drive, which fades). */
export const PUSH = {
  kill: 0.12,
  unique: 0.45,
  descend: 0.35,
  levelUp: 0.3,
  gold: 0.02,
  /** A blow taking a fifth of your health or more, and being near death. */
  wound: -0.25,
  nearDeath: -0.5,
  /** Each turn of rest. */
  rest: -0.006,
} as const

/** What each band does to play, low to high. */
export const BAND = {
  light: [-2, -1, 0, 1, 1],
  hit: [-2, -1, 0, 2, 3],
  ac: [0, 0, 0, 0, -3],
  /** How much the world around you moves for each move of yours (1 as in Naqbu). */
  world: [1.3, 1.1, 1, 0.9, 0.75],
  /** Regeneration: the period between heals is multiplied by this. */
  regen: [2, 1.4, 1, 1, 1.2],
} as const

export interface MoodState {
  /** 1..5. */
  mood: number
  /** Where the cycle stands (radians). */
  phase: number
  /** Turns for this run's swing. */
  period: number
  /** What you have done lately, fading. */
  drive: number
}

/** A run's mood, starting just under level with the cycle somewhere random. */
export function newMood(rand: () => number): MoodState {
  return { mood: 2.8 + rand() * 0.4, phase: rand() * Math.PI * 2, period: MOOD.period * (0.8 + rand() * 0.4), drive: 0 }
}

/** The band, 1-5 (level when there is no mood). */
export function moodLevel(s: MoodState | undefined): number {
  if (!WOLF || !s) return 3
  return Math.max(1, Math.min(5, Math.round(s.mood)))
}

/** How steady the medication keeps you: 1 well medicated, 0 out. `meds` is the food clock. */
export function steadiness(meds: number, full: number): number {
  return Math.max(0, Math.min(1, meds / (full * 0.5)))
}

/** One turn: the cycle moves on, the drive fades, the mood follows. Returns the new band. */
export function moodTurn(s: MoodState, meds: number, full: number): number {
  s.phase += (Math.PI * 2) / s.period
  s.drive *= MOOD.fade
  const reach = MOOD.calm + (MOOD.wild - MOOD.calm) * (1 - steadiness(meds, full))
  const target = 3 + reach * Math.sin(s.phase) + s.drive
  s.mood = Math.max(1, Math.min(5, s.mood + (target - s.mood) * MOOD.follow))
  return moodLevel(s)
}

/** A push from something you did. */
export function push(s: MoodState, by: number): void {
  s.drive = Math.max(-2.5, Math.min(2.5, s.drive + by))
}

/** A dose: back toward level at once, and the drive settles. */
export function dose(s: MoodState): void {
  s.mood += (3 - s.mood) * MOOD.dose
  s.drive *= 1 - MOOD.dose
}

/** A band's effect from one of BAND's rows. */
export const band = <T>(row: readonly T[], level: number): T => row[Math.max(1, Math.min(5, level)) - 1]
