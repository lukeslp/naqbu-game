import type { Game } from './game'
import { encounterDef } from './encounters'
import { WOLF } from './pack'
import { themeFor } from './data/levels'
import { SHRINE_GODS } from './data/gods'
import { MONSTER_BY_ID } from './data/monsters'
import { inBounds, idx } from './mapgen'
import { buildingAt, describeItem, GANZIR, OBELISK, STELE } from './town'
import { T, type Item, type Monster } from './types'

export interface SpotDescription { title: string; paragraphs: string[] }
export interface LookTarget { x: number; y: number }

const FEATURES = new Set<number>([T.DOOR, T.OPEN, T.DOWN, T.UP, T.SHRINE, T.LAVA])
const validSpot = (g: Game, x: number, y: number) => !!g.lv && Number.isInteger(x) && Number.isInteger(y) && inBounds(g.lv, x, y)

function terrain(g: Game, x: number, y: number, visible: boolean): SpotDescription {
  const tile = g.lv.tiles[idx(g.lv, x, y)]
  if (tile >= T.SHOP) {
    const n = tile - T.SHOP
    const building = buildingAt(g.town, n)
    return { title: building.name, paragraphs: n === OBELISK.n
      ? ['The family obelisk offers a way back down.']
      : n === GANZIR.n ? ['The gate of the Kigal. Walk into it to go down, below the Abzu.']
      : n === STELE.n ? ["The house's stele, cut with the names of its victors. Walk into it to read them."]
      : [`Door ${n}. Enter to visit ${building.name}.`] }
  }
  switch (tile) {
    // Neither a hidden door nor the kind of stone gives away a secret passage.
    case T.PERM: case T.WALL: case T.SECRET: return { title: 'Wall', paragraphs: [] }
    case T.DOOR: return { title: 'Closed door', paragraphs: ['Walk into the door to open it.'] }
    case T.OPEN: return { title: 'Open door', paragraphs: [] }
    case T.DOWN: if (WOLF) return { title: `Way to ${themeFor(g.depth + 1).title}`, paragraphs: ['Stand here and choose Onward.'] }; return { title: 'Stairs down', paragraphs: ['A way to the next floor below.'] }
    case T.UP: if (WOLF) return { title: `Way back to ${themeFor(g.depth - 1).title}`, paragraphs: ['Stand here and choose Back.'] }; return { title: 'Stairs up', paragraphs: ['A way toward the surface.'] }
    case T.LAVA: if (WOLF) return { title: 'Deep water', paragraphs: ['The water blocks the way.'] }; return { title: 'Lava', paragraphs: ['Lava blocks the way.'] }
    case T.SHRINE: {
      const shrine = visible ? g.lv.shrines?.find(s => s.x === x && s.y === y) : undefined
      const god = shrine && SHRINE_GODS.find(d => d.id === shrine.god)
      return { title: god ? `Shrine of ${god.name}` : 'Shrine', paragraphs: shrine
        ? [shrine.used ? 'This shrine has already granted its gift.' : 'Stand here to make an offering.'] : [] }
    }
    default: return { title: 'Floor', paragraphs: [] }
  }
}

function creature(g: Game, m: Monster, visible: boolean): SpotDescription {
  // Enki's images share his appearance; inspecting one must not identify the real god.
  const def = m.def.flags?.includes('illusion') ? MONSTER_BY_ID.get('enki') ?? m.def : m.def
  const friendly = def.flags?.includes('friendly')
  const tamed = g.isTameDog(m)
  const disposition = tamed ? 'Friendly. Follows you around town; walk into it to nudge it aside.' : g.isTownDog(m) ? 'A town dog. Walk into it to make a friend.' : friendly ? 'Friendly. Walk into them to talk.' : def.flags?.includes('town') ? 'A town inhabitant.' : 'Hostile.'
  const lore = tamed ? 'The dog wags its tail when it sees you.' : def.sight[0]
  return {
    title: g.monName(def, true),
    paragraphs: [disposition, ...(!visible ? ['Sensed beyond your light.'] : []), ...(lore ? [g.fmt(lore)] : [])],
  }
}

