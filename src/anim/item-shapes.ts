/**
 * One turning object for each kind of item, used for that kind only: every sword shows the blade,
 * every bow the bow, every robe the robe, and so on. Shown when an upgrade goes on, and in the lab.
 */
import type { ItemDef } from '../game/data/items'
import type { ShapeId } from './shapes-core'

export function itemShape(def: ItemDef): ShapeId | null {
  switch (def.kind) {
    case 'weapon':
      // By Moria's letters: \ hafted (the mace), / polearms (axe, spear), | blades.
      if (def.glyph === '\\') return 'sarur'
      if (def.glyph === '/') return def.name.endsWith('axe') ? 'axe' : 'spear'
      if (def.id === 'dagger') return 'dagger'
      if (def.id === 'cutlass') return 'khopesh'
      return 'blade'
    case 'launcher':
      return def.ammo === 'arrow' ? 'bow' : def.ammo === 'bolt' ? 'crossbow' : 'sling'
    case 'armor':
      // Each kind as itself: a robe, leather (studded or not), scales, rings of mail, or plate.
      if (def.id === 'robe') return 'robe'
      if (def.id === 'softstudded' || def.id === 'studded') return 'studded'
      if (def.id === 'softleather' || def.id === 'hardleather') return 'jerkin'
      if (def.id === 'plate') return 'breastplate'
      if (def.glyph === '[' && /mail/i.test(def.name)) return 'hauberk'
      return 'cuirass'
    case 'light':
      return def.id === 'torch' ? 'torch' : def.id === 'nurustone' ? 'gem' : 'lamp'
    case 'wand':
      return 'wand'
    case 'potion':
      return 'flask'
    case 'scroll':
      return 'scroll'
    case 'ammo':
      return def.ammo === 'shot' ? null : 'quiver'
    default:
      return null
  }
}
