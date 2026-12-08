/**
 * The page's first import: lays the build's game pack over the engine's data before anything reads
 * it. Naqbu (the default) has none, and the other game's text folds out of its build.
 */
import { WOLF } from '../pack'
import { applyWolf } from './wolf'

if (WOLF) applyWolf()
