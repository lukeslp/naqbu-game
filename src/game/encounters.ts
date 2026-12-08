import { WOLF } from './pack'
import { WOLF_ENCOUNTERS } from './packs/wolf/neighborhood'

/** People and things to approach, kept outside combat and its rewards. */
export interface EncounterSpot { id: string; x: number; y: number }
export interface EncounterChoice {
  label: string
  reply: string[]
  fact?: string
  afterDepth?: number
}
export interface EncounterDef {
  name: string
  glyph: string
  color: number
  scene: string
  choices: EncounterChoice[]
}

export function encounterDef(id: string): EncounterDef | undefined {
  return WOLF ? WOLF_ENCOUNTERS[id] : undefined
}
