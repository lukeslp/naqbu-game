import type { Game } from './game'
import { PERSONAL_GODS, PRAYER_COOLDOWN, SAMAS_LIGHT_RADIUS } from './data/gods'
import { HOME_SLOTS, HOME_UPGRADE, OBELISK_COST, PACK_SLOTS, PACK_UPGRADE } from './town'
import { SHELL } from '../channel'

export const LESSONS = {
  backup: 'Backups and inheritance',
  home: 'Home and larger packs',
  obelisk: 'Returning to the deep',
  recall: 'The wait for recall',
  spells: 'New incantations',
  god: 'Your god',
  ganzir: 'The Kigal',
} as const
export type Lesson = keyof typeof LESSONS
export type GeneralLesson = 'backup' | 'home' | 'obelisk' | 'ganzir'
export const isLesson = (v: unknown): v is Lesson => typeof v === 'string' && Object.prototype.hasOwnProperty.call(LESSONS, v)

/** Remember invitations without advancing the dungeon's random stream. */
export interface TutorialRun {
  pending: GeneralLesson | null
  offered: boolean
  returned: boolean
  homeNeed: 'pack' | 'shelves' | null
  newSpells: string[]
}
export const newTutorialRun = (): TutorialRun => ({ pending: null, offered: false, returned: false, homeNeed: null, newSpells: [] })
export function isTutorialRun(v: unknown): v is TutorialRun {
  if (!v || typeof v !== 'object') return false
  const s = v as TutorialRun
  return (s.pending === null || ['backup', 'home', 'obelisk', 'ganzir'].includes(s.pending)) &&
    typeof s.offered === 'boolean' && typeof s.returned === 'boolean' &&
    (s.homeNeed === null || s.homeNeed === 'pack' || s.homeNeed === 'shelves') &&
    Array.isArray(s.newSpells) && s.newSpells.length <= 100 && s.newSpells.every(x => typeof x === 'string' && x.length <= 80)
}

export const TIP_LABELS: Record<GeneralLesson, string> = {
  backup: 'Keep a copy of this run', home: 'Make room for more finds', obelisk: 'Shorten the next trip down', ganzir: 'An endless descent below',
}

