/**
 * The virtual terminal: an 80x30 grid of cells. Game code draws characters into it; the renderer
 * turns each cell into a glyph instance with color, depth layer and effect flags.
 */
export const COLS = 80
export const ROWS = 30

/**
 * The play screen's rows outside the map: the message line is two rows at the foot (where the eye
 * already is, under the action), and the status line (effects, and the place and depth on the right)
 * and the key hints are the two rows at the head. The map is rows 2-27 between them.
 */
export const MSG_ROWS = [28, 29] as const
export const STATUS_ROW = 0
export const HINT_ROW = 1

/** Characters available in the glyph atlas. Box/block glyphs are drawn procedurally. */
export const CHARSET =
  ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~' +
  '█▓▒░▌▐─│┌┐└┘├┤═║╔╗╚╝•·≈' +
  // Transliterated Sumerian and Akkadian names (Āšipu, Šamaš, mušḫuššu, Tappūtī, balāṭu).
  'ûĀāīŠšūḫṭ' +
  // Half blocks, diamonds and circles for character animations (the cli-fx frame files).
  '▀▄◆◇●○◉' +
  // Stars, suns, moons, arrows and marks for effects (the lab and monster styles). The glyph
  // texture stores indices in one byte, so the whole set must stay under 256.
  '✦✧✶✷✸✹✺✻✼✽✢✣✤✥※⁂☼☀☾☽★☆♦♢◈◊◌◍◎◐◑◒◓▲△▼▽◀▶◁▷∴∵∷≋∿⋆⁘⁙⁚⌂∞±×÷√∂∆∇◢◣◤◥▪▫■□▬' +
  // Arrows, for key hints.
  '↑↓←→' +
  // Item pictures (GLYPH_PATHS): a potion's flask and a scroll's roll.
  '\uE000\uE001' +
  // Full-cell wedge triangles for drawn lettering (WEDGE_GLYPHS), corner to corner like █.
  '\uE002\uE003\uE004\uE005'

/**
 * Potions and scrolls are drawn as pictures of themselves rather than letters (wands already look
 * like one: -). Private-use characters, so they never collide with text; the atlas draws them from
 * GLYPH_PATHS, and HTML (the phone's lists, the field guide) uses the same paths (glyphHtml).
 */
export const POTION_GLYPH = '\uE000'
export const SCROLL_GLYPH = '\uE001'

/**
 * Triangles that fill their whole cell, for lettering drawn in blocks (the lab's wedge logo).
 * The font draws ◢◣◤◥ smaller than a cell, which suits the effects that use them; these join
 * █ and the half blocks without a seam. Named for the corner they fill.
 */
export const WEDGE_GLYPHS = { lowerRight: '\uE002', lowerLeft: '\uE003', upperLeft: '\uE004', upperRight: '\uE005' } as const

/** Each picture glyph as an SVG path on a 10 x 16 box, filled even-odd (holes for the liquid line and the writing). */
export const GLYPH_PATHS: Record<string, string> = {
  // A round-bottomed flask: its lip, the neck, the bulb, and a line where the liquid stands.
  [POTION_GLYPH]: 'M3 1h4v1.5H3z M4 2.5h2v3.8A4 4 0 1 1 4 6.3z M2.2 9.2h5.6v0.9H2.2z',
  // A scroll rolled at both ends, with two lines of writing on the sheet between.
  [SCROLL_GLYPH]: 'M1 1.5h8v2.5H1z M2 4h6v8H2z M3 6h4v0.9H3z M3 8.6h4v0.9H3z M1 12h8v2.5H1z',
}

/** A glyph for HTML: the picture glyphs as inline SVG (in the text's color), anything else as itself. */
export function glyphHtml(ch: string): string {
  const d = GLYPH_PATHS[ch]
  if (!d) return ch.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  return `<svg class="glyph-pic" viewBox="0 0 10 16" width="0.62em" height="1em" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${d}"/></svg>`
}

const INDEX = new Map<string, number>()
for (let i = 0; i < CHARSET.length; i++) INDEX.set(CHARSET[i], i)

