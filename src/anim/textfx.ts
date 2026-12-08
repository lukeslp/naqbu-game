/**
 * Every text style for the message line, in the order the lab lists them. The styles live in
 * textfx-*.ts and share the kit in textfx-kit.ts.
 */
import { CLAY_STYLES } from './textfx-clay'
import type { TextStyleInfo } from './textfx-kit'
import { TYPE_STYLES } from './textfx-type'
import { VOICE_STYLES } from './textfx-voice'

export const TEXT_STYLES: TextStyleInfo[] = [...CLAY_STYLES, ...TYPE_STYLES, ...VOICE_STYLES]

/** The styles by label, as the game names them (Game.styled). */
export const TEXT_STYLE_BY_LABEL: ReadonlyMap<string, TextStyleInfo> = new Map(TEXT_STYLES.map(s => [s.label, s]))
