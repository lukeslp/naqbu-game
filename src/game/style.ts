import type { MorphStyle } from '../render/morph'

/**
 * How each place looks, on top of its depth's graphics era: a floor-and-wall look (one of the
 * lab's depth looks, src/anim/looks*.ts) and a screen grade (src/render/looks.ts). Each depth gets
 * its own pair, so going down a stair changes the whole feel of the screen; Eridu's grows grander
 * as you level, from a mud-brick village to a city of lamps.
 */
export interface PlaceStyle {
  /** A depth look's id ('' for none). */
  look: string
  /** A screen grade's id ('none' for the depth as its era draws it). */
  grade: string
  /** One line for the field guide and the lab. */
  note: string
  /**
   * A renderer theme on top (src/render/scene.ts themes): the palace relief carves the map in raised
   * layers on a stone slab; Dumuzi's dream lets walls beyond your light slump off the tablet.
   */
  theme?: 'relief' | 'dream'
  /**
   * A heavy water level: now and then, not often, a swell (render/swell.ts) takes the view to the
   * deep layered camera and rocks it evenly. Every creature and item keeps its square.
   */
  swell?: boolean
  /**
   * A gentle drift (render/swell.ts DRIFT): the subtle layered camera, rocking slowly and evenly all
   * the while, as if on water. Nothing tips and nothing slides.
   */
  drift?: boolean
  /**
   * How the place builds itself as you come down its stair: a letter morph style (render/morph.ts),
   * each floor its own. A word of recall winds in on a spiral instead, and calm visuals keep the
   * era's own arrival.
   */
  arrive?: MorphStyle
}

/** Depths 1-10. The shallow eras (the raster and the sixteen colors) keep their own palette. */
export const DEPTH_STYLES: Record<number, PlaceStyle> = {
  1: { look: 'reeds', grade: 'none', arrive: 'raster', note: 'Reeds bend along the walls.' },
  2: { look: 'seep', grade: 'none', arrive: 'ripple', drift: true, note: 'Water seeps through the gate walls and pools at their feet, and the view rocks gently on it.' },
  3: { look: 'ishtar', grade: 'none', arrive: 'fly', theme: 'dream', note: 'Worn blue-gray stone over a dim slate floor; walls beyond your light slip away and return as you approach.' },
  4: { look: 'sand', grade: 'none', arrive: 'dissolve', note: 'Pale sandstone faces stand above darker rock; ochre sand drifts over a faint, still grain beneath the road.' },
  5: { look: 'moonlit', grade: 'moon', arrive: 'dive', note: 'The river runs under the moonlight of Sîn.' },
  6: { look: 'motes', grade: 'sunset', arrive: 'zoom', note: 'Dust hangs in the light of Šamaš as he passes below.' },
  7: { look: 'jewels', grade: 'none', arrive: 'shatter', theme: 'dream', note: 'Dumuzi\'s dream: moonlit lapis and teal, a few warm gold glints, and the walls you can\'t see slide away.' },
  8: { look: 'flood', grade: 'ink', arrive: 'fall', swell: true, note: 'Black water stands at the foot of the walls.' },
  9: { look: 'ash', grade: 'basalt', arrive: 'scatter', note: 'Dust falls like ash in the House of Dust.' },
  10: { look: 'canals', grade: 'abzu', arrive: 'implode', theme: 'dream', swell: true, note: 'Sweet water runs through the Abzu, and out of your light its walls come loose as in a dream.' },
}

/**
 * Eridu by the hero's level: the city grows as you do. It starts plain, the traditional town, and
 * no stage uses a look that rules the walls or floor into stripes (mud-brick courses, a ruled tablet).
 */
export const TOWN_STYLES: { from: number; style: PlaceStyle }[] = [
  { from: 1, style: { look: '', grade: 'none', note: 'The town as it has always been drawn.' } },
  { from: 5, style: { look: 'sunlit', grade: 'sunset', note: 'Courtyards in the late sun.' } },
  { from: 10, style: { look: 'vines', grade: 'none', note: 'Gardens climb the walls, as in Dilmun.' } },
  { from: 15, style: { look: 'starlit', grade: 'moon', note: 'The holy city under the stars.' } },
  { from: 20, style: { look: 'torch', grade: 'carnelian', note: 'Lamps in every doorway: Eridu at its height.' } },
]

/** What each renderer theme does, in one sentence, for the field guide and the lab. */
export const THEME_TEXT: Record<NonNullable<PlaceStyle['theme']>, string> = {
  relief: 'The map stands in raised layers on a slab of gypsum lit from the upper left: walls as solid blocks, items above them, and monsters and you highest, each shadow falling down and to the right, longer the higher it stands. The view rocks gently all the while, so the layers show.',
  dream: 'In Dumuzi\'s dream, floor and wall letters lean a little, and walls beyond your light slump off the tablet and come back as your light reaches them.',
}

/** What a drifting level does, for the field guide and the lab. */
export const DRIFT_TEXT = 'Seeping water: the view sways slowly and gently all the while, one way and then another, as if on the water, with the floor, walls, items and monsters standing a little apart; nothing tips and nothing slides.'

/** What a heavy water level's swells do, for the field guide and the lab. */
export const SWELL_TEXT = "Heavy water, one of the only places with parallax: now and then, not often, a swell takes the view down to the deep layered camera and rocks it to one side and back, the water swaying across it, then lets it settle. The swell changes only the picture: loot, gold, monsters and the hero keep their squares. Nothing you do tips it."

const PLAIN: PlaceStyle = { look: '', grade: 'none', note: '' }

/** The style for a depth, and in town for the hero's level. */
/** How a floor builds itself as you come down its stair (PlaceStyle.arrive); Fall into place if it names none. */
export function arriveStyle(depth: number): MorphStyle {
  return DEPTH_STYLES[depth]?.arrive ?? 'fall'
}

export function placeStyle(depth: number, level: number): PlaceStyle {
  if (depth > 0) return DEPTH_STYLES[depth] ?? PLAIN
  let style = TOWN_STYLES[0].style
  for (const t of TOWN_STYLES) if (level >= t.from) style = t.style
  return style
}
