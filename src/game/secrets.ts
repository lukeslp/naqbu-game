import type { Rng } from '../core/rng'
import { lineOfSight } from './fov'
import { idx, inBounds } from './mapgen'
import { T, type Level } from './types'

/** A tell in the stone can be noticed nearby, but never across the whole room. */
export const SECRET_NOTICE_RADIUS = 4

export interface SecretObserver {
  x: number
  y: number
  lightRadius: number
  /** Waiting and resting give the surrounding stone a more careful look. */
  searching?: boolean
  god?: string | null
}

/** Each square of distance makes a secret door four times harder to notice. */
export function secretNoticeChance(distance: number, searching = false, god?: string | null): number {
  if (!Number.isFinite(distance) || distance < 1 || distance > SECRET_NOTICE_RADIUS) return 0
  const nearby = searching ? 0.4 : 0.16
  return nearby * (god === 'samas' ? 2 : 1) / 4 ** (distance - 1)
}

/**
 * Roll once for each hidden door the hero could see on this turn. This does not change the
 * level: the caller reveals successful doors, announces them and interrupts automatic travel.
 * Call only when a turn is spent, using the run's seeded RNG. Menus and rendering do not search.
 */
export function noticeSecrets(lv: Level, observer: SecretObserver, rng: Pick<Rng, 'chance'>): [number, number][] {
  const { x, y, lightRadius, searching, god } = observer
  if (!Number.isInteger(x) || !Number.isInteger(y) || !inBounds(lv, x, y)) return []
  // Sight uses a circular radius, while walking distance counts diagonal steps too.
  const sight = lineOfSight(lv, x, y, Math.ceil(SECRET_NOTICE_RADIUS * Math.SQRT2))
  const found: [number, number][] = []
  for (let sy = Math.max(0, y - SECRET_NOTICE_RADIUS); sy <= Math.min(lv.h - 1, y + SECRET_NOTICE_RADIUS); sy++) {
    for (let sx = Math.max(0, x - SECRET_NOTICE_RADIUS); sx <= Math.min(lv.w - 1, x + SECRET_NOTICE_RADIUS); sx++) {
      const i = idx(lv, sx, sy)
      if (lv.tiles[i] !== T.SECRET || !sight[i]) continue
      const distance = Math.max(Math.abs(sx - x), Math.abs(sy - y))
      if (distance > lightRadius && !lv.lit[i]) continue
      const chance = secretNoticeChance(distance, searching, god)
      if (chance > 0 && rng.chance(chance)) found.push([sx, sy])
    }
  }
  return found
}
