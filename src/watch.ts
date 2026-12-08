/**
 * Watch mode (?mode=ambient): the game plays itself, so the descent through the graphics eras can
 * run as an ambient screen. It speaks the site's ambient-host:v1 protocol (the same as Isometric
 * Moria): the host page can pause it, mute it, change its pace and set its seed, and it pauses
 * whenever the page is hidden. ?chrome=0 hides every control. With controls shown, any key or tap
 * hands the run to the player.
 *
 * The bot plays through the same calls a player uses (keys, travel, equip), never by editing
 * state, so what it shows is a real run.
 */
import { randomSeedLabel } from './core/rng'
import type { Game } from './game/game'
import { distanceMap, idx, isPassable, tileAt } from './game/mapgen'
import { T } from './game/types'

export const ALLOWED_PARENT_ORIGINS = new Set(['https://datapoems.io', 'https://dr.eamer.dev', 'https://ambient-time.com'])

export interface Launch {
  watch: boolean
  chrome: boolean
  /** An explicit ?seed=, if any. */
  seed: string | null
}

export function readLaunch(search: string): Launch {
  const params = new URLSearchParams(search)
  const watch = params.get('mode') === 'ambient'
  return { watch, chrome: !(watch && params.get('chrome') === '0'), seed: params.get('seed')?.trim() || null }
}

/** Ambient has one clock for decisions and walking. Missed frames never bank extra turns. */
export function createWatchClock(step: () => number, random: () => number = Math.random) {
  let nextAt: number | null = null
  return {
    reset() { nextAt = null },
    tick(now: number, active: boolean, density = 1): boolean {
      if (!active) {
        nextAt = null
        return false
      }
      if (nextAt === null) nextAt = now + 700 / density
      if (now < nextAt) return false
      // Decisions take roughly three times as long; walking stays readable between decisions.
      const wait = Math.max(180, step() / 0.3) * (0.8 + random() * 0.4)
      const pause = random() < 0.04 ? 350 + random() * 450 : 0
      nextAt = now + (wait + pause) / density
      return true
    },
  }
}

interface HostState {
  active: boolean
  reducedMotion: boolean
  muted: boolean
  density: number
  seed: string | null
}

/** Listens for the host page's ambient-host:v1 messages; reports the merged state on change. */
export function createHostBridge(onState: (s: HostState) => void, initial: Partial<HostState> = {}) {
  let requested = true
  let state: HostState = { active: true, reducedMotion: false, muted: true, density: 1, seed: null, ...initial }
  const emit = () => {
    state = { ...state, active: requested && !document.hidden }
    onState({ ...state })
  }
  window.addEventListener('message', event => {
    if (event.source !== window.parent || !ALLOWED_PARENT_ORIGINS.has(event.origin)) return
    const data = event.data
    if (!data || data.type !== 'ambient-host:v1') return
    if (typeof data.active === 'boolean') requested = data.active
    if (typeof data.reducedMotion === 'boolean') state.reducedMotion = data.reducedMotion
    if (typeof data.muted === 'boolean') state.muted = data.muted
    if (Number.isFinite(data.density)) state.density = Math.max(0.25, Math.min(2, data.density))
    if (typeof data.seed === 'string' && data.seed.trim()) state.seed = data.seed.trim()
    emit()
    ;(event.source as Window).postMessage({ type: 'ambient-ready:v1', capabilities: ['active', 'reducedMotion', 'muted', 'density', 'seed'] }, event.origin)
  })
  document.addEventListener('visibilitychange', emit)
  emit()
  return { get: () => ({ ...state }) }
}

const WATCH_NAMES = ['Gilgamesh', 'Enkidu', 'Shamhat', 'Ninsun', 'Lugalbanda', 'Enmerkar', 'Etana', 'Adapa', 'Inanna', 'Ninshubur']
const NEAR: [number, number][] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]

/**
 * One decision per call. Returns the delay before the next one in ms. The caller runs it on a
 * timer and stops it when the player takes over.
 */
