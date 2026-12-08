/**
 * Monster styles, one per monster id: how each creature's own letter is tinted or pulses, what it
 * leaves on the floor letters around it, and the few glyph particles it gives off. The engine that
 * draws them is ./mobstyles.ts; this file is only the data, so a new monster is one new entry.
 *
 * Every glyph used here is in CHARSET (src/core/term.ts). Floor marks avoid letters and the
 * punctuation that items use ('!', '?', ',', '~', '$', '(' ...) so a mark can't pass for loot.
 */

export type Family = 'town' | 'beast' | 'vermin' | 'demon' | 'ghost' | 'dragon' | 'construct' | 'divine'

export const FAMILIES: { id: Family; label: string }[] = [
  { id: 'town', label: 'Townsfolk' },
  { id: 'beast', label: 'Beasts' },
  { id: 'vermin', label: 'Vermin' },
  { id: 'demon', label: 'Demons and utukku' },
  { id: 'ghost', label: 'Ghosts and shades' },
  { id: 'dragon', label: 'Dragons and serpents' },
  { id: 'construct', label: 'Constructs and rock-demons' },
  { id: 'divine', label: 'Gods and named foes' },
]

/**
 * What a monster does to the floor around it.
 * Trail kinds follow where it walked: prints, slime, scorch, gravel.
 * Area kinds sit around it: frost, puddle, shadow, web, spores, heat, void, wind, chant, moss,
 * glimmer, gaze (a line toward the hero), ward (a ring), ooze.
 */
export type FloorKind =
  | 'prints' | 'slime' | 'scorch' | 'gravel'
  | 'frost' | 'puddle' | 'bearer' | 'shadow' | 'web' | 'spores' | 'heat' | 'void' | 'wind' | 'chant' | 'moss' | 'glimmer' | 'gaze' | 'ward' | 'ooze'

export const TRAIL_KINDS: FloorKind[] = ['prints', 'slime', 'scorch', 'gravel']

export interface FloorSpec {
  kind: FloorKind
  color: number
  /** Steps kept (trail kinds) or cells out from the monster (area kinds). */
  size: number
  /** Marks to draw, for the kinds that draw marks (prints and gravel alternate them). */
  glyphs?: string
}

export type Drift = 'rise' | 'fall' | 'scatter' | 'drip' | 'side' | 'inward'

export interface MoteSpec {
  glyphs: string
  color: number
  /** Particles a second at the quiet setting. */
  rate: number
  drift: Drift
  scale?: number
}

/** The named foes' own touches (see mobstyles.ts). */
export type Flourish = 'radiance' | 'wings' | 'snakes' | 'sundisc' | 'mane' | 'tail' | 'fever' | 'abzu'

export interface MobStyle {
  family: Family
  /** One plain line for the lab's status, saying what to look for. */
  note: string
  /** The letter's color leans toward `tint` by `lean` (0 to 0.45). Calm mode keeps this. */
  tint?: number
  lean?: number
  /** Brightness pulse: [cycles a second (2 at most), depth (0.3 at most)]. */
  pulse?: [number, number]
  /** Ghosts: the letter's opacity dips to this and back, never below 0.6. */
  fade?: number
  floor?: FloorSpec[]
  motes?: MoteSpec[]
  flourish?: Flourish
}

