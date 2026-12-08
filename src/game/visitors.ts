/**
 * Visitors (Naqbu): now and then someone has come down from Eridu and set up in a room of the
 * dungeon. Each is a stationary, friendly figure; walking into one opens its trade as a building
 * screen (`store` mode with the visitor's number), so menus, transitions, the phone sheet and
 * Back work as they do in town.
 *
 * - Tappūtī the Perfumer (alchemist): distils three lesser healing potions into one greater, for
 *   nothing; and up to three services: rework a dud potion, name one by its smell, fuse two wands.
 * - Ili-iddinam the smith: one forging. What you wield or wear takes the better bonuses of itself
 *   and a piece from your pack; one time in eight the metal cracks and the pack piece is lost.
 * - Puzur-Aššur the tamkāru (caravan): buys and sells at caravan prices. A Merchant's Letter
 *   calls him to wherever you read it.
 *
 * Their state lives on the figure (`Monster.served`) and in `town.stock[13]` (the caravan's
 * goods), so a save keeps it. Selfawarewolf has no visitors.
 */
import { ITEMS, ITEM_BY_ID, type UseEffect } from './data/items'
import { MONSTER_BY_ID, type VisitorKind } from './data/monsters'
import { C, type Game } from './game'
import { MAX_DEPTH } from './data/levels'
import { WOLF } from './pack'
import type { Building, Menu, MenuLine } from './town'
import type { Item, Monster } from './types'

export const VISITORS: Record<VisitorKind, Building> = {
  alchemist: { n: 11, kind: 'alchemist', name: "Tappūtī's still", sign: '', owner: 'Tappūtī the Perfumer, down from the Alchemy Shop' },
  smith: { n: 12, kind: 'smith', name: 'A travelling forge', sign: '', owner: 'Ili-iddinam the smith' },
  caravan: { n: 13, kind: 'caravan', name: 'A caravan from Assur', sign: '', owner: 'Puzur-Aššur the tamkāru' },
}
export const VISITOR_MONSTER: Record<VisitorKind, string> = { alchemist: 'tapputi', smith: 'smith', caravan: 'tamkaru' }

/** The visitor building for a store number, if it is one. */
export const visitorBuilding = (n: number): Building | undefined => Object.values(VISITORS).find(b => b.n === n)

/** A level from 100 ft to 450 ft has a visitor this often; which one, by these weights. */
export const VISITOR_CHANCE = 0.16
export const VISITOR_WEIGHTS: [VisitorKind, number][] = [['alchemist', 4], ['smith', 3], ['caravan', 3]]
/** Tappūtī's paid services before she packs up (distilling is free and unlimited). */
export const ALCHEMIST_SERVICES = 3
/** Three of the first make one of the second. */
export const DISTIL: [string, string][] = [['clw', 'csw'], ['csw', 'ccw']]
/** Potions she can rework into something real. */
export const DUDS = ['psalt', 'ppoison']
export const reworkCost = (depth: number) => 20 + depth * 15
export const forgeCost = (depth: number) => 60 + depth * 30
/** The smith's metal cracks this often; a fused wand bucks back this often. */
export const CRACK = 1 / 8
export const BACKFIRE = 1 / 8
export const CARAVAN_MARKUP = 1.3
/** Nanni's tablet: the chance a dungeon level holds it, while the house has not handed it over. */
export const NANNI_CHANCE = 1 / 300
/** What the house saves at the Magic Shop once Ea-nasir has the tablet. */
export const NANNI_DISCOUNT = 0.1

const WAND_EFFECTS: UseEffect[] = ['missile', 'stink', 'lightning', 'frost']

/** The fused wand two wand effects make, if any. */
export function fusedDef(a: UseEffect, b: UseEffect): string | undefined {
  return ITEMS.find(d => d.fuse && ((d.fuse[0] === a && d.fuse[1] === b) || (d.fuse[0] === b && d.fuse[1] === a)))?.id
}

/** Wands that can go into a fusion: plain wands with charge, in the pack or ready to fire. */
function fusible(g: Game): Item[] {
  const all = [...(g.p.ranged ? [g.p.ranged] : []), ...g.p.inv]
  return all.filter(it => it.kind === 'wand' && it.charges > 0 && WAND_EFFECTS.includes(ITEM_BY_ID.get(it.id)!.effect!))
}

const potions = (g: Game, id: string) => g.p.inv.filter(it => it.id === id).reduce((n, it) => n + it.qty, 0)
const done = (m: Monster | null) => (m?.served ?? 0)
const gold = (n: number) => `${n}`.padStart(6)