/** Current rules and prices, shared by pixels, Help and assistive technology. */
export function lessonPages(g: Game, topic: Lesson): string[][] {
  const rule = g.inheritance
  const share = Math.round(rule.share * 100)
  const xp = Math.floor(g.p.xp * rule.share)
  const bank = rule.gold ? g.town.bank : 0
  const pack = g.town.packTier ?? 0
  const shelves = g.town.homeTier
  const upgrade = (kind: 'pack' | 'shelves') => {
    const tier = kind === 'pack' ? pack : shelves
    const slots = kind === 'pack' ? PACK_SLOTS : HOME_SLOTS
    const costs = kind === 'pack' ? PACK_UPGRADE : HOME_UPGRADE
    const name = kind === 'pack' ? 'Your pack' : 'Home'
    const cost = costs[tier]
    return `${name} holds ${slots[tier]} stacks. ${cost === undefined ? 'Fully expanded.' : `Next: ${slots[tier + 1]} for ${cost} gold.${g.p.gold >= cost ? ' You can afford it now.' : g.p.gold + g.town.bank >= cost ? ' Withdraw gold first.' : ''}`}`
  }
  switch (topic) {
    case 'god': {
      const god = PERSONAL_GODS.find(god => god.id === g.p.god)
      if (!god) return [[
        'This hero has no personal god.',
        'Choose a god when naming your next hero: Advanced → Worship a god?',
      ]]
      const sunlight = g.sunlightTurns()
      return [[
        `${god.name}: ${god.domain}.`,
        `Gift: ${god.gift}`,
        `Prayer: ${god.prayer}`,
        ...(sunlight ? [`Sunlight: ${sunlight} turns remaining, reaching at least ${SAMAS_LIGHT_RADIUS} squares.`] : []),
        `Pray with p or the Pray control when ready. Prayers return every ${PRAYER_COOLDOWN} turns.`,
      ]]
    }
    case 'backup': return [[
      SHELL
        ? 'The game saves as you play. Export makes a separate file with this hero and your family record. Keep a copy before starting another life, or move it to another device.'
        : 'The browser saves as you play. Export makes a separate file with this hero and your family record. Keep a copy before starting another life, or move it to another browser.',
      'Export here to keep exploring. Later: Save and quit, then Settings → Export game and character (Ctrl+X, S, 7). Continue resumes your hero.',
      SHELL ? 'Loading a file replaces the run and family kept here; it does not merge them.' : 'Loading a file replaces that browser\'s run and family; it does not merge them.',
    ], [
      g.legacyRun ? `Under your current rules: ${bank} banked gold and ${xp} XP (${share}%) would pass to your next character. Carried gold and equipment do not.` : 'This demonstration leaves no estate. It does not pass gold, experience or a home to another character.',
      !g.legacyRun ? 'Start a normal new game to build a family. The inheritance settings apply to those runs.' : g.seeded ? 'A shared-seed run builds its own town. Gold and XP follow the inheritance settings; it does not take up the previous home.' : 'Your family keeps Home, stored items, upgrades, the obelisk, shop relationships and learned item identities.',
      'Save and quit → New game retires this hero without a death and replaces the run. Export first to keep this hero. Change inheritance in Settings.',
    ]]
    case 'home': return [[
      'Home is door 7 in Eridu. Store useful finds for later trips and heirs; sell unwanted gear. Scrolls use no pack slots.',
      upgrade(g.tutorial.homeNeed === 'shelves' ? 'shelves' : 'pack'),
      upgrade(g.tutorial.homeNeed === 'shelves' ? 'pack' : 'shelves'),
      'Buy packs with P and shelves with U at Home. Purchases use carried gold; withdraw from the Bank first.',
    ], [
      'Before another dive, bank spare gold and store useful finds or sell junk. Check food, your light, matching ammunition, healing and an escape option.',
      'Recall takes time: use it before a fight turns bad. You can still act while waiting.',
      ...(g.p.cls === 'asipu' ? ['Check Incantations for newly learned spells and their SP costs. Food supports spell-point recovery.'] : []),
      'The family keeps Home improvements. You can return to this guide whenever you need it.',
    ]]
    case 'obelisk': return [[
      g.town.obelisk ? 'Your family has an obelisk beside Home.' : `Build an obelisk at Home with O for ${OBELISK_COST} gold. ${g.p.gold >= OBELISK_COST ? 'You can afford it now.' : g.p.gold + g.town.bank >= OBELISK_COST ? 'Withdraw the remaining gold from the Bank first.' : 'Save toward it over several trips.'}`,
      `Touch it in town to return to where this hero last came up from${g.p.returnDepth ? `: ${g.p.returnDepth * 50} ft` : ', after a dungeon trip'}. It remembers that return, not your deepest-ever floor.`,
      'The building passes to heirs, but each hero establishes their own destination, and it answers a hero only after they have read a Scroll of Recall. It is a way down from town, not an escape from a fight.',
    ]]
    case 'ganzir': return [[
      "In the plaza, by the stele, stands the Ganzir (▼), the gate of the underworld in Inanna's Descent. Walk into it.",
      'It opens onto the Kigal (ki-gal, the Great Below of the old poems, whose lady is Ereš-ki-gal), an endless descent beneath the Abzu. It eases in: its first levels hold what lives at 300 ft, and every second level after holds deeper kinds, the deepest from level 7. Each level is harder than the last, pays more experience and better gear, and is built in the likeness of a place above.',
      `The stairs go on down; level 1's lead back out, and recall brings you home as anywhere. The Ganzir remembers each fifth level your house passes${g.town.deepestBelow ? ` (so far: level ${g.town.deepestBelow})` : ''}.`,
      'For the brave, the brutal way (3): the deepest kinds from its first level, climbing twice as steeply, more of them, for half again the experience and better gear. It keeps its own gates.',
    ]]
    case 'recall': return [[
      'Word of Recall takes 15-30 turns. In the dungeon it returns you to town; in town it takes you to your deepest level.',
      'You can act while waiting, and enemies can act too. Seek shelter and stay alive; use it before an emergency.',
      'Reading another Word of Recall cancels the pending recall.',
    ]]
    case 'spells': return [[
      'An āšipu learns incantations as they gain levels. New entries are marked in Incantations until you use them or finish this note.',
      'Each spell shows its SP cost. You can read the list even with no SP. Select a spell to cast; aimed spells then ask for a direction.',
      'Spell points recover while you are fed and not poisoned. Rest helps, but recovery uses food. Eat before a long rest.',
    ]]
  }
}

export interface LessonAction { key: string; label: string }
export function lessonScreen(g: Game) {
  const topic = g.lessonTopic
  if (!topic) return { title: 'Descent guide', paragraphs: ['Short notes for this hero. Reading takes no turns.'], status: '', actions: [
    ...Object.entries(LESSONS).map(([key, label], i) => ({ key: `lesson:${key}`, label: `${i + 1}. ${label}` })),
    { key: 'Escape', label: 'Close' },
  ] }
  const pages = lessonPages(g, topic)
  const page = Math.min(g.lessonStep, pages.length - 1)
  if (topic === 'god') {
    const god = PERSONAL_GODS.find(god => god.id === g.p.god)
    const wait = g.prayerWait()
    return { title: LESSONS.god, paragraphs: pages[0], status: !god ? 'No personal god' : wait ? `Next prayer in ${wait} turns` : 'Ready to pray', actions: [
      { key: 'Escape', label: g.lessonManual ? 'Back to guide' : 'Close' },
    ] }
  }
  return { title: LESSONS[topic], paragraphs: pages[page], status: `Page ${page + 1} of ${pages.length}`, actions: [
    ...(topic === 'backup' && page === 0 ? [{ key: 'export', label: 'Export game and character' }] : []),
    ...(page > 0 ? [{ key: 'ArrowLeft', label: 'Back' }] : []),
    { key: 'Enter', label: page + 1 < pages.length ? 'Next' : 'Keep exploring' },
    { key: 'Escape', label: g.lessonManual ? 'Back to guide' : 'Skip' },
    ...(g.prefs.hints !== false ? [{ key: 'hints:off', label: 'Turn off tutorial hints' }] : []),
  ] }
}