export const MOB_STYLES: Record<string, MobStyle> = {
  // ── Townsfolk: almost nothing; Eridu is calm ─────────────────────────────────────────
  tapputi: {
    family: 'town', note: 'Down from the Alchemy Shop: a violet glint, and the steam of her still rising.',
    tint: 0xd8a8ff, pulse: [0.4, 0.08],
    motes: [{ glyphs: '·', color: 0xc8b8e8, rate: 0.08, drift: 'rise', scale: 0.45 }],
  },
  smith: {
    family: 'town', note: 'A travelling forge: an orange glow, and sparks that jump and fall.',
    tint: 0xff9a50, pulse: [0.7, 0.1],
    motes: [{ glyphs: '·', color: 0xffb060, rate: 0.1, drift: 'fall', scale: 0.4 }],
  },
  tamkaru: {
    family: 'town', note: 'A caravan merchant: gold glints, and the dust of the road settling.',
    tint: 0xffd060, lean: 0.1, pulse: [0.3, 0.06],
    floor: [{ kind: 'prints', color: 0x7a6a48, size: 4, glyphs: '··' }],
    motes: [{ glyphs: '•', color: 0xffd060, rate: 0.06, drift: 'scatter', scale: 0.4 }],
  },
  grateful: {
    family: 'town', note: 'Running to you with a gift: a warm glint, and a few gold motes rising.',
    tint: 0xffe0a0, pulse: [0.9, 0.12],
    motes: [{ glyphs: '✧', color: 0xffe08a, rate: 0.5, drift: 'rise', scale: 0.5 }],
  },
  idiot: {
    family: 'town', note: 'Scuffed tracks, and now and then a star rises where he points.',
    floor: [{ kind: 'prints', color: 0x6a7a66, size: 4, glyphs: '··' }],
    motes: [{ glyphs: '✧', color: 0xd8e0ff, rate: 0.12, drift: 'rise', scale: 0.5 }],
  },
  wretch: {
    family: 'town', note: 'Gray with dust; a little falls off with each step.',
    tint: 0x8a8a80, lean: 0.2,
    floor: [{ kind: 'prints', color: 0x5e6a58, size: 3, glyphs: '·' }],
    motes: [{ glyphs: '·', color: 0x9a9a88, rate: 0.12, drift: 'fall', scale: 0.4 }],
  },
  merchant: {
    family: 'town', note: 'A glint of copper now and then.',
    tint: 0xffd890, lean: 0.12, pulse: [0.3, 0.06],
    floor: [{ kind: 'prints', color: 0x6e6a50, size: 3, glyphs: '··' }],
    motes: [{ glyphs: '•', color: 0xe0a050, rate: 0.15, drift: 'scatter', scale: 0.4 }],
  },
  dog: {
    family: 'town', note: 'Pawprints in the dust.',
    floor: [{ kind: 'prints', color: 0x7a7058, size: 5, glyphs: '∴' }],
  },

  // ── Beasts ──────────────────────────────────────────────────────────────────────────
  jackal: {
    family: 'beast', note: 'Paw tracks, and eye-shine in the dark.',
    tint: 0xffe080, lean: 0.1,
    floor: [{ kind: 'prints', color: 0x8a7a4a, size: 3, glyphs: '∴' }],
    motes: [{ glyphs: '•', color: 0xffe070, rate: 0.1, drift: 'scatter', scale: 0.35 }],
  },
  plaguehound: {
    family: 'beast', note: 'Sick gray tracks; it drips as it runs.',
    tint: 0xa0b890, lean: 0.25,
    floor: [{ kind: 'prints', color: 0x8a9a70, size: 4, glyphs: '∴' }, { kind: 'shadow', color: 0x3a4632, size: 1 }],
    motes: [{ glyphs: '·', color: 0x9ab070, rate: 0.3, drift: 'drip', scale: 0.4 }],
  },
  lahmu: {
    family: 'beast', note: 'Heavy tracks; it breathes slowly.',
    pulse: [0.35, 0.12],
    floor: [{ kind: 'prints', color: 0xa08060, size: 4, glyphs: '∷' }],
    motes: [{ glyphs: '·', color: 0xa08a70, rate: 0.12, drift: 'fall', scale: 0.4 }],
  },

  // ── Vermin ──────────────────────────────────────────────────────────────────────────
  rat: {
    family: 'vermin', note: 'Tiny tracks that fade fast.',
    floor: [{ kind: 'prints', color: 0x9a6a40, size: 3, glyphs: '·' }],
  },
  worms: {
    family: 'vermin', note: 'It writhes, and leaves a wet trail.',
    pulse: [1.1, 0.1],
    floor: [{ kind: 'slime', color: 0xc8d8d0, size: 5 }],
  },
  spider: {
    family: 'vermin', note: 'Webs where the floor meets the wall, and a silk thread behind it.',
    tint: 0xc0a0ff, lean: 0.18,
    floor: [{ kind: 'web', color: 0x8a84a0, size: 2 }, { kind: 'slime', color: 0xa8a4c0, size: 3 }],
  },
  eye: {
    family: 'vermin', note: 'Its stare lights a line of floor toward you.',
    pulse: [0.25, 0.18],
    floor: [{ kind: 'gaze', color: 0x9fd8ff, size: 7 }],
  },
  jelly: {
    family: 'vermin', note: 'It pulses slowly in a puddle of itself.',
    pulse: [0.45, 0.18],
    floor: [{ kind: 'ooze', color: 0xb0a830, size: 1 }],
    motes: [{ glyphs: '·', color: 0xe8e050, rate: 0.12, drift: 'drip', scale: 0.4 }],
  },
  shrieker: {
    family: 'vermin', note: 'Spores on the floor nearby, and a few drifting up.',
    pulse: [1.4, 0.07],
    floor: [{ kind: 'spores', color: 0xb09a40, size: 2 }],
    motes: [{ glyphs: '·', color: 0xffe080, rate: 0.25, drift: 'rise', scale: 0.35 }],
  },

  // ── Demons and utukku (and those who serve Kur) ─────────────────────────────────────
  utukku: {
    family: 'demon', note: 'Wisps of smoke come off it.',
    tint: 0x80d080, lean: 0.12,
    floor: [{ kind: 'shadow', color: 0x2a402a, size: 1 }],
    motes: [{ glyphs: '·', color: 0x80a080, rate: 0.2, drift: 'rise', scale: 0.45 }],
  },
  utukku2: {
    family: 'demon', note: 'A pool of shadow, a slow pulse of light, and smoke.',
    tint: 0x60c070, lean: 0.15, pulse: [0.6, 0.1],
    floor: [{ kind: 'shadow', color: 0x24402a, size: 2 }],
    motes: [{ glyphs: '·', color: 0x70a070, rate: 0.25, drift: 'rise', scale: 0.5 }],
  },
  gallu1: {
    family: 'demon', note: 'Small cloven tracks; it twitches as it jeers.',
    pulse: [0.9, 0.08],
    floor: [{ kind: 'prints', color: 0x9a9060, size: 3, glyphs: '∵' }],
  },
  gallu2: {
    family: 'demon', note: 'Cloven tracks and a rising stench.',
    tint: 0x9ab060, lean: 0.1,
    floor: [{ kind: 'prints', color: 0x8a9a50, size: 4, glyphs: '∵' }],
    motes: [{ glyphs: '·', color: 0x8a9a50, rate: 0.3, drift: 'rise', scale: 0.4 }],
  },
  gallu3: {
    family: 'demon', note: 'Dark and armored; light glints off the iron.',
    tint: 0x9090c0, lean: 0.15,
    floor: [{ kind: 'shadow', color: 0x26263c, size: 1 }, { kind: 'prints', color: 0x50506a, size: 3, glyphs: '∵' }],
    motes: [{ glyphs: '•', color: 0xc0c8e0, rate: 0.12, drift: 'scatter', scale: 0.35 }],
  },
  gallu4: {
    family: 'demon', note: 'Shields up: small iron squares on the side that faces you.',
    tint: 0xb0c0b0, lean: 0.12,
    floor: [{ kind: 'ward', color: 0x8a9aa0, size: 1 }, { kind: 'prints', color: 0x8a9a8a, size: 3, glyphs: '∷' }],
  },
  cultist: {
    family: 'demon', note: 'A faint ring of marks turns around it while it chants.',
    tint: 0xb0a0ff, lean: 0.12,
    floor: [{ kind: 'chant', color: 0x7a6aa8, size: 2 }],
    motes: [{ glyphs: '·', color: 0xa090e0, rate: 0.12, drift: 'rise', scale: 0.4 }],
  },
  kurpriest: {
    family: 'demon', note: 'Shadow pools at its feet; a wider ring of marks turns slowly.',
    tint: 0xd090ff, lean: 0.15, pulse: [0.4, 0.14],
    floor: [{ kind: 'shadow', color: 0x382450, size: 2 }, { kind: 'chant', color: 0x9a60d0, size: 3 }],
    motes: [{ glyphs: '✧', color: 0xc080ff, rate: 0.1, drift: 'rise', scale: 0.45 }],
  },
  illusionist: {
    family: 'demon', note: 'Glints that are not quite there wink on the floor around it.',
    tint: 0xf0c0ff, lean: 0.12,
    floor: [{ kind: 'glimmer', color: 0xd0a0ff, size: 3 }],
    motes: [{ glyphs: '◇', color: 0xe0b0ff, rate: 0.12, drift: 'scatter', scale: 0.4 }],
  },

  // ── Ghosts and shades ───────────────────────────────────────────────────────────────
  zombie: {
    family: 'ghost', note: 'Drag marks behind it, and a few flies.',
    tint: 0x90a080, lean: 0.15,
    floor: [{ kind: 'slime', color: 0x6a7058, size: 5 }],
    motes: [{ glyphs: '·', color: 0x4a4a3a, rate: 0.2, drift: 'scatter', scale: 0.35 }],
  },
  lilu: {
    family: 'ghost', note: 'Half there: it fades, and a pale wind follows it.',
    fade: 0.65,
    floor: [{ kind: 'wind', color: 0xc8c8f0, size: 2 }],
    motes: [{ glyphs: '·', color: 0xe0e0ff, rate: 0.2, drift: 'side', scale: 0.4 }],
  },
  edimmu: {
    family: 'ghost', note: 'The floor near it frosts over, cold as a grave.',
    fade: 0.7, tint: 0xb0d0a0, lean: 0.1,
    floor: [{ kind: 'frost', color: 0x9ab0a0, size: 1 }],
    motes: [{ glyphs: '·', color: 0x8a9a80, rate: 0.12, drift: 'fall', scale: 0.4 }],
  },
  zaqiqu: {
    family: 'ghost', note: 'The floor sinks toward it, and dream bubbles rise.',
    fade: 0.72, pulse: [0.3, 0.12],
    floor: [{ kind: 'void', color: 0x7a3070, size: 2 }],
    motes: [{ glyphs: '◌', color: 0xff9ae0, rate: 0.1, drift: 'rise', scale: 0.45 }],
  },
  etemmu: {
    family: 'ghost', note: 'A wider frost, and rime falling from it.',
    fade: 0.65, tint: 0xd0e0ff, lean: 0.1,
    floor: [{ kind: 'frost', color: 0xa0c0f0, size: 2 }],
    motes: [{ glyphs: '✧', color: 0xd0e0ff, rate: 0.12, drift: 'fall', scale: 0.35 }],
  },
  gidim: {
    family: 'ghost', note: 'Deep shadow, and dark steps that follow a moment behind.',
    fade: 0.6,
    floor: [{ kind: 'shadow', color: 0x2a1a40, size: 3 }, { kind: 'prints', color: 0x4a3070, size: 3, glyphs: '░' }],
  },
  maw: {
    family: 'ghost', note: 'The floor sinks into it; motes are drawn in.',
    pulse: [0.5, 0.22],
    floor: [{ kind: 'void', color: 0x80306a, size: 3 }],
    motes: [{ glyphs: '·', color: 0xff80d0, rate: 0.35, drift: 'inward', scale: 0.4 }],
  },

  // ── Dragons and serpents ────────────────────────────────────────────────────────────
  bashmu: {
    family: 'dragon', note: 'The horned serpent leaves a glistening trail of venom.',
    tint: 0x9ad860, lean: 0.12, pulse: [0.7, 0.1],
    floor: [{ kind: 'slime', color: 0x4a7a2a, size: 4 }],
    motes: [{ glyphs: '·', color: 0xa8e070, rate: 0.2, drift: 'rise', scale: 0.4 }],
  },
  serpent: {
    family: 'dragon', note: 'Pale and quick; old skins it has shed drift off behind it.',
    tint: 0xe8e8a8, lean: 0.14, pulse: [0.9, 0.08],
    floor: [{ kind: 'slime', color: 0x6a6a40, size: 3 }],
    motes: [{ glyphs: '~', color: 0xb8b890, rate: 0.18, drift: 'side', scale: 0.45 }],
  },
  mushhushshu: {
    family: 'dragon', note: 'A scorched trail, embers, and a serpent tail of its last steps.',
    tint: 0xff8040, lean: 0.12,
    floor: [{ kind: 'scorch', color: 0xa03a20, size: 4 }],
    motes: [{ glyphs: '·', color: 0xff8a3a, rate: 0.35, drift: 'rise', scale: 0.4 }],
    flourish: 'tail',
  },

  // ── Constructs and rock-demons ──────────────────────────────────────────────────────
  claygiant: {
    family: 'construct', note: 'Clay crumbs fall from it and mark its trail.',
    floor: [{ kind: 'gravel', color: 0xa07a50, size: 4, glyphs: '⁘∴' }],
    motes: [{ glyphs: '·', color: 0x8a9a6a, rate: 0.15, drift: 'fall', scale: 0.4 }],
  },
  basaltgiant: {
    family: 'construct', note: 'Gravel around its feet; grit drifts off it.',
    tint: 0xc0c0b0, lean: 0.1,
    floor: [{ kind: 'gravel', color: 0xa8a8a0, size: 3, glyphs: '⁙⁘' }],
    motes: [{ glyphs: '·', color: 0xa8a898, rate: 0.12, drift: 'fall', scale: 0.35 }],
  },
  asakku: {
    family: 'construct', note: 'Huge and silent: it barely glows, and leaves rubble.',
    pulse: [0.25, 0.12],
    floor: [{ kind: 'gravel', color: 0x7a8ab0, size: 4, glyphs: '∴⁙' }, { kind: 'shadow', color: 0x1e2a40, size: 1 }],
  },
  vortex: {
    family: 'construct', note: 'Heat shimmer, scorch marks and sparks.',
    pulse: [1.4, 0.14],
    floor: [{ kind: 'scorch', color: 0x8a3010, size: 3 }, { kind: 'heat', color: 0xff9040, size: 2 }],
    motes: [{ glyphs: '·', color: 0xffa040, rate: 0.3, drift: 'scatter', scale: 0.4 }],
  },

  // ── Gods and named foes ─────────────────────────────────────────────────────────────
  kusarikku: {
    family: 'divine', note: 'Kusarikku carries the sun disc of Šamaš above his horns, and leaves hoofprints.',
    tint: 0xffe8a0, lean: 0.1,
    floor: [{ kind: 'prints', color: 0x9a8a50, size: 4, glyphs: '∵' }],
    flourish: 'sundisc',
  },
  urmahlullu: {
    family: 'divine', note: 'A golden mane: a soft halo around Urmahlullu that swells with his breath.',
    tint: 0xffd890, lean: 0.1,
    floor: [{ kind: 'prints', color: 0x9a8040, size: 4, glyphs: '∴' }],
    flourish: 'mane',
  },
  humbaba: {
    family: 'divine', note: 'The seven radiances of Humbaba turn around him; cedar needles fall.',
    tint: 0xffd070, lean: 0.12, pulse: [0.3, 0.1],
    floor: [{ kind: 'moss', color: 0x4a7a3a, size: 2 }],
    motes: [{ glyphs: '▲', color: 0x5a8a40, rate: 0.15, drift: 'fall', scale: 0.3 }],
    flourish: 'radiance',
  },
  lamashtu: {
    family: 'divine', note: 'Lamashtu holds a serpent in each hand; stolen coins drift toward her.',
    tint: 0x9aff9a, lean: 0.12,
    floor: [{ kind: 'shadow', color: 0x24402a, size: 1 }],
    motes: [{ glyphs: '•', color: 0xe0b040, rate: 0.15, drift: 'inward', scale: 0.35 }],
    flourish: 'snakes',
  },
  pazuzu: {
    family: 'divine', note: 'Four wings at his corners, and a hot wind blowing west.',
    tint: 0xffb070, lean: 0.12,
    floor: [{ kind: 'wind', color: 0xc09060, size: 4 }],
    motes: [{ glyphs: '·', color: 0xd0a070, rate: 0.35, drift: 'side', scale: 0.4 }],
    flourish: 'wings',
  },
  nergal: {
    family: 'divine', note: 'Fever heat around Nergal, and a slow sick wave rolling out.',
    tint: 0xffa040, lean: 0.12, pulse: [0.5, 0.12],
    floor: [{ kind: 'heat', color: 0xd08030, size: 2 }],
    motes: [{ glyphs: '·', color: 0x9a9a40, rate: 0.25, drift: 'scatter', scale: 0.35 }],
    flourish: 'fever',
  },
  enki: {
    family: 'divine', note: 'Enki as the water-bearer: a crown above him, a stream falling from each shoulder into a still pool at his feet, and the me (his divine powers) rising like tablets.',
    tint: 0xa0f0ff, lean: 0.12, pulse: [0.3, 0.1],
    floor: [{ kind: 'bearer', color: 0x6cc5dd, size: 2 }],
    motes: [{ glyphs: '◇', color: 0xf0d080, rate: 0.12, drift: 'rise', scale: 0.4 }],
    flourish: 'abzu',
  },
  'enki-image': {
    family: 'divine', note: 'An image of Enki: water held in his shape, paler and quieter than the god, dripping where it stands.',
    tint: 0x80d8ec, lean: 0.06, pulse: [0.2, 0.08],
    floor: [{ kind: 'puddle', color: 0x1e6a82, size: 1 }],
    motes: [{ glyphs: '·', color: 0x80d8ec, rate: 0.1, drift: 'scatter', scale: 0.3 }],
  },
}
