/**
 * Every procedural frame generator: each src/anim/framegen-*.ts exports `GENS`, and this picks
 * them all up, so a new batch of generators is one new file.
 */
import type { FrameGen } from './framegen'

const files = import.meta.glob<{ GENS: FrameGen[] }>('./framegen-*.ts', { eager: true })

export const GENERATORS: FrameGen[] = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b))
  .flatMap(([, m]) => m.GENS ?? [])
