// The item guide (Naqbu only): what each kind of thing does, by section, read in the game (G on
// the title, / in play and in shops). Potions and scrolls are listed by their true names: which
// color or title is which still has to be found out each run.
import { EFFECT_TEXT, ITEMS, type ItemDef } from './data/items'
import { mealWords } from './game'
import { WOLF } from './pack'

export interface GuideTab {
  label: string
  kinds: ItemDef['kind'][]
  /** A line or two under the tabs: how this kind of thing is used. */
  note: string
}

export const GUIDE_TABS: GuideTab[] = [
  { label: 'Potions', kinds: ['potion'], note: 'Quaff with q. Their colors are shuffled each run: drinking one, buying one or asking a Sage shows which is which.' },
  { label: 'Scrolls', kinds: ['scroll'], note: 'Read with r. Their titles are shuffled each run, like potions. Scrolls take no room in the pack.' },
  { label: 'Wands', kinds: ['wand'], note: 'Ready ranged (W) chooses a wand; f fires it. a aims one from the pack once. Āšipu damage +20%; warrior -10%.' },
  { label: 'Weapons', kinds: ['weapon'], note: 'Damage is per blow. A better weapon goes on as you walk over it. Enchanted ones hit more often, and harder.' },
  { label: 'Armor', kinds: ['armor'], note: '[ marks armor, including robes. AC is armor class: the higher it is, the harder you are to hit.' },
  { label: 'Light', kinds: ['light'], note: 'How far you see in the dark. A brighter light goes on as you pick it up.' },
  { label: 'Ranged', kinds: ['launcher', 'ammo'], note: 'Ready ranged (W), fire with f (again: nearest foe). Warrior launcher damage +10%. Match the ammo; buy ten at a time and recover most shots.' },
  { label: 'Food', kinds: ['food'], note: 'Eat with E before you starve. A ration is a meal and you hold three at most; time eats food, and healing (a long rest) eats more.' },
]

/** The wide screen's row of section tabs. */
export const GUIDE_TABS_ROW = 5

/** The tab strip's spans, so a click on a section's name opens it (its number key is above it). */
export function guideTabSpans(): { tab: number; x0: number; x1: number }[] {
  let x = 5
  return GUIDE_TABS.map(t => {
    const w = t.label.length + 2
    const span = { tab: GUIDE_TABS.indexOf(t), x0: x, x1: x + w }
    x += w + 1
    return span
  })
}

export interface GuideEntry {
  id: string
  glyph: string
  color: number
  name: string
  text: string
  /** Short stats beside the name on a phone; effects keep their full explanation. */
  summary: string
}

/** Potions have no color of their own (their color is the run's); the guide draws them in one. */
const POTION_COLOR = 0xd890ff

/** What the guide calls a thing: its full name, with Potion, Scroll or Wand of in front. */
export function guideName(d: ItemDef): string {
  if (WOLF) return d.name
  if (d.kind === 'potion') return d.called ? d.called.one.replace(/^an? /, '') : `Potion of ${d.name}`
  if (d.kind === 'scroll') return `Scroll of ${d.name}`
  if (d.kind === 'wand') return `Wand of ${d.name}`
  return d.name
}

/** One sentence (or two) on what a kind of thing does. */
export function guideText(d: ItemDef): string {
  if (d.effect) return EFFECT_TEXT[d.effect] + (d.charges ? ` ${d.charges[0]}-${d.charges[1]} charges.` : '')
  switch (d.kind) {
    case 'weapon':
      return `${d.dice} damage a blow.`
    case 'armor':
      return `Armor class ${d.ac}.`
    case 'light':
      return `Lights ${d.radius} squares around you.`
    case 'launcher':
      return `Multiplies a shot's damage by ${d.mult}. Fires ${d.ammo === 'shot' ? 'iron shots' : `${d.ammo}s`}.`
    case 'ammo':
      return `${d.dice} damage, for ${d.ammo === 'shot' ? 'a sling' : d.ammo === 'arrow' ? 'a bow' : 'a crossbow'}. Sold ten at a time; most can be picked up again.`
    case 'food':
      return `${mealWords(d.food ?? 0)[0].toUpperCase()}${mealWords(d.food ?? 0).slice(1)}: about ${Math.round((d.food ?? 0) / 10) * 10} turns.`
    default:
      return ''
  }
}

/** Keep simple gear to one line; the section note explains the shared rules. */
export function guideSummary(d: ItemDef): string {
  switch (d.kind) {
    case 'weapon': return d.dice ?? ''
    case 'armor': return `AC ${d.ac}`
    case 'light': return `Light radius ${d.radius}`
    case 'launcher': return `${d.mult}× damage • ${d.ammo === 'shot' ? 'iron shots' : `${d.ammo}s`}`
    case 'ammo': return `${d.dice} • ${d.ammo === 'shot' ? 'sling' : d.ammo === 'arrow' ? 'bow' : 'crossbow'}`
    default: return guideText(d)
  }
}

export function guideEntries(tab: number): GuideEntry[] {
  const t = GUIDE_TABS[tab] ?? GUIDE_TABS[0]
  return t.kinds.flatMap(kind =>
    ITEMS.filter(d => d.kind === kind).map(d => ({ id: d.id, glyph: d.glyph, color: d.kind === 'potion' ? POTION_COLOR : d.color, name: guideName(d), text: guideText(d), summary: guideSummary(d) })),
  )
}
