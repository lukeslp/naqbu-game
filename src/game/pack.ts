/**
 * Which game this build is. The default is Naqbu; `VITE_GAME=wolf` builds Selfawarewolf, the same
 * engine with its own pack (src/game/packs/wolf). The constant folds at build time, so a Naqbu build
 * carries none of the other game.
 */
export type GameId = 'naqbu' | 'wolf'
export const GAME: GameId = import.meta.env.VITE_GAME === 'wolf' ? 'wolf' : 'naqbu'
/** True in the Selfawarewolf build. */
export const WOLF = GAME === 'wolf'
