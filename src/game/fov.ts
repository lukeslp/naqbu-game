import { blocksSight, idx, inBounds } from './mapgen'
import type { Level, T } from './types'

const OCTANTS = [
  [1, 0, 0, 1], [0, 1, 1, 0], [0, -1, 1, 0], [-1, 0, 0, 1],
  [-1, 0, 0, -1], [0, -1, -1, 0], [0, 1, -1, 0], [1, 0, 0, -1],
]

/**
 * Line of sight from (ox, oy) within `radius`, using recursive shadowcasting. Returns a mask of
 * tiles in sight. Callers combine it with light radius / lit rooms to decide visibility.
 */
export function lineOfSight(lv: Level, ox: number, oy: number, radius: number): Uint8Array {
  const out = new Uint8Array(lv.w * lv.h)
  out[idx(lv, ox, oy)] = 1
  const r2 = radius * radius
  const opaque = (x: number, y: number) => !inBounds(lv, x, y) || blocksSight(lv.tiles[idx(lv, x, y)] as T)

  const cast = (row: number, start: number, end: number, xx: number, xy: number, yx: number, yy: number) => {
    if (start < end) return
    let newStart = 0
    for (let j = row; j <= radius; j++) {
      let blocked = false
      for (let dx = -j, dy = -j; dx <= 0; dx++) {
        const lSlope = (dx - 0.5) / (dy + 0.5)
        const rSlope = (dx + 0.5) / (dy - 0.5)
        if (start < rSlope) continue
        if (end > lSlope) break
        const x = ox + dx * xx + dy * xy
        const y = oy + dx * yx + dy * yy
        if (inBounds(lv, x, y) && dx * dx + dy * dy <= r2) out[idx(lv, x, y)] = 1
        if (blocked) {
          if (opaque(x, y)) {
            newStart = rSlope
          } else {
            blocked = false
            start = newStart
          }
        } else if (opaque(x, y) && j < radius) {
          blocked = true
          cast(j + 1, start, lSlope, xx, xy, yx, yy)
          newStart = rSlope
        }
      }
      if (blocked) break
    }
  }

  for (const [xx, xy, yx, yy] of OCTANTS) cast(1, 1, 0, xx, xy, yx, yy)
  return out
}

/**
 * Straight line for bolts (Bresenham), excluding the origin, stopping at the first wall. (dx, dy)
 * is a direction: one of the eight compass steps, or the offset to a target, in which case the
 * bolt flies along the true line through it and on to its full range.
 */
export function boltPath(lv: Level, x0: number, y0: number, dx: number, dy: number, range = 12): [number, number][] {
  const path: [number, number][] = []
  const reach = Math.max(Math.abs(dx), Math.abs(dy))
  if (!reach) return path
  const k = Math.ceil(range / reach)
  for (const [x, y] of lineTo(x0, y0, x0 + dx * k, y0 + dy * k)) {
    if (path.length >= range || !inBounds(lv, x, y) || blocksSight(lv.tiles[idx(lv, x, y)] as T)) break
    path.push([x, y])
  }
  return path
}

/** Bresenham line between two points (excluding start). */
export function lineTo(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const pts: [number, number][] = []
  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  let x = x0
  let y = y0
  while (x !== x1 || y !== y1) {
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
    pts.push([x, y])
  }
  return pts
}
