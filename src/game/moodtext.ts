/**
 * Text that varies with the player's mood, in Chorus's syntax (~/apps/vespers/chorus):
 *   {mood: low | level | high}             three bands: levels 1-2, 3 and 4-5
 *   {mood: dep | dys | eu | hypo | mania}  one variant per level, 1 to 5
 *   {mood: low | not low}                  two bands: 1-2, and 3 and up
 * Any other number of parts reads as level. Text without the marker comes back as it is, so a game
 * without a mood (Naqbu) never pays for it.
 */
const MARK = /\{mood:([^{}]*)\}/g

/** The variant of every {mood: ...} in `s` for a mood level (1-5; 3 is level). */
export function moodText(s: string, level: number): string {
  if (!s.includes('{mood:')) return s
  const lv = Math.max(1, Math.min(5, Math.round(level)))
  return s.replace(MARK, (_all, body: string) => {
    const parts = body.split('|').map(p => p.trim())
    if (parts.length === 5) return parts[lv - 1]
    if (parts.length === 3) return parts[lv <= 2 ? 0 : lv === 3 ? 1 : 2]
    if (parts.length === 2) return parts[lv <= 2 ? 0 : 1]
    return parts[Math.floor(parts.length / 2)] ?? ''
  })
}

let source: () => number = () => 3

/** Where `moodNow` reads the mood from (the game sets it; without one, level). */
export function moodSource(fn: () => number): void {
  source = fn
}

/**
 * `s` as it reads in the mood you are in right now. For names, before anything cuts, capitalizes
 * or puts "a" or "the" in front of them; the screen resolves whatever is left as it draws.
 */
export function moodNow(s: string): string {
  return s.includes('{mood:') ? moodText(s, source()) : s
}

/** Every {mood: ...} in `s` is well formed (balanced, 2, 3 or 5 parts). */
export function moodTextValid(s: string): boolean {
  let depth = 0
  for (const ch of s) {
    if (ch === '{') depth++
    else if (ch === '}') depth--
    if (depth < 0 || depth > 1) return false
  }
  if (depth !== 0) return false
  for (const m of s.matchAll(MARK)) if (![2, 3, 5].includes(m[1].split('|').length)) return false
  return true
}
