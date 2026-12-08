import type { Rng } from '../core/rng'
import { T, type Level, type Room } from './types'

/** The terminal's map window, and the town, which fits it. */
export const MAP_W = 66
export const MAP_H = 26
/** Where the map window sits on the 80x30 terminal (right of the sidebar, below the messages). */
export const MAP_X = 14
export const MAP_Y = 2
/** Dungeon levels are bigger than the screen; the view scrolls over them. */
export const DUNGEON_W = 88
export const DUNGEON_H = 34

export function emptyLevel(depth: number, w = MAP_W, h = MAP_H): Level {
  const n = w * h
  return {
    depth, w, h,
    tiles: new Uint8Array(n).fill(T.WALL), seen: new Uint8Array(n), lit: new Uint8Array(n), room: new Int16Array(n).fill(-1),
    rooms: [], items: [], monsters: [], up: null, down: [],
  }
}

export const idx = (lv: Level, x: number, y: number) => y * lv.w + x
export const inBounds = (lv: Level, x: number, y: number) => x >= 0 && y >= 0 && x < lv.w && y < lv.h

export function tileAt(lv: Level, x: number, y: number): T {
  return inBounds(lv, x, y) ? (lv.tiles[idx(lv, x, y)] as T) : T.PERM
}

export function isPassable(t: T): boolean {
  return t === T.FLOOR || t === T.OPEN || t === T.DOWN || t === T.UP || t === T.SHRINE || t >= T.SHOP
}

export function blocksSight(t: T): boolean {
  return t === T.WALL || t === T.PERM || t === T.DOOR || t === T.SECRET
}

function borderPerm(lv: Level): void {
  for (let x = 0; x < lv.w; x++) {
    lv.tiles[idx(lv, x, 0)] = T.PERM
    lv.tiles[idx(lv, x, lv.h - 1)] = T.PERM
  }
  for (let y = 0; y < lv.h; y++) {
    lv.tiles[idx(lv, 0, y)] = T.PERM
    lv.tiles[idx(lv, lv.w - 1, y)] = T.PERM
  }
}

/** A building to place in town: its door number and the sign over it. */
export interface TownBuilding {
  n: number
  sign: string
}

/**
 * Eridu, laid out to be used: a plaza across the middle with the way down at its heart, and the
 * buildings in two rows facing it, in pairs that belong together: the General Store beside the
 * Temple (food, light and healing), Home beside the Bank, the Armory beside the Weaponsmith, and
 * Alchemy beside Magic. A special building (the Black Market, the Enchanters' Guild or the Sage)
 * takes a lot at one end of the plaza. Each run lays it out afresh from its seed: which row and
 * end each pair takes, the order within a pair, the buildings' sizes and spacing, which end the
 * lot is at, and where the stairs stand. The lot is measured out even when it stands empty, so a
 * trader moving in or out never moves anything else.
 */
export const TOWN_PAIRS = [[1, 4], [7, 8], [2, 3], [5, 6]]
const SPECIAL_LOT = 9

export function generateTown(rng: Rng, buildings: TownBuilding[]): Level {
  for (let attempt = 0; attempt < 40; attempt++) {
    const lv = tryTown(rng, buildings)
    if (lv) return lv
  }
  throw new Error('could not lay out the town')
}