export function createBot(game: Game, startRun: (seed: string) => void) {
  let idle = 0
  let lastTurns = -1
  let endedAt = 0

  // Townsfolk are harmless, and stationary things (a floating eye) are best left alone.
  const visibleFoes = () => game.depth === 0 ? [] : game.lv.monsters.filter(m => m.hp > 0 && game.monsterVisible(m) && !m.def.flags?.includes('stationary'))
  const cheb = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
  const travel = (x: number, y: number) => {
    game.auto = { kind: 'travel', dx: 0, dy: 0, tx: x, ty: y, steps: 0 }
  }
  const stepToward = (x: number, y: number) => {
    const p = game.p
    const dist = distanceMap(game.lv, x, y, (cx, cy) => !game.encounterAt(cx, cy))
    let best: [number, number] | null = null
    let bestD = dist[idx(game.lv, p.x, p.y)]
    for (const [dx, dy] of NEAR) {
      const nx = p.x + dx
      const ny = p.y + dy
      const d = dist[idx(game.lv, nx, ny)]
      const blocker = game.lv.monsters.find(m => m.hp > 0 && m.x === nx && m.y === ny)
      if ((d >= 0 && (bestD < 0 || d < bestD)) || (blocker && nx === x && ny === y)) {
        bestD = d
        best = [dx, dy]
      }
    }
    if (!best) return false
    game.act(() => game.move(best![0], best![1]))
    return true
  }
  /** The nearest seen, walkable cell that borders unexplored space. */
  const frontier = (): [number, number] | null => {
    const lv = game.lv
    const dist = distanceMap(lv, game.p.x, game.p.y, (x, y) => !game.encounterAt(x, y))
    let best: [number, number] | null = null
    let bestD = Infinity
    for (let y = 1; y < lv.h - 1; y++) {
      for (let x = 1; x < lv.w - 1; x++) {
        const i = idx(lv, x, y)
        const d = dist[i]
        if (d <= 0 || d >= bestD || !lv.seen[i] || !isPassable(tileAt(lv, x, y))) continue
        if (NEAR.some(([dx, dy]) => !lv.seen[idx(lv, x + dx, y + dy)])) {
          best = [x, y]
          bestD = d
        }
      }
    }
    return best
  }

  const act = (): number => {
    const mode = game.mode
    if (mode === 'dead' || mode === 'won') {
      if (!endedAt) endedAt = performance.now()
      if (performance.now() - endedAt > 7000) {
        endedAt = 0
        startRun(randomSeedLabel())
      }
      return 500
    }
    if (mode === 'title' || mode === 'name') {
      startRun(randomSeedLabel())
      return 600
    }
    // Stairs ask: go down, never back up.
    if (mode === 'stairs') {
      game.key(game.stairsDir === 'down' ? 'Enter' : 'Escape')
      return 600
    }
    if (mode !== 'play') {
      game.key('Escape')
      return 200
    }
    if (game.auto) return 120
    const p = game.p
    const lv = game.lv
    if (p.turns === lastTurns) idle++
    else idle = 0
    lastTurns = p.turns
    // Equip anything better than what is worn.
    const upgrade = p.inv.find(it => game.isUpgrade(it) && it.kind !== 'wand')
    if (upgrade) {
      game.act(() => game.equip(upgrade))
      return 400
    }
    const foes = visibleFoes()
    // Drink a known healing potion when badly hurt.
    if (p.hp < p.mhp * 0.35) {
      const heal = p.inv.find(it => it.kind === 'potion' && ['ccw', 'csw', 'clw'].includes(it.id) && game.known.has(it.id))
      if (heal) {
        game.act(() => game.useItem(heal))
        return 350
      }
    }
    // Fight what is near.
    const target = foes.sort((a, b) => cheb(a, p) - cheb(b, p))[0]
    if (target && cheb(target, p) <= 7) {
      if (cheb(target, p) <= 1) game.act(() => game.move(Math.sign(target.x - p.x), Math.sign(target.y - p.y)))
      else if (!stepToward(target.x, target.y)) game.act(() => true)
      return 260
    }
    // Rest when hurt and nothing is in view.
    if (p.hp < p.mhp * 0.6 && !foes.length) {
      game.key('R')
      return 300
    }
    // Pick up what is underfoot, then go for visible loot.
    if (lv.items.some(i => i.x === p.x && i.y === p.y && i.kind !== 'gold')) {
      game.act(() => game.pickup())
      return 260
    }
    const loot = lv.items.filter(i => game.visible[idx(lv, i.x, i.y)] && !(i.x === p.x && i.y === p.y)).sort((a, b) => cheb(a, p) - cheb(b, p))[0]
    if (loot && idle < 6) {
      travel(loot.x, loot.y)
      return 200
    }
    // In town, or when the level is explored (or we are stuck), take the stairs down.
    const edge = lv.depth === 0 ? null : frontier()
    if (edge && idle < 12) {
      travel(edge[0], edge[1])
      return 200
    }
    if (tileAt(lv, p.x, p.y) === T.DOWN) {
      game.key('>')
      return 900
    }
    const down = lv.down.find(([x, y]) => lv.seen[idx(lv, x, y)])
    if (down) {
      travel(down[0], down[1])
      return 200
    }
    // Nothing known: wander.
    const [dx, dy] = NEAR[Math.floor(Math.random() * NEAR.length)]
    game.act(() => game.move(dx, dy))
    return 250
  }

  // Ambient watches each resting turn too; the player's own Rest still advances in batches.
  const step = () => {
    if (!game.auto) return act()
    game.autoStep(1)
    return 35
  }
  return { act, step, name: () => WATCH_NAMES[Math.floor(Math.random() * WATCH_NAMES.length)] }
}
