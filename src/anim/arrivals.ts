/**
 * At 200 ft a road draws itself into the dark; sand blows along it, and footprints fade.
 * Calm holds the road still. A key ends it. It decorates floor, walls and unseen map cells,
 * never revealing their contents or covering creatures, items, doors, stairs or the hero.
 */
import { COLS, F, ROWS, type Term } from '../core/term'
import { MAP_H, MAP_W, MAP_X, MAP_Y } from '../game/mapgen'
import { WOLF } from '../game/pack'
import { type CellFx, mutable } from './layer'
import { blend, paintCell } from './spells'

/** Its own region, so a spell on the map does not replace it and a key can end it alone. */
export const ARRIVAL_REGION = 'arrival'

/** The road drawing itself, then sand, then it fades. The whole moment is `roadLength`. */
export const ROAD = { delay: 1.15, draw: 1.25, sand: 0.85, fade: 0.4, max: 22 } as const

export const roadLength = ROAD.delay + ROAD.draw + ROAD.sand + ROAD.fade

const CLAY: readonly [number, number, number] = [0.83, 0.62, 0.34]
const PRINT: readonly [number, number, number] = [0.45, 0.3, 0.16]
const SAND: readonly [number, number, number] = [0.95, 0.84, 0.55]
/** A floor tone to sink back into, so a fading letter does not drop to black. */
const SINK: readonly [number, number, number] = [0.42, 0.38, 0.3]

export interface RoadCell {
  i: number
  x: number
  y: number
  /** Across the screen, so the road is a bar; otherwise it runs down the screen. */
  horiz: boolean
}

/**
 * The longest straight run of floor from (cx, cy), not counting the cell you stand on. South wins
 * a tie, then east, then west, then north, so the road prefers to run on down.
 */
export function roadCells(term: Term, cx: number, cy: number): RoadCell[] {
  const dirs = [
    { dx: 0, dy: 1, horiz: false },
    { dx: 1, dy: 0, horiz: true },
    { dx: -1, dy: 0, horiz: true },
    { dx: 0, dy: -1, horiz: false },
  ]
  let best: RoadCell[] = []
  for (const d of dirs) {
    const run: RoadCell[] = []
    for (let n = 1; n <= ROAD.max; n++) {
      const x = cx + d.dx * n
      const y = cy + d.dy * n
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) break
      const i = y * COLS + x
      // On along the floor and on into the dark; a wall, a door or anything standing there ends it.
      const dark = darkCell(term, x, y)
      if (!dark && (!mutable(term, i) || term.layer[i] !== 0)) break
      run.push({ i, x, y, horiz: d.horiz })
    }
    if (run.length > best.length) best = run
  }
  return best
}

/** A map cell nothing has been drawn on yet: the dark of the unseen level, inside the map window. */
export function darkCell(term: Term, x: number, y: number): boolean {
  if (x < MAP_X || y < MAP_Y || x >= MAP_X + MAP_W || y >= MAP_Y + MAP_H) return false
  return term.glyph[y * COLS + x] === 0
}

/** Walls beside a road cell take a little of its clay. */
const clayBeside = (term: Term, x: number, y: number, k: number) => {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nx = x + dx
    const ny = y + dy
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue
    const i = ny * COLS + nx
    if (mutable(term, i) && term.layer[i] === 1) blend(term, i, CLAY, k)
  }
}

/** A road letter laid in the dark sits on the floor's plane, as a floor letter would. */
const onFloor = (term: Term, i: number) => {
  if (term.glyph[i] !== 0) return
  term.flags[i] |= F.MAP
  term.layer[i] = 0
}

const theRoad = (cx: number, cy: number): CellFx => {
  let snapped = false
  return {
    region: ARRIVAL_REGION,
    snap: () => (snapped = true),
    draw(term, t, calm) {
      if (snapped || t >= roadLength) return false
      const cells = roadCells(term, cx, cy)
      if (calm) {
        for (const c of cells) {
          onFloor(term, c.i)
          paintCell(term, c.i, c.horiz ? '═' : '║', CLAY[0], CLAY[1], CLAY[2])
          clayBeside(term, c.x, c.y, 0.4)
        }
        return true
      }
      if (t < ROAD.delay) return true
      const fadeStart = ROAD.delay + ROAD.draw + ROAD.sand
      const fading = t >= fadeStart
      const fadeK = fading ? 1 - (t - fadeStart) / ROAD.fade : 1
      const u = t - ROAD.delay
      const count = cells.length
      for (let n = 0; n < count; n++) {
        const appear = ROAD.delay + (n / count) * ROAD.draw
        if (t < appear) continue
        const c = cells[n]
        const age = t - appear
        if (fading && fadeK < 0.35) {
          blend(term, c.i, CLAY, (fadeK / 0.35) * 0.5)
          clayBeside(term, c.x, c.y, 0.25 * fadeK)
          continue
        }
        let ch = c.horiz ? '═' : '║'
        let col = CLAY
        if (!fading && age >= 0.1 && age < 0.48) {
          ch = '∴'
          col = PRINT
        } else if (!fading && age >= 0.48 && (n - Math.floor(u * 5)) % 5 === 0) {
          // Grains step away from you, a few at a time, never the whole road at once.
          ch = '·'
          col = SAND
        }
        const scale = fading ? fadeK : 1
        onFloor(term, c.i)
        paintCell(term, c.i, ch, col[0] * scale + SINK[0] * (1 - scale), col[1] * scale + SINK[1] * (1 - scale), col[2] * scale + SINK[2] * (1 - scale))
        clayBeside(term, c.x, c.y, 0.4 * scale)
      }
      return true
    },
  }
}

/** The road at 200 ft; other depths and the other game have no map arrival overlay. */
export function placeArrival(depth: number, cx: number, cy: number): CellFx | null {
  if (WOLF) return null
  if (depth === 4) return theRoad(cx, cy)
  return null
}