function tryTown(rng: Rng, buildings: TownBuilding[]): Level | null {
  const lv = emptyLevel(0)
  lv.tiles.fill(T.FLOOR)
  lv.lit.fill(1)
  borderPerm(lv)
  const byN = new Map(buildings.map(b => [b.n, b]))
  const paired = new Set(TOWN_PAIRS.flat())
  const groups = [
    ...TOWN_PAIRS.map(pair => pair.map(n => byN.get(n)).filter((b): b is TownBuilding => !!b)),
    ...buildings.filter(b => !paired.has(b.n) && b.n !== SPECIAL_LOT).map(b => [b]),
  ].filter(g => g.length)
  const order = rng.shuffle(groups.map(g => (rng.chance(0.5) ? [...g].reverse() : g)))
  const half = Math.ceil(order.length / 2)
  const rows = [order.slice(0, half), order.slice(half)]
  // The top row hangs from near the north wall; the bottom row stands on the south one.
  const topY = rng.int(2, 3)
  const bottomY = MAP_H - 3 - rng.int(0, 1)
  let plazaTop = 1
  let plazaBottom = MAP_H - 2
  for (const [r, row] of rows.entries()) {
    if (!row.length) continue
    const flat = row.flat()
    const least = flat.map(b => Math.max(9, b.sign.length + 2))
    const widths = flat.map((_, i) => rng.int(least[i], 12))
    const heights = flat.map(() => rng.int(4, 5))
    // A step between the two of a pair, an alley between pairs.
    const gaps: number[] = []
    row.forEach((g, gi) => {
      for (let i = 1; i < g.length; i++) gaps.push(rng.int(1, 2))
      if (gi < row.length - 1) gaps.push(rng.int(3, 5))
    })
    const span = MAP_W - 4
    const total = () => widths.reduce((a, w) => a + w, 0) + gaps.reduce((a, g) => a + g, 0)
    while (total() > span) {
      const i = widths.findIndex((w, k) => w > least[k])
      if (i < 0) return null
      widths[i]--
    }
    let x = Math.max(2, Math.min(MAP_W - 2 - total(), 2 + Math.floor((span - total()) / 2) + rng.int(-2, 2)))
    flat.forEach((b, i) => {
      const [w, h] = [widths[i], heights[i]]
      const y1 = r === 0 ? topY : bottomY - h + 1
      // Every door faces the plaza; the sign is on the row away from it.
      const doorX = x + Math.max(1, Math.min(w - 2, Math.floor(w / 2) + rng.int(-1, 1)))
      build(lv, b, x, y1, w, h, doorX, r === 0 ? y1 + h - 1 : y1, r === 0 ? y1 + 1 : y1 + h - 2)
      if (r === 0) plazaTop = Math.max(plazaTop, y1 + h - 1)
      else plazaBottom = Math.min(plazaBottom, y1)
      x += w + (gaps[i] ?? 0)
    })
  }
  const mid = Math.floor((plazaTop + plazaBottom) / 2)
  // The special lot, at one end of the plaza with its door facing in.
  const left = rng.chance(0.5)
  const [lw, lh] = [11, 5]
  const ly = mid - 2 + rng.int(-1, 1)
  const lx = left ? 2 + rng.int(0, 2) : MAP_W - 2 - lw - rng.int(0, 2)
  const special = byN.get(SPECIAL_LOT)
  if (special) {
    if (ly <= plazaTop + 1 || ly + lh >= plazaBottom) return null
    build(lv, special, lx, ly, lw, lh, left ? lx + lw - 1 : lx, ly + 2, ly + 1)
  }
  // The way down, at the heart of the plaza.
  const sx = Math.floor(MAP_W / 2) + rng.int(-4, 4)
  const sy = mid + rng.int(-1, 1)
  if (lv.tiles[idx(lv, sx, sy)] !== T.FLOOR) return null
  lv.tiles[idx(lv, sx, sy)] = T.DOWN
  lv.down.push([sx, sy])
  lv.rooms.push({ x1: 1, y1: 1, x2: MAP_W - 2, y2: MAP_H - 2, lit: true })
  // Every door is reachable from the stairs.
  const dist = distanceMap(lv, sx, sy)
  for (let i = 0; i < lv.tiles.length; i++) if (lv.tiles[i] > T.SHOP && dist[i] < 0) return null
  return lv
}

/** One building: stone walls, its door, and its sign. */
function build(lv: Level, b: TownBuilding, x1: number, y1: number, w: number, h: number, doorX: number, doorY: number, signY: number): void {
  for (let y = y1; y < y1 + h; y++) for (let x = x1; x < x1 + w; x++) lv.tiles[idx(lv, x, y)] = T.PERM
  lv.tiles[idx(lv, doorX, doorY)] = T.SHOP + b.n
  const text = b.sign.slice(0, w - 2)
  ;(lv.labels ??= []).push({ x: x1 + Math.floor((w - text.length) / 2), y: signY, text })
}

function overlaps(a: Room, rooms: Room[]): boolean {
  return rooms.some(b => a.x1 - 2 <= b.x2 && a.x2 + 2 >= b.x1 && a.y1 - 2 <= b.y2 && a.y2 + 2 >= b.y1)
}

function carve(lv: Level, x: number, y: number): void {
  if (!inBounds(lv, x, y)) return
  const i = idx(lv, x, y)
  if (lv.tiles[i] === T.WALL) lv.tiles[i] = T.FLOOR
}

function corridor(lv: Level, rng: Rng, ax: number, ay: number, bx: number, by: number): void {
  const horizontalFirst = rng.chance(0.5)
  let x = ax
  let y = ay
  const stepX = () => {
    while (x !== bx) {
      x += Math.sign(bx - x)
      carve(lv, x, y)
    }
  }
  const stepY = () => {
    while (y !== by) {
      y += Math.sign(by - y)
      carve(lv, x, y)
    }
  }
  if (horizontalFirst) {
    stepX()
    stepY()
  } else {
    stepY()
    stepX()
  }
}