/** Places a visitor in a room away from the stairs you came in by. Returns it, or null. */
export function placeVisitor(g: Game, kind: VisitorKind, near?: [number, number]): Monster | null {
  const def = MONSTER_BY_ID.get(VISITOR_MONSTER[kind])!
  const spot = near ? g.freeNear(near[0], near[1], 3) : g.visitorSpot()
  if (!spot) return null
  const m = g.spawn(def, spot[0], spot[1], true)
  if (kind === 'caravan') stockCaravan(g)
  return m
}

/** The caravan's goods: healing, food, ammunition for what you carry, and a few deeper pieces. */
export function stockCaravan(g: Game): void {
  const d = Math.max(1, g.depth)
  const stock: Item[] = [g.makeItem('clw', 4), g.makeItem('csw', 3)]
  if (d >= 5) stock.push(g.makeItem('ccw', 2))
  stock.push(g.makeItem('ration', 4), g.makeItem('phase', 2), g.makeItem('recall', 1))
  const launcher = [g.p.ranged, ...g.p.inv].find(it => it?.kind === 'launcher')
  const ammo = launcher && ITEMS.find(x => x.kind === 'ammo' && x.ammo === ITEM_BY_ID.get(launcher.id)!.ammo)
  if (ammo) stock.push(g.makeItem(ammo.id, 3))
  for (let k = 0, tries = 0; k < 3 && tries < 40; tries++) {
    const it = g.pickItem(Math.min(MAX_DEPTH, d + 1))
    if (['weapon', 'armor', 'launcher'].includes(it.kind)) {
      stock.push(it)
      k++
    }
  }
  g.town.stock[VISITORS.caravan.n] = stock
}

/** Walking into a visitor: its trade opens. */
export function openVisitor(g: Game, m: Monster): boolean {
  const kind = m.def.visitor!
  g.visitor = m
  g.visitorPick = null
  g.storeN = VISITORS[kind].n
  g.storeSell = false
  g.auto = null
  g.mode = 'store'
  return false
}

/** Closing a visitor's screen: one who has given all they will packs up and goes. */
export function closeVisitor(g: Game): void {
  const m = g.visitor
  g.visitor = null
  g.visitorPick = null
  if (!m) return
  const spent = (m.def.visitor === 'alchemist' && done(m) >= ALCHEMIST_SERVICES) || (m.def.visitor === 'smith' && done(m) >= 1)
  if (!spent) return
  const at = g.lv.monsters.indexOf(m)
  if (at >= 0) g.lv.monsters.splice(at, 1)
  g.say(m.def.death[0], C.dim)
}

// ── Screens ──────────────────────────────────────────────────────────────────────────

export function visitorMenu(g: Game, b: Building): Menu {
  return b.kind === 'alchemist' ? alchemistMenu(g, b) : smithMenu(g, b)
}

function alchemistMenu(g: Game, b: Building): Menu {
  const m = g.visitor
  const left = ALCHEMIST_SERVICES - done(m)
  const lines: MenuLine[] = []
  if (g.visitorPick === 'fuse' || (g.visitorPick && typeof g.visitorPick === 'object')) {
    const first = typeof g.visitorPick === 'object' ? g.visitorPick : null
    lines.push({ text: first ? `Bound to ${g.itemName(first)}. Choose the second.` : 'Choose two wands to bind into one.', color: C.dim }, { text: '' })
    for (const it of fusible(g)) {
      const key = it === g.p.ranged ? '0' : g.invLetter(it)
      lines.push({ text: `${key}) ${g.itemName(it)}${it === g.p.ranged ? ' (ready)' : ''}`.slice(0, 42), key, color: it === first ? C.gold : C.text, note: it === first ? 'chosen' : undefined })
    }
    return { title: b.name, sub: b.owner, lines, hint: 'letter chooses · ESC back' }
  }
  DISTIL.forEach(([from, to], i) => {
    const have = potions(g, from)
    const name = (id: string) => ITEM_BY_ID.get(id)!.name.replace(/ Wounds$/, '')
    lines.push({ text: `${i + 1}) Distil 3 ${name(from)} → 1 ${name(to)}`, key: String(i + 1), color: have >= 3 ? C.text : C.dim, note: `have ${have}` })
  })
  lines.push({ text: '' }, { text: left > 0 ? `Her services today: ${left} left.` : 'She is corking her flasks; she will go when you do.', color: C.dim })
  const cost = reworkCost(g.depth)
  const dud = g.p.inv.find(it => DUDS.includes(it.id))
  lines.push(dud
    ? { text: `3) Rework ${g.itemName({ ...dud, qty: 1 })}`.slice(0, 42), key: '3', color: left > 0 && g.p.gold >= cost ? C.text : C.dim, right: gold(cost), rightColor: C.gold }
    : { text: '3) Rework a dud potion (you carry none)', color: C.dim })
  const unknown = g.p.inv.find(it => it.kind === 'potion' && !g.known.has(it.id))
  lines.push(unknown
    ? { text: `4) Smell ${g.itemName({ ...unknown, qty: 1 })}`.slice(0, 42), key: '4', color: left > 0 ? C.text : C.dim, right: '  free' }
    : { text: '4) Smell an unknown potion (you know all yours)', color: C.dim })
  const wands = fusible(g)
  const pairs = wands.some(a => wands.some(w => w !== a && ITEM_BY_ID.get(w.id)!.effect !== ITEM_BY_ID.get(a.id)!.effect))
  lines.push({ text: `5) Bind two different wands into one`, key: pairs ? '5' : undefined, color: left > 0 && pairs ? C.text : C.dim, note: pairs ? undefined : 'need two kinds' })
  return { title: b.name, sub: b.owner, lines, hint: 'number chooses · ESC leave' }
}

