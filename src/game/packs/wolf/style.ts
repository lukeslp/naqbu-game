/**
 * Selfawarewolf's banner and each place's own look. The banner decodes from HERO into WOLF as the
 * title opens (pyfiglet, font ansi_shadow, as Naqbu's). The looks are the lab's depth looks that
 * suit a night city (no glazed brick or jewelled stones); the screen grade is the mood's, set by the
 * host, so places wear none of their own.
 */
import type { MorphStyle } from '../../../render/morph'

export const WOLF_BANNER_FROM: string[] = [
  '██╗  ██╗███████╗██████╗  ██████╗',
  '██║  ██║██╔════╝██╔══██╗██╔═══██╗',
  '███████║█████╗  ██████╔╝██║   ██║',
  '██╔══██║██╔══╝  ██╔══██╗██║   ██║',
  '██║  ██║███████╗██║  ██║╚██████╔╝',
  '╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝ ╚═════╝',
]

export const WOLF_BANNER: string[] = [
  '██╗    ██╗ ██████╗ ██╗     ███████╗',
  '██║    ██║██╔═══██╗██║     ██╔════╝',
  '██║ █╗ ██║██║   ██║██║     █████╗',
  '██║███╗██║██║   ██║██║     ██╔══╝',
  '╚███╔███╔╝╚██████╔╝███████╗██║',
  ' ╚══╝╚══╝  ╚═════╝ ╚══════╝╚═╝',
]

/**
 * Each floor's look and arrival (the town keeps the plain street), by place (world.ts): the stairwell,
 * the garage, the underpass, the night platform, the hospital basement, the river path, the motel,
 * the old house, the pier, the ferry terminal. Swells, drifts and the grade are the mood's.
 */
export const WOLF_PLACES: Record<number, { look: string; arrive: MorphStyle; note: string }> = {
  1: { look: 'torch', arrive: 'raster', note: 'Lights that buzz and flicker.' },
  2: { look: 'motes', arrive: 'dissolve', note: 'Dust in the headlights.' },
  3: { look: 'seep', arrive: 'ripple', note: 'Water runs down the concrete.' },
  4: { look: 'ash', arrive: 'scatter', note: 'Soot settles out of the dark.' },
  5: { look: 'frost', arrive: 'fly', note: 'Cold rooms, frost on the pipes.' },
  6: { look: 'moonlit', arrive: 'dive', note: 'The river under the moon.' },
  7: { look: 'starlit', arrive: 'zoom', note: 'Signs glow on the tops of the walls.' },
  8: { look: 'bones', arrive: 'shatter', note: 'Things left behind along the walls.' },
  9: { look: 'flood', arrive: 'fall', note: 'Black water at the edges.' },
  10: { look: 'canals', arrive: 'implode', note: 'Water between the boards.' },
}