const center = (r: Room): [number, number] => [Math.floor((r.x1 + r.x2) / 2), Math.floor((r.y1 + r.y2) / 2)]

export function randomFloorInRoom(lv: Level, rng: Rng, r: Room): [number, number] {
  for (let tries = 0; tries < 100; tries++) {
    const x = rng.int(r.x1, r.x2)
    const y = rng.int(r.y1, r.y2)
    if (lv.tiles[idx(lv, x, y)] === T.FLOOR) return [x, y]
  }
  return center(r)
}

/** Rooms-and-corridors dungeon in the classic roguelike style. */
export function generateDungeon(rng: Rng, depth: number, lastLevel: boolean): Level {
  const lv = emptyLevel(depth, DUNGEON_W, DUNGEON_H)
  borderPerm(lv)
  const target = rng.int(11, 15)
  for (let tries = 0; tries < 900 && lv.rooms.length < target; tries++) {
    const w = rng.int(4, 14)
    const h = rng.int(3, 7)
    const x1 = rng.int(2, lv.w - w - 3)
    const y1 = rng.int(2, lv.h - h - 3)
    const room: Room = { x1, y1, x2: x1 + w - 1, y2: y1 + h - 1, lit: rng.chance(Math.max(0.2, 0.9 - depth * 0.07)) }
    if (overlaps(room, lv.rooms)) continue
    lv.rooms.push(room)
  }
  lv.rooms.sort((a, b) => a.x1 - b.x1)
  lv.rooms.forEach((r, ri) => {
    for (let y = r.y1; y <= r.y2; y++) {
      for (let x = r.x1; x <= r.x2; x++) {
        const i = idx(lv, x, y)
        lv.tiles[i] = T.FLOOR
        lv.room[i] = ri
        if (r.lit) lv.lit[i] = 1
      }
    }
    // Lit rooms also light their walls so the whole room is revealed on entry.
    if (r.lit) {
      for (let y = r.y1 - 1; y <= r.y2 + 1; y++) for (let x = r.x1 - 1; x <= r.x2 + 1; x++) lv.lit[idx(lv, x, y)] = 1
    }
  })
  for (let i = 0; i < lv.rooms.length - 1; i++) {
    const [ax, ay] = center(lv.rooms[i])
    const [bx, by] = center(lv.rooms[i + 1])
    corridor(lv, rng, ax, ay, bx, by)
  }
  for (let k = 0; k < 4; k++) {
    const a = rng.pick(lv.rooms)
    const b = rng.pick(lv.rooms)
    if (a !== b) corridor(lv, rng, ...center(a), ...center(b))
  }
  placeDoors(lv, rng)
  if (depth >= 8) placeLava(lv, rng)
  const upRoom = rng.pick(lv.rooms)
  lv.up = randomFloorInRoom(lv, rng, upRoom)
  lv.tiles[idx(lv, ...lv.up)] = T.UP
  if (!lastLevel) {
    const n = rng.int(1, 2)
    for (let k = 0; k < n; k++) {
      const candidates = lv.rooms.filter(r => r !== upRoom)
      const r = rng.pick(candidates.length ? candidates : lv.rooms)
      const p = randomFloorInRoom(lv, rng, r)
      if (lv.tiles[idx(lv, ...p)] !== T.FLOOR) continue
      lv.tiles[idx(lv, ...p)] = T.DOWN
      lv.down.push(p)
    }
    if (!lv.down.length) {
      const p = randomFloorInRoom(lv, rng, lv.rooms[lv.rooms.length - 1])
      lv.tiles[idx(lv, ...p)] = T.DOWN
      lv.down.push(p)
    }
  }
  const hidden = rng.int(1, 2)
  for (let k = 0; k < hidden; k++) addSecretRoom(lv, rng)
  return lv
}

/**
 * Carves a small room into solid rock and joins it to the nearest room by a corridor whose
 * entrance is a secret door. It is an appendage, so the rest of the level stays connected
 * whether or not the player ever finds it.
 */