function smithMenu(g: Game, b: Building): Menu {
  const m = g.visitor
  const cost = forgeCost(g.depth)
  const lines: MenuLine[] = []
  if (g.visitorPick === 'weapon' || g.visitorPick === 'armor') {
    const slot = g.visitorPick
    const worn = slot === 'weapon' ? g.p.weapon : g.p.armor
    lines.push({ text: `Into ${worn ? g.itemName(worn) : 'nothing'}, from your pack:`.slice(0, 52), color: C.dim }, { text: '' })
    for (const it of g.p.inv.filter(x => x.kind === slot)) {
      lines.push({ text: `${g.invLetter(it)}) ${g.itemName(it)}`.slice(0, 42), key: g.invLetter(it), color: g.p.gold >= cost ? C.text : C.dim, right: gold(cost), rightColor: C.gold })
    }
    return { title: b.name, sub: b.owner, lines, hint: 'letter chooses · ESC back' }
  }
  lines.push(
    { text: 'What you wield or wear keeps its form and takes', color: C.dim },
    { text: 'the better bonuses of itself and a pack piece.', color: C.dim },
    { text: 'One forging. One time in eight the metal cracks.', color: C.dim },
    { text: '' },
  )
  const used = done(m) >= 1
  for (const [key, slot, label] of [['1', 'weapon', 'weapon'], ['2', 'armor', 'armor']] as const) {
    const worn = slot === 'weapon' ? g.p.weapon : g.p.armor
    const spare = g.p.inv.some(x => x.kind === slot)
    const ok = !used && !!worn && spare
    lines.push({ text: `${key}) Reforge ${worn ? g.itemName(worn) : `your ${label}`}`.slice(0, 42), key: ok ? key : undefined, color: ok ? C.text : C.dim, right: gold(cost), rightColor: C.gold, note: !worn ? `no ${label}` : !spare ? 'none spare' : undefined })
  }
  if (used) lines.push({ text: '' }, { text: 'He is banking his fire.', color: C.dim })
  return { title: b.name, sub: b.owner, lines, hint: 'number chooses · ESC leave' }
}

// ── Keys ────────────────────────────────────────────────────────────────────────────

/** A key on a visitor's screen. Returns true when it handled the key (Escape included). */
export function visitorKey(g: Game, b: Building, k: string): boolean {
  if (k === 'Escape' || k === 'Enter') {
    if (g.visitorPick) {
      g.visitorPick = null
      return true
    }
    closeVisitor(g)
    g.mode = 'play'
    return true
  }
  if (b.kind === 'alchemist') alchemistKey(g, k)
  else if (b.kind === 'smith') smithKey(g, k)
  return true
}

