/**
 * A swell, on the heavy water levels (style.ts `swell`): now and then, not often, the view goes to
 * a layered camera a tier past the lab's Deep preset and rocks evenly, to one side and back along
 * one axis, then settles flat.
 * Nothing the player does tips it. Every swell tips the map at its strong far points, and a heavy
 * one at all four: what lies on the floor slides to the walls on the low side (Game.slideItems),
 * and back again as the rock swings the other way. The water's own sway (waterAt) runs across the
 * rock, so it never moves in a straight line.
 */

export const SWELL = {
  /** Seconds a swell lasts, and how many times it rocks to each side and back in that time. */
  seconds: 9,
  rocks: 2,
  /**
   * The camera it goes to at its height, a tier past Deep: degrees of turn, layer height, how close.
   * At full strength the walls shift most of a cell against the floor and you, highest, two or more.
   */
  turn: 12,
  layerGap: 4,
  close: 0.85,
  /** A swell this strong (0..1) is heavy: it tips the map at all four far points, not only the two strong ones. */
  heavy: 0.75,
  /** How much of the water's own sway (waterAt) runs across the rock, as a share of its strength. */
  cross: 0.35,
  /** How far a swell must lean at a far point (its strength there, 0..1) to tip the map; every swell does at its two strong ones. */
  tip: 0.3,
  /** Seconds before the first swell on arriving, and between swells after that (each a range). */
  first: [25, 50] as const,
  between: [60, 120] as const,
}

/**
 * Where a swell is at `f` (0..1 through it): `e`, how far the deep camera has come in (0 flat, 1 at
 * its height), and `p`, the rock, -1..1. The rock is a sine under a smooth envelope, so it leans as
 * far one way as the other.
 */
export function swellAt(f: number, rocks: number = SWELL.rocks): { e: number; p: number } {
  if (f <= 0 || f >= 1) return { e: 0, p: 0 }
  const e = Math.sin(Math.PI * f) ** 2
  return { e, p: Math.sin(2 * Math.PI * rocks * f) }
}

/** The far points of the rock: when they come (0..1) and which way it leans there (1 or -1). */
export function swellPeaks(rocks: number = SWELL.rocks): { f: number; side: 1 | -1 }[] {
  return Array.from({ length: rocks * 2 }, (_, k) => ({ f: (2 * k + 1) / (4 * rocks), side: (k % 2 ? -1 : 1) as 1 | -1 }))
}

/** A lean (y up, as on screen) to one square's step on the map, diagonal when it leans that way (y down). */
export function leanStep(x: number, y: number): [number, number] {
  const L = Math.hypot(x, y)
  if (L < 1e-6) return [0, 0]
  const sx = Math.abs(x / L) > 0.38 ? Math.sign(x) : 0
  const sy = Math.abs(y / L) > 0.38 ? -Math.sign(y) : 0
  return [sx, sy]
}

/** Each axis of the water's sway: three motions of its own, at periods that never line up. */
const WATER = [
  { periods: [9.3, 5.7, 4.1], phases: [0, 1.3, 0.4] },
  { periods: [12.1, 7.3, 4.6], phases: [0.7, 2.1, 1.9] },
] as const
const WATER_WEIGHTS = [1, 0.5, 0.2] as const
const WATER_SUM = WATER_WEIGHTS.reduce((s, w) => s + w, 0)

/**
 * Water's sway at `t` seconds (-1..1 each way, y up): on each axis a slow motion with two quicker,
 * smaller ones over it, so the view leans one way and then another, sideways as much as up and
 * down, never in a pattern and never settling into a tilt. Every part is a sine, so over time it
 * leans as far one way as the other. The drift, the palace relief and the swells all move with it.
 */
export function waterAt(t: number): [number, number] {
  const axis = (a: (typeof WATER)[number]) => a.periods.reduce((s, p, i) => s + WATER_WEIGHTS[i] * Math.sin((t / p) * Math.PI * 2 + a.phases[i]), 0) / WATER_SUM
  return [axis(WATER[0]), axis(WATER[1])]
}

/**
 * A drift, at 100 ft where water seeps through the gate (style.ts `drift`): a layered camera,
 * swaying with the water all the while (waterAt), never tipped. Small enough that every
 * letter keeps to its square: at the far point of a rock the walls shift under a twentieth of a
 * cell against the floor, monsters under a tenth and you about an eighth (height = layer x gap,
 * walls 1, monsters 2, you 3; the shift is height x tan(turn x reach)). It was about five times
 * that once, and letters crowded their neighbors. The experimental palace relief rocks the same way, by
 * as little (RELIEF_DRIFT_TURN), on its own taller layers.
 */
export const DRIFT = { turn: 3, layerGap: 1.2, close: 0.55, reach: [0.75, 0.75] as const }

/**
 * Degrees the palace relief turns as it drifts, or toward a moving pointer. Its layers are 4.2
 * apart (they make its carving and shadows), so the turn stays small: you shift about a seventh of
 * a cell at the far point.
 */
export const RELIEF_DRIFT_TURN = 1

/** The drift's lean at `t` seconds (-1..1 each way, y up): the water's sway, as far as the drift reaches. */
export function driftAt(t: number): [number, number] {
  const [x, y] = waterAt(t)
  return [x * DRIFT.reach[0], y * DRIFT.reach[1]]
}
