import { COLS, ROWS } from '../core/term'
import type { Game } from './game'
import { idx } from './mapgen'

/** Which terminal cells the hero can see right now (1): the light Dumuzi's dream's walls stand in. */
export function litMask(g: Game, out: Uint8Array): Uint8Array {
  out.fill(0)
  const lv = g.lv
  if (!lv || g.visible.length !== lv.w * lv.h) return out
  for (let y = 0; y < lv.h; y++) {
    for (let x = 0; x < lv.w; x++) {
      if (!g.visible[idx(lv, x, y)]) continue
      const cx = g.cellX(x)
      const cy = g.cellY(y)
      if (cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS) out[cy * COLS + cx] = 1
    }
  }
  return out
}