function alchemistKey(g: Game, k: string): void {
  const m = g.visitor
  const p = g.p
  const pick = g.visitorPick
  if (pick === 'fuse' || (pick && typeof pick === 'object')) {
    const it = k === '0' && p.ranged?.kind === 'wand' ? p.ranged : g.invAt(k)
    if (!it || !fusible(g).includes(it)) return
    if (pick === 'fuse') {
      g.visitorPick = it
      return
    }
    if (it === pick) return
    const a = ITEM_BY_ID.get(pick.id)!.effect!
    const bEff = ITEM_BY_ID.get(it.id)!.effect!
    const id = a === bEff ? undefined : fusedDef(a, bEff)
    if (!id) return g.say('"Two of a kind only make one of a kind," says Tappūtī.', C.dim)
    const charges = Math.max(2, Math.floor((pick.charges + it.charges) / 3))
    const wasReady = p.ranged === pick || p.ranged === it
    for (const w of [pick, it]) {
      if (p.ranged === w) p.ranged = null
      else p.inv.splice(p.inv.indexOf(w), 1)
    }
    const fused: Item = { ...g.makeItem(id), charges }
    if (wasReady) p.ranged = fused
    else g.addToInv(fused)
    g.known.add(id)
    if (m) m.served = done(m) + 1
    g.visitorPick = null
    g.sound('magic')
    g.styled(`Tappūtī binds them with cord and pitch: ${g.itemName(fused)}.`, C.good, 'Glint')
    return
  }
  if (k === '1' || k === '2') {
    const [from, to] = DISTIL[Number(k) - 1]
    if (potions(g, from) < 3) return g.say(`Tappūtī needs three ${g.itemName(g.makeItem(from, 3), true)} for that.`, C.dim)
    for (let n = 0; n < 3; n++) g.removeOne(p.inv.find(it => it.id === from)!)
    const out = g.makeItem(to, 1)
    g.known.add(from)
    g.known.add(to)
    if (!g.addToInv(out)) {
      out.x = p.x
      out.y = p.y
      g.lv.items.push(out)
    }
    g.sound('magic')
    return g.say(`The still drips for a long while. ${g.itemName(out, true)}.`, C.good)
  }
  if (!m) return
  if (done(m) >= ALCHEMIST_SERVICES && ['3', '4', '5'].includes(k)) return g.say('"Another day," says Tappūtī, corking her flasks.', C.dim)
  if (k === '3') {
    const dud = p.inv.find(it => DUDS.includes(it.id))
    if (!dud) return
    const cost = reworkCost(g.depth)
    if (p.gold < cost) return g.say(`Tappūtī asks ${cost} gold for the work.`, C.dim)
    p.gold -= cost
    g.known.add(dud.id)
    g.removeOne(dud)
    const pool = ['clw', 'clw', 'csw', 'heroism', 'csw', 'speed', 'ccw', 'enlight'].filter(id => ITEM_BY_ID.get(id)!.depth <= Math.max(2, g.depth) + 1)
    const out = g.makeItem(g.rng.pick(pool), 1)
    g.known.add(out.id)
    if (!g.addToInv(out)) {
      out.x = p.x
      out.y = p.y
      g.lv.items.push(out)
    }
    m.served = done(m) + 1
    g.sound('magic')
    return g.say(`She adds ash and honey and something she will not name. It is ${g.itemName(out, true)} now.`, C.good)
  }
  if (k === '4') {
    const it = p.inv.find(x => x.kind === 'potion' && !g.known.has(x.id))
    if (!it) return
    g.known.add(it.id)
    m.served = done(m) + 1
    return g.say(`Tappūtī sniffs the flask once. "${g.itemName({ ...it, qty: 1 }, true)}."`, C.good)
  }
  if (k === '5') {
    const wands = fusible(g)
    if (wands.length < 2) return
    g.visitorPick = 'fuse'
  }
}

function smithKey(g: Game, k: string): void {
  const m = g.visitor
  const p = g.p
  const pick = g.visitorPick
  if (pick === 'weapon' || pick === 'armor') {
    const it = g.invAt(k)
    const worn = pick === 'weapon' ? p.weapon : p.armor
    if (!it || it.kind !== pick || !worn || !m) return
    const cost = forgeCost(g.depth)
    if (p.gold < cost) return g.say(`"${cost} gold, and the coal is extra," says the smith.`, C.dim)
    p.gold -= cost
    g.removeOne(it)
    m.served = done(m) + 1
    g.visitorPick = null
    g.sound('magic')
    if (g.rng.chance(CRACK)) return g.styled(`The metal cracks in the quench. ${g.itemName(worn)} is as it was; the other piece is slag.`, C.warn, 'Cracking tablet')
    worn.hit = Math.max(worn.hit, it.hit)
    worn.dmg = Math.max(worn.dmg, it.dmg)
    worn.ac = Math.max(worn.ac, it.ac)
    return g.say(`Ili-iddinam hammers the two into one: ${g.itemName(worn)}.`, C.good)
  }
  if (done(m) >= 1) return
  if (k === '1' && p.weapon && p.inv.some(x => x.kind === 'weapon')) g.visitorPick = 'weapon'
  if (k === '2' && p.armor && p.inv.some(x => x.kind === 'armor')) g.visitorPick = 'armor'
}

// ── Nanni's tablet ──────────────────────────────────────────────────────────────────

/** Reading Nanni's tablet. It is not used up: it is not for you. */
export const NANNI_LINES = [
  'A clay tablet, addressed to Ea-nasir. It is from Nanni.',
  'Nanni writes that he was promised good copper ingots and was shown bad ones.',
  'His messenger was told to take them or leave.',
  'Nanni would like to know what Ea-nasir takes him for.',
  'It is not addressed to you. Ea-nasir keeps the Magic Shop in Eridu.',
]

export const visitorsOn = () => !WOLF