function addSecretRoom(lv: Level, rng: Rng): void {
  for (let tries = 0; tries < 300; tries++) {
    const w = rng.int(3, 6)
    const h = rng.int(3, 4)
    const x1 = rng.int(3, lv.w - w - 4)
    const y1 = rng.int(3, lv.h - h - 4)
    const room: Room = { x1, y1, x2: x1 + w - 1, y2: y1 + h - 1, lit: false, secret: true }
    if (overlaps(room, lv.rooms)) continue
    // Only into untouched rock, so the new corridor cannot cut through anything.
    let solid = true
    for (let y = y1 - 2; y <= room.y2 + 2 && solid; y++) for (let x = x1 - 2; x <= room.x2 + 2 && solid; x++) if (tileAt(lv, x, y) !== T.WALL) solid = false
    if (!solid) continue
    const [cx, cy] = center(room)
    // Always join an ordinary room: joining another hidden room would strand this corridor.
    const near = lv.rooms.filter(r => !r.secret).reduce((best, r) => {
      const [rx, ry] = center(r)
      const d = Math.abs(rx - cx) + Math.abs(ry - cy)
      return d < best.d ? { r, d } : best
    }, { r: lv.rooms[0], d: Infinity }).r
    const ri = lv.rooms.length
    lv.rooms.push(room)
    for (let y = y1; y <= room.y2; y++) {
      for (let x = x1; x <= room.x2; x++) {
        lv.tiles[idx(lv, x, y)] = T.FLOOR
        lv.room[idx(lv, x, y)] = ri
      }
    }
    corridor(lv, rng, cx, cy, ...center(near))
    // Every opening in the room's wall ring becomes a secret door.
    for (let y = y1 - 1; y <= room.y2 + 1; y++) {
      for (let x = x1 - 1; x <= room.x2 + 1; x++) {
        const ring = x === x1 - 1 || x === room.x2 + 1 || y === y1 - 1 || y === room.y2 + 1
        if (ring && isPassable(tileAt(lv, x, y))) lv.tiles[idx(lv, x, y)] = T.SECRET
      }
    }
    return
  }
}

function placeDoors(lv: Level, rng: Rng): void {
  for (const r of lv.rooms) {
    for (let y = r.y1 - 1; y <= r.y2 + 1; y++) {
      for (let x = r.x1 - 1; x <= r.x2 + 1; x++) {
        const onRing = x === r.x1 - 1 || x === r.x2 + 1 || y === r.y1 - 1 || y === r.y2 + 1
        if (!onRing || tileAt(lv, x, y) !== T.FLOOR) continue
        const w = (dx: number, dy: number) => {
          const t = tileAt(lv, x + dx, y + dy)
          return t === T.WALL || t === T.PERM
        }
        const p = (dx: number, dy: number) => isPassable(tileAt(lv, x + dx, y + dy))
        const doorway = (w(-1, 0) && w(1, 0) && p(0, -1) && p(0, 1)) || (w(0, -1) && w(0, 1) && p(-1, 0) && p(1, 0))
        if (!doorway) continue
        const roll = rng.next()
        if (roll < 0.35) lv.tiles[idx(lv, x, y)] = T.DOOR
        else if (roll < 0.55) lv.tiles[idx(lv, x, y)] = T.OPEN
      }
    }
  }
}

/** Isolated lava pockets inside large rooms: decoration that can never disconnect a room. */
function placeLava(lv: Level, rng: Rng): void {
  for (const r of lv.rooms) {
    if (r.x2 - r.x1 < 6 || r.y2 - r.y1 < 4) continue
    const n = rng.int(1, 4)
    for (let k = 0; k < n; k++) {
      const x = rng.int(r.x1 + 1, r.x2 - 1)
      const y = rng.int(r.y1 + 1, r.y2 - 1)
      let clear = true
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (tileAt(lv, x + dx, y + dy) !== T.FLOOR) clear = false
      if (clear) lv.tiles[idx(lv, x, y)] = T.LAVA
    }
  }
}

/** Breadth-first distances over passable tiles (closed doors count as passable). */
export function distanceMap(lv: Level, sx: number, sy: number, allowed?: (x: number, y: number) => boolean): Int16Array {
  const dist = new Int16Array(lv.w * lv.h).fill(-1)
  if (!inBounds(lv, sx, sy) || (allowed && !allowed(sx, sy))) return dist
  const q = new Int32Array(lv.w * lv.h)
  let head = 0
  let tail = 0
  dist[idx(lv, sx, sy)] = 0
  q[tail++] = idx(lv, sx, sy)
  while (head < tail) {
    const i = q[head++]
    const x = i % lv.w
    const y = (i / lv.w) | 0
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue
        const nx = x + dx
        const ny = y + dy
        if (!inBounds(lv, nx, ny)) continue
        const ni = idx(lv, nx, ny)
        const t = lv.tiles[ni] as T
        if (dist[ni] !== -1 || !(isPassable(t) || t === T.DOOR) || (allowed && !allowed(nx, ny))) continue
        dist[ni] = dist[i] + 1
        q[tail++] = ni
      }
    }
  }
  return dist
}