export function glyphIndex(ch: string): number {
  return INDEX.get(ch) ?? INDEX.get('?')!
}

/** Cell flags consumed by the glyph shader. */
export const F = {
  MAP: 1, // part of the dungeon view: may wobble/extrude
  BLINK: 2,
  STATIC: 4, // glyph flickers through random characters
  GLOW: 8, // extra emissive boost
  UI: 16, // never distorted
  SHIMMER: 32, // a sheen sweeps across the glyph (rare and better loot)
  LEGEND: 64, // pulses and throws off light (legendary loot)
  ENCHANT: 128, // lab candidate: a quiet, stationary underline below enchanted gear
} as const

/** Rewrites text as it is drawn: Selfawarewolf resolves its mood marks here. Naqbu sets none. */
export const textHook: { fn: ((s: string) => string) | null } = { fn: null }

export class Term {
  readonly glyph = new Float32Array(COLS * ROWS)
  readonly color = new Float32Array(COLS * ROWS * 3)
  readonly alpha = new Float32Array(COLS * ROWS)
  readonly layer = new Float32Array(COLS * ROWS)
  readonly flags = new Float32Array(COLS * ROWS)
  /** The boxes drawn since the last clear, x1 and y1 exclusive: where a screen's menus stand. */
  readonly boxes: { x0: number; y0: number; x1: number; y1: number }[] = []

  clear(): void {
    this.boxes.length = 0
    this.glyph.fill(0)
    this.alpha.fill(1)
    this.layer.fill(0)
    this.flags.fill(0)
    this.color.fill(0)
  }

  put(x: number, y: number, ch: string, color: number, layer = 0, flags = 0, alpha = 1): void {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return
    const i = y * COLS + x
    this.glyph[i] = glyphIndex(ch)
    this.color[i * 3] = ((color >> 16) & 255) / 255
    this.color[i * 3 + 1] = ((color >> 8) & 255) / 255
    this.color[i * 3 + 2] = (color & 255) / 255
    this.layer[i] = layer
    this.flags[i] = flags
    this.alpha[i] = alpha
  }

  /** Writes text; returns the column after the last character. */
  text(x: number, y: number, s: string, color: number, flags: number = F.UI, alpha = 1): number {
    if (textHook.fn && s.includes('{')) s = textHook.fn(s)
    for (const ch of s) {
      if (x >= COLS) break
      this.put(x++, y, ch, color, 0, flags, alpha)
    }
    return x
  }

  fill(x0: number, y0: number, w: number, h: number, ch = ' ', color = 0, flags: number = F.UI): void {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.put(x, y, ch, color, 0, flags)
  }

  box(x0: number, y0: number, w: number, h: number, color: number, title = ''): void {
    this.boxes.push({ x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(COLS, x0 + w), y1: Math.min(ROWS, y0 + h) })
    this.fill(x0, y0, w, h)
    for (let x = x0 + 1; x < x0 + w - 1; x++) {
      this.put(x, y0, '─', color, 0, F.UI)
      this.put(x, y0 + h - 1, '─', color, 0, F.UI)
    }
    for (let y = y0 + 1; y < y0 + h - 1; y++) {
      this.put(x0, y, '│', color, 0, F.UI)
      this.put(x0 + w - 1, y, '│', color, 0, F.UI)
    }
    this.put(x0, y0, '┌', color, 0, F.UI)
    this.put(x0 + w - 1, y0, '┐', color, 0, F.UI)
    this.put(x0, y0 + h - 1, '└', color, 0, F.UI)
    this.put(x0 + w - 1, y0 + h - 1, '┘', color, 0, F.UI)
    if (title) this.text(x0 + 2, y0, ` ${title} `, color)
  }

  /** Reads back the characters of a row (used by tests and the smoke check). */
  row(y: number): string {
    let s = ''
    for (let x = 0; x < COLS; x++) s += CHARSET[this.glyph[y * COLS + x]] ?? '?'
    return s
  }
}
