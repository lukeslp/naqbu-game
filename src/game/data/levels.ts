import { WOLF } from '../pack'
/**
 * One theme per depth. `chaos` (0..1) drives the eldritch effects; the depth itself selects the
 * rendering era in the shaders, so each level down looks one generation of graphics newer
 * (phosphor CRT, interlaced raster, 16-color dither, jittery polygons, HD bloom, frosted glass,
 * ray-traced light, neural hallucination, temporal smear, recursion, gravitational lensing).
 */
export interface LevelTheme {
  depth: number
  title: string
  chaos: number
  /** Wall tint for visible walls. */
  wall: number
  /** Void colors used by the background shader. */
  voidA: number
  voidB: number
  intro: string[]
  ambient: string[]
}

export const THEMES: LevelTheme[] = [
  {
    depth: 0, title: 'Eridu', chaos: 0, wall: 0xc8ccbc, voidA: 0x0a1410, voidB: 0x14241c,
    intro: ['You stand in Eridu, the first city, where Enki\'s temple sits over the sweet water. Below the city lies Kur, and below Kur, the Abzu.'],
    ambient: ['A drum sounds from the E-abzu, Enki\'s temple.', 'Reed boats knock together at the quay.', 'Lamplight flickers in a shop doorway.'],
  },
  {
    depth: 1, title: 'The Reed Marsh', chaos: 0.1, wall: 0xc0c8b8, voidA: 0x0c1612, voidB: 0x1a2a24,
    intro: ['Below Eridu the ground turns to marsh, and the halls draw themselves in lines like reeds, one row at a time.'],
    ambient: ['The reeds stand in fine horizontal bands.', 'A reed wall whispers. You almost catch the words.', 'Dust settles in neat stripes.'],
  },
  {
    depth: 2, title: 'Ganzir', chaos: 0.18, wall: 0xb8c4c4, voidA: 0x0c1418, voidB: 0x18303a,
    intro: ['Ganzir, the gate of the underworld. The colors here are few and coarse, and every letter is cut from square blocks.'],
    ambient: ['The gatekeeper\'s lamp burns in one flat color.', 'A cyan glow pools in the corners.', 'Your own name looks blocky to you.'],
  },
  {
    depth: 3, title: 'The Seven Gates', chaos: 0.27, wall: 0x8297a4, voidA: 0x081014, voidB: 0x162630,
    intro: ['Inanna passed seven gates on her way down and left something at each. Blue-gray stone holds steady in your light; beyond it, the walls slip away like a half-remembered dream.'],
    ambient: ['The corners of the gate do not quite meet.', 'A wall returns as your light reaches it.', 'Something left at a gate glints and is gone.'],
  },
  {
    depth: 4, title: 'The Road of No Return', chaos: 0.36, wall: 0xc4b8b0, voidA: 0x180e14, voidB: 0x402030,
    intro: ['This is the road whose traveler does not come back, from the old poem of Ištar\'s descent. The light is clean and even, and things on the floor seem to float.'],
    ambient: ['The light is too clean for a cave.', 'Everything on the floor floats a finger\'s width above it.', 'No footprints lead back up.'],
  },
  {
    depth: 5, title: 'The River Hubur', chaos: 0.46, wall: 0xc0b0c0, voidA: 0x160c1c, voidB: 0x3c1c4c,
    intro: ['The river Hubur runs between the living and the dead. A pane of cold glass hangs between you and the dark, and something moves behind it.'],
    ambient: ['A gleam slides across the glass and is gone.', 'Water moves behind the glass.', 'The glass is cold where your hand brushes it.'],
  },
  {
    depth: 6, title: 'The Path of the Sun', chaos: 0.56, wall: 0xb8a8c8, voidA: 0x120a1e, voidB: 0x40205a,
    intro: ['Gilgamesh walked twelve double-hours in the dark, through the mountain where the sun goes at night. Here your torch is the only sun, and everything throws a shadow away from you.'],
    ambient: ['The shadows swing as you walk.', 'A pool of warm light follows you.', 'Something stands just outside the light, casting no shadow.'],
  },
  {
    depth: 7, title: 'The Garden of Jewels', chaos: 0.67, wall: 0x8fa9be, voidA: 0x061019, voidB: 0x16303c,
    intro: ['At the end of the sun\'s road, lapis and teal branches catch the moonlight, with a few warm glints of gold. The dark here is dreaming: close by, the world is drawn thick, and at the edge of your sight it thins.'],
    ambient: ['A branch of lapis catches your light.', 'You are not sure the walls were here a moment ago.', 'A pattern in the stone almost becomes a face.'],
  },
  {
    depth: 8, title: 'The Waters of Death', chaos: 0.78, wall: 0xd0a0c0, voidA: 0x18061a, voidB: 0x701a5a,
    intro: ['Urshanabi ferried Gilgamesh across the waters of death, which no hand may touch. The world is slow to let go here: whatever moves leaves an afterimage.'],
    ambient: ['Your last few steps hang in the air.', 'The silence has an echo.', 'You remember this corridor. You have not walked it yet.'],
  },
  {
    depth: 9, title: 'The House of Dust', chaos: 0.89, wall: 0xe0a0b0, voidA: 0x1c0610, voidB: 0x80203a,
    intro: ['Irkalla, the house of dust, where the dead eat clay and wear feathers like birds. The walls are built out of the halls themselves, and somewhere below, a smaller you is descending too.'],
    ambient: ['Dust lies on the door and the bolt.', 'You are a frame inside a frame inside a frame.', 'You hear your own footsteps, a moment late.'],
  },
  {
    depth: 10, title: 'The Abzu', chaos: 1, wall: 0x78c8d8, voidA: 0x020c18, voidB: 0x08506e,
    intro: ['You have reached the Abzu, the sweet water under Eridu. Here Enki keeps the me, the decrees that make a city a city, and the light bends toward him.'],
    ambient: ['The walls lean toward the deepest water.', 'The stone is wet underfoot, and colder the closer you go.', 'A carved sage in a fish-skin cloak watches from the wall.'],
  },
]

export const MAX_DEPTH = THEMES.length - 1

export function themeFor(depth: number): LevelTheme {
  return THEMES[Math.max(0, Math.min(MAX_DEPTH, depth))]
}

export function depthLabel(depth: number): string {
  if (WOLF) return depth === 0 ? 'Alder Street' : `Stop ${depth}`
  return depth === 0 ? 'Town' : `${depth * 50} ft`
}
