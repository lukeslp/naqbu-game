import type { Message } from './types'
import { WOLF } from './pack'

/** Short notes attached to the event that needs them, never guessed from its words. */
export const EXPLANATIONS = {
  food: {
    title: 'Rest and food',
    paragraphs: [
      'Time uses food. Recovering health and spell points uses more, so a long rest can leave you hungry.',
      'Eat from your pack with E. Rest stops when you are hungry; eat before resting again. The General Store sells food.',
    ],
  },
  ammo: {
    title: 'Matching ammunition',
    paragraphs: [
      'A sling fires iron shots, a bow fires arrows, and a crossbow fires bolts. The ammunition must be in your pack.',
      'The Weaponsmith sells ammunition in bundles of ten. Most fired shots can be picked up again. Wands use their own charges instead.',
    ],
  },
  pack: {
    title: 'Making room in your pack',
    paragraphs: [
      'A new stack needs a free pack slot. Scrolls take no slots, and more of an item can join a matching stack.',
      'Store useful finds at Home, door 7 in Eridu, or sell unwanted gear. Home also sells larger packs and extra shelves; the family keeps these improvements.',
    ],
  },
  recall: {
    title: 'The wait for recall',
    paragraphs: [
      'Word of Recall takes 15-30 turns. In the dungeon it takes you to town; in town it takes you to your deepest level.',
      'You can still act while it counts down. Enemies can act too, so seek shelter and keep yourself alive. Reading another Word of Recall cancels the pending recall.',
    ],
  },
  spells: {
    title: 'Recovering spell points',
    paragraphs: [
      'Each incantation needs the spell points shown beside it. You learn more incantations as your character gains levels.',
      'Spell points recover with time while you are sufficiently fed and not poisoned. Rest can help, but recovery uses food. Check your pack before a long rest.',
    ],
  },
} as const

export type ExplainTopic = keyof typeof EXPLANATIONS
export const isExplainTopic = (value: unknown): value is ExplainTopic => typeof value === 'string' && Object.prototype.hasOwnProperty.call(EXPLANATIONS, value)
/** Rows of the log on a page: from row 4 down to the row above the footer's buttons. */
export const HISTORY_PAGE_ROWS = 20

export interface HistoryLine { text: string; color?: number; key?: string; message?: number }
export interface HistoryChoice { key: string; label: string; note: string }

/** Wrap all the words, including an unusually long word from an imported log. */
export function historyWrap(text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const chars = [...word]
    if (line && [...line].length + 1 + chars.length > width) { lines.push(line); line = '' }
    while (chars.length > width) { lines.push(chars.splice(0, width).join('')) }
    const tail = chars.join('')
    if (tail) line = line ? `${line} ${tail}` : tail
  }
  if (line) lines.push(line)
  return lines.length ? lines : ['']
}

/** One layout for the terminal and its page controls. Reading never edits the run. */
export function historyPage(messages: Message[], topic: ExplainTopic | null, scroll: number, compact = false, pageRows = HISTORY_PAGE_ROWS) {
  const width = compact ? 36 : 76
  const note = topic && !WOLF ? EXPLANATIONS[topic] : null
  const rows: HistoryLine[] = note
    ? note.paragraphs.flatMap(text => [...historyWrap(text, width).map(text => ({ text })), { text: '' }])
    : messages.flatMap((m, i) => [
      ...historyWrap(m.text, width).map(text => ({ text, color: m.color, message: i })),
      ...(!WOLF && isExplainTopic(m.explain) ? [{ text: `Explain: ${EXPLANATIONS[m.explain].title}`, key: `explain:${i}` }] : []),
    ])
  if (!rows.length) rows.push({ text: 'No messages yet.' })
  const last = Math.max(0, rows.length - pageRows)
  const offset = note ? 0 : Math.max(0, Math.min(scroll, last))
  const choices: HistoryChoice[] = []
  const lines = rows.slice(offset, offset + pageRows).map(row => {
    if (!row.key) return row
    const message = messages[Number(row.key.slice(8))]
    choices.push({ key: row.key, label: row.text, note: message.text })
    return { ...row, text: `${choices.length <= 9 ? `${choices.length}) ` : ''}${row.text}` }
  })
  return { title: note?.title ?? 'Messages', paragraphs: note ? [...note.paragraphs] : [], lines, choices, offset, last, total: rows.length,
    earlier: !note && offset > 0, later: !note && offset < last }
}
