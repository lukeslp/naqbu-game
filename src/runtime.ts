/**
 * What the game and the effects lab share: the terminal font, its glyph atlas and the Three.js
 * scene, and the on-screen half of each game event (sparks, bursts, the level arrival). Sound,
 * saving and announcements stay with the page that owns them.
 */
import { themeFor } from './game/data/levels'
import type { Game } from './game/game'
import type { GameEvent } from './game/types'
import { buildAtlas, loadTerminalFont, type Atlas } from './render/atlas'
import { TerminalScene, type SceneBackground } from './render/scene'
import type { FlashBudget } from './render/flash'
import { PlainScene } from './render/plainScene'

/** Loads the font and builds the scene, or returns null when WebGL2 is unavailable. */
export async function createTerminal(canvas: HTMLCanvasElement, options: { flashes?: FlashBudget; inputRoot?: HTMLElement; background?: (atlas: Atlas) => SceneBackground } = {}): Promise<{ scene: TerminalScene; atlas: Atlas; canvas: HTMLCanvasElement } | null> {
  const family = await loadTerminalFont()
  await document.fonts.ready
  const atlas = buildAtlas(family)
  // The 3D terminal, unless the page asks for the plain one (?renderer=plain) or WebGL2 fails.
  if (new URLSearchParams(location.search).get('renderer') !== 'plain') {
    let background: SceneBackground | undefined
    try {
      background = options.background?.(atlas)
      return { scene: new TerminalScene(canvas, atlas, options.flashes, options.inputRoot, background), atlas, canvas }
    } catch { background?.dispose(); /* falls back to the plain terminal below */ }
  }
  // A canvas that has given out a WebGL context will not give a 2D one: start the plain terminal
  // on a fresh copy of it.
  let plainCanvas = canvas
  if (canvas.getContext('2d') === null) {
    plainCanvas = canvas.cloneNode(false) as HTMLCanvasElement
    canvas.replaceWith(plainCanvas)
  }
  try {
    // The game uses only what both terminals have (render/plainScene.ts lists the plain one's).
    return { scene: new PlainScene(plainCanvas, atlas, family) as unknown as TerminalScene, atlas, canvas: plainCanvas }
  } catch {
    return null
  }
}

/** The visual side of one game event. */
export function sceneEvent(scene: TerminalScene, game: Game, e: GameEvent): void {
  switch (e.t) {
    case 'hit': scene.hitSpark(game.cellX(e.x), game.cellY(e.y), e.color, e.crit); break
    case 'kill':
      scene.burst(game.cellX(e.x), game.cellY(e.y), e.glyph, e.color, e.big ? 70 : 24, e.big ? 1.6 : 0.9, e.big)
      // The kill that wins the game leaves the flash to the victory: both at once would spend the
      // flash budget (two a second) before the victory's own flash could start.
      if (e.big && game.mode !== 'won') {
        scene.glitchPulse(0.8)
        scene.flashPulse(0.3)
      }
      break
    case 'hurt': scene.hurtPulse(e.amount); break
    case 'level':
      // Going down or recalled, the host morphs the new level in instead; see main.ts.
      if (e.via !== 'down' && e.via !== 'recall') scene.levelTransition()
      scene.setTheme(themeFor(e.depth))
      break
    case 'bolt': scene.bolt(e.path.map(([x, y]) => [game.cellX(x), game.cellY(y)]), e.color); break
    case 'boss':
      scene.glitchPulse(1.4)
      scene.flashPulse(0.5)
      break
    case 'die':
      scene.glitchPulse(1.5)
      scene.hurtPulse(1)
      break
    case 'win':
      // The screen rises into the victory (main.ts morphs it); a flash marks the moment.
      scene.flashPulse(0.6)
      scene.setTheme(themeFor(0))
      break
  }
}
