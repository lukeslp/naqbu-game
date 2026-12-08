/**
 * The spellbook: every map spell, in the order the lab lists them. The spells live in
 * spells-*.ts and share the kit in spells.ts.
 */
import { type SpellInfo, ringFx, swirlFx } from './spells'
import { DARK_SPELLS } from './spells-dark'
import { bloomFx, DIVINE_SPELLS } from './spells-divine'
import { ELEMENT_SPELLS } from './spells-elements'

export const SPELLBOOK: SpellInfo[] = [
  { label: 'Banishing (ring)', note: 'Banishing the Utukku: a ring sweeps out through the floor and walls.', make: ringFx },
  { label: 'Namburbi (swirl)', note: 'Namburbi, the undoing: the letters around the target twist and unwind.', make: swirlFx },
  { label: 'New friend', note: 'A few flowers open around a dog making a new friend.', make: o => bloomFx({ ...o, radius: 3, seconds: 1 }), aim: 'spot' },
  ...ELEMENT_SPELLS,
  ...DIVINE_SPELLS,
  ...DARK_SPELLS,
]
