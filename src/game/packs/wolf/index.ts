/**
 * Lays Selfawarewolf over the engine's data, in place, by id: the places, the people, the things,
 * the shops, the classes and their words, the flavors of unknown pills and notes, the banner and each
 * place's look. Numbers and mechanics stay as they are. Run once, before anything reads the data
 * (src/game/packs/apply.ts, first in the page's imports). Adds one person: her, at the bottom.
 */
import { MONSTERS, MONSTER_BY_ID, type MonsterDef } from '../../data/monsters'
import { COLORS, ITEMS, MYTHIC_BY_ITEM, MYTHIC_NAMES, STORES, SYLLABLES } from '../../data/items'
import { THEMES } from '../../data/levels'
import { CLASSES, SPELLS } from '../../data/classes'
import { BANK, HOME, SHOP_SIGNS, SPECIALS } from '../../town'
import { DEPTH_STYLES, TOWN_STYLES } from '../../style'
import { BANNER, BANNER_FROM } from '../../banner'
import { SEEN_NAME } from '../../view'
import type { StoreOverlay } from '../types'
import { WOLF_CLASSES, WOLF_SPECIALS, WOLF_SPELLS, WOLF_STORES, WOLF_THEMES } from './world'
import { WOLF_HER, WOLF_ITEMS, WOLF_LEGENDS, WOLF_MONSTERS, WOLF_NOTE_WORDS, WOLF_POTION_LOOKS } from './beings'
import { WOLF_BANNER, WOLF_BANNER_FROM, WOLF_PLACES } from './style'

let applied = false

const replaceAll = <T>(list: T[], next: readonly T[]) => list.splice(0, list.length, ...next)

export function applyWolf(): void {
  if (applied) return
  applied = true
  for (const t of THEMES) {
    const o = WOLF_THEMES[t.depth]
    if (o) Object.assign(t, o)
  }
  for (const m of MONSTERS) {
    const o = WOLF_MONSTERS[m.id]
    if (!o) continue
    m.name = o.name
    if (o.glyph) m.glyph = o.glyph
    if (o.color !== undefined) m.color = o.color
    m.sight = o.sight
    m.death = o.death
    if (o.hit) m.hit = o.hit
    if (o.traits) m.traits = o.traits
    if (o.lunge) m.lunge = o.lunge
    // The side panel's short names are Naqbu's; Selfawarewolf's come from its own.
    if (o.short) SEEN_NAME[m.id] = o.short
    else delete SEEN_NAME[m.id]
  }
  // Her: at the bottom, beside him. She never fights and never moves.
  const her: MonsterDef = {
    id: 'her', name: WOLF_HER.name, glyph: WOLF_HER.glyph ?? '@', color: WOLF_HER.color ?? 0xd8c8f0, depth: 10,
    hp: '20d10', ac: 10, speed: 1, xp: 0, blows: [], flags: ['friendly', 'stationary', 'unique'],
    sight: WOLF_HER.sight, death: WOLF_HER.death, traits: WOLF_HER.traits,
  }
  if (WOLF_HER.short) SEEN_NAME.her = WOLF_HER.short
  if (!MONSTER_BY_ID.has('her')) {
    MONSTERS.push(her)
    MONSTER_BY_ID.set('her', her)
  }
  for (const d of ITEMS) {
    const o = WOLF_ITEMS[d.id]
    if (!o) continue
    d.name = o.name
    if (o.glyph) d.glyph = o.glyph
    if (o.color !== undefined) d.color = o.color
  }
  // Legendary finds: no names from myth, only what the mood makes of a good one.
  for (const k of Object.keys(MYTHIC_BY_ITEM)) delete MYTHIC_BY_ITEM[k]
  for (const [k, name] of Object.entries(WOLF_LEGENDS)) MYTHIC_NAMES[k as keyof typeof MYTHIC_NAMES] = { name, note: 'What the mood makes of a good find.' }
  STORES.forEach((s, i) => {
    const o = WOLF_STORES[s.n]
    if (!o) return
    s.name = o.name
    s.owner = o.owner
    SHOP_SIGNS[i] = o.sign
  })
  const building = (b: { name: string; owner: string; sign: string }, o: StoreOverlay | undefined) => {
    if (o) Object.assign(b, { name: o.name, owner: o.owner, sign: o.sign })
  }
  building(HOME, WOLF_STORES[7])
  building(BANK, WOLF_STORES[8])
  for (const k of ['market', 'enchanter', 'sage'] as const) building(SPECIALS[k], WOLF_SPECIALS[k])
  for (const k of ['warrior', 'asipu'] as const) {
    Object.assign(CLASSES[k], WOLF_CLASSES[k])
    CLASSES[k].rangedPerk = k === 'warrior' ? 'Launchers +10% damage; gadgets -10%.' : 'Gadgets +20% damage; launchers unchanged.'
  }
  for (const s of SPELLS) {
    const o = WOLF_SPELLS[s.id as keyof typeof WOLF_SPELLS]
    if (o) Object.assign(s, o)
  }
  replaceAll(COLORS, WOLF_POTION_LOOKS)
  replaceAll(SYLLABLES, WOLF_NOTE_WORDS)
  replaceAll(BANNER, WOLF_BANNER)
  replaceAll(BANNER_FROM, WOLF_BANNER_FROM)
  for (const [d, p] of Object.entries(WOLF_PLACES)) {
    // Mood sets the grade, the swells and the dream (the host); a place keeps only its look and arrival.
    DEPTH_STYLES[Number(d)] = { look: p.look, grade: 'none', arrive: p.arrive, note: p.note }
  }
  replaceAll(TOWN_STYLES, [{ from: 1, style: { look: '', grade: 'none', note: 'Your street.' } }])
}