function itemDetails(g: Game, item: Item): string[] {
  if (item.kind === 'gold') return [WOLF ? 'Loose cash on the ground.' : 'Gold lying on the ground.']
  // Even a sale price can identify an unknown potion. Only its visible name is safe here.
  if ((item.kind === 'potion' || item.kind === 'scroll') && !g.known.has(item.id)) return [`You do not know what this ${item.kind} does yet.`]
  return describeItem(g, item)
}

/** Describe what the hero can see or remember, without advancing time or revealing unseen contents. */
export function describeSpot(g: Game, x: number, y: number): SpotDescription {
  if (!validSpot(g, x, y)) return { title: 'Beyond the map', paragraphs: ['There is no square here to inspect.'] }
  const visible = g.canSee(x, y)
  const seen = g.lv.seen[idx(g.lv, x, y)] === 1
  const monster = g.lv.monsters.find(m => m.hp > 0 && m.x === x && m.y === y && g.monsterVisible(m))
  if (monster) return creature(g, monster, visible)
  if (g.p.x === x && g.p.y === y) {
    const items = g.lv.items.filter(it => it.x === x && it.y === y)
    return { title: g.p.name, paragraphs: ['You are here.', ...items.map(it => `At your feet: ${g.itemName(it)}.`)] }
  }
  if (!seen) return { title: 'Unexplored', paragraphs: ['You have not seen this square.'] }
  const spot = g.encounterAt(x, y)
  const encounter = spot && encounterDef(spot.id)
  if (encounter) return { title: encounter.name, paragraphs: [visible ? g.fmt(encounter.scene) : 'You remember this spot.', 'Approach to talk or examine.'] }
  const ground = terrain(g, x, y, visible)
  if (!visible) return { title: ground.title, paragraphs: ['Remembered terrain. You cannot see what is here now.'] }
  // The last item is the one drawn on top when several things share a square.
  const items = g.lv.items.filter(it => it.x === x && it.y === y)
  const item = items[items.length - 1]
  if (item) return {
    title: g.itemName(item),
    paragraphs: [...itemDetails(g, item), ...items.slice(0, -1).map(it => `Also here: ${g.itemName(it)}.`)],
  }
  return ground
}

/** Useful visible squares, nearest first; sensing can include a monster beyond the visible map. */
export function lookTargets(g: Game): LookTarget[] {
  if (!g.lv || !g.p) return []
  const points = new Map<number, LookTarget>()
  const add = (x: number, y: number) => {
    if (validSpot(g, x, y) && (x !== g.p.x || y !== g.p.y)) points.set(idx(g.lv, x, y), { x, y })
  }
  for (const m of g.lv.monsters) if (m.hp > 0 && g.monsterVisible(m)) add(m.x, m.y)
  for (const s of g.lv.interactions ?? []) if (g.canSee(s.x, s.y) && encounterDef(s.id)) add(s.x, s.y)
  for (const it of g.lv.items) if (g.canSee(it.x, it.y) && g.lv.seen[idx(g.lv, it.x, it.y)]) add(it.x, it.y)
  for (let y = 0; y < g.lv.h; y++) for (let x = 0; x < g.lv.w; x++) {
    const tile = g.lv.tiles[idx(g.lv, x, y)]
    if (g.lv.seen[idx(g.lv, x, y)] && g.canSee(x, y) && (FEATURES.has(tile) || tile >= T.SHOP)) add(x, y)
  }
  const distance = (p: LookTarget) => Math.max(Math.abs(p.x - g.p.x), Math.abs(p.y - g.p.y))
  return [...points.values()].sort((a, b) => distance(a) - distance(b) || a.y - b.y || a.x - b.x)
}
