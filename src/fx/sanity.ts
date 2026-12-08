/**
 * Selfawarewolf's episodes, after Eternal Darkness: Sanity's Requiem (GameCube, 2002), whose
 * "sanity effects" made the game itself seem to break: a save being deleted, the sound going off,
 * the picture turning over, bugs crawling on the screen, walls that bleed, a death that did not
 * happen, a "to be continued" card. Here they come at the ends of the mood (level 1 or 5), more
 * often out of medication, now and then and never back to back.
 *
 * None of them changes the game: no save is touched, the sound and the controls keep working,
 * and the passing lines are the only trace (one each). Calm visuals or a reduced-motion setting
 * stop them all. Screen readers hear a plain note that the screen played a trick, and the fake
 * dialogs themselves are hidden from them.
 */
import type { Game } from '../game/game'
import type { TerminalScene } from '../render/scene'
import type { CellFx, FxLayer } from '../anim/layer'
import { COLS, F } from '../core/term'

export const SANITY = {
  /** Seconds at an extreme before the first episode, and between episodes (on meds; off them, the second pair). */
  first: [18, 40] as const,
  between: [55, 120] as const,
  offMeds: [30, 70] as const,
}

export type Episode = 'save' | 'sound' | 'signal' | 'power' | 'flip' | 'bugs' | 'bleed' | 'death' | 'continued' | 'whisper'
export const EPISODES: Episode[] = ['save', 'sound', 'signal', 'power', 'flip', 'bugs', 'bleed', 'death', 'continued', 'whisper']

/** Lines the screen says that are not true, by end: low, high. */
const WHISPERS: Record<'low' | 'high', string[]> = {
  low: ['You hear her say your name, very far off.', 'Someone in the next room says, "Let him go."', 'Your phone buzzes. Nothing there.', 'You are not here. You were never here.'],
  high: ["She's right behind you.", 'HE IS LAUGHING. You can hear him.', 'Everyone on this floor knows your name.', 'The walls are cheering for you.'],
}

export interface SanityHost {
  game: Game
  scene: TerminalScene
  fx: FxLayer
  /** The page's own layer for overlays (#ui). */
  ui: HTMLElement
  canvas: HTMLCanvasElement
  /** Calm visuals or reduced motion: no episodes at all. */
  quiet: () => boolean
  now: () => number
}

/** Walls bleed: red runs down the wall letters on the map for a few seconds, then dries away. */
export function bleedFx(seed = 1): CellFx {
  let snapped = false
  return {
    region: 'unreal',
    snap: () => (snapped = true),
    draw(term, t, calm) {
      if (calm || snapped || t > 6) return false
      const fade = t < 1 ? t : t > 4.5 ? Math.max(0, (6 - t) / 1.5) : 1
      for (let i = 0; i < term.glyph.length; i++) {
        if (!(term.flags[i] & F.MAP) || term.layer[i] !== 1) continue
        const x = i % COLS
        const y = Math.floor(i / COLS)
        // Each column runs at its own pace, top down.
        const h = Math.sin(x * 12.9898 + seed) * 43758.5453
        const run = (h - Math.floor(h)) * 0.8 + 0.2
        const reach = (t * run * 6) % 30
        if (y > reach + 2) continue
        const k = 0.7 * fade * Math.max(0, 1 - (reach - y) / 14)
        term.color[i * 3] = term.color[i * 3] * (1 - k) + 0.75 * k
        term.color[i * 3 + 1] = term.color[i * 3 + 1] * (1 - k) + 0.05 * k
        term.color[i * 3 + 2] = term.color[i * 3 + 2] * (1 - k) + 0.06 * k
      }
      return true
    },
  }
}

export function createSanity(host: SanityHost) {
  const { game, scene, ui, canvas } = host
  let next = -1
  let wasExtreme = false
  let last: Episode | null = null
  const said = document.createElement('div')
  said.className = 'sr-only'
  said.setAttribute('aria-live', 'polite')
  ui.append(said)
  const tell = (s: string) => {
    said.textContent = ''
    window.setTimeout(() => (said.textContent = s), 50)
  }

  /** A fake piece of the browser or the console, laid over the screen, gone after `ms`. */
  const overlay = (html: string, css: string, ms: number, then?: (el: HTMLElement) => void) => {
    const el = document.createElement('div')
    el.setAttribute('aria-hidden', 'true')
    el.style.cssText = `position:fixed;z-index:30;pointer-events:none;font:15px/1.4 system-ui,sans-serif;${css}`
    el.innerHTML = html
    ui.append(el)
    then?.(el)
    window.setTimeout(() => el.remove(), ms)
    return el
  }

  const play = (e: Episode) => {
    const lv = game.moodLv()
    const end = lv <= 2 ? 'low' : 'high'
    tell('The screen plays a trick on you.')
    switch (e) {
      case 'save': {
        // Eternal Darkness's best-known one: the save is being deleted. It is not.
        overlay(
          '<b style="display:block;margin-bottom:6px">Save data</b><span class="t">The save file is corrupted. Deleting…</span><div style="margin-top:10px;height:6px;background:#333"><i style="display:block;height:100%;width:0;background:#c33;transition:width 2.4s linear"></i></div>',
          'left:50%;top:40%;transform:translate(-50%,-50%);width:min(360px,86vw);padding:16px 18px;background:#1b1b1f;color:#eee;border:1px solid #555;border-radius:6px;box-shadow:0 8px 40px #000',
          5200,
          el => {
            const bar = el.querySelector('i') as HTMLElement
            requestAnimationFrame(() => (bar.style.width = '100%'))
            window.setTimeout(() => ((el.querySelector('.t') as HTMLElement).textContent = 'Deleted.'), 2600)
            window.setTimeout(() => {
              ;(el.querySelector('.t') as HTMLElement).textContent = "…no. It's all still there. It was never gone."
              bar.style.background = '#3a6'
            }, 3800)
          },
        )
        break
      }
      case 'sound':
        overlay('<span style="font-size:22px;vertical-align:-3px">◁ ×</span>&nbsp; Sound off', 'right:18px;top:18px;padding:8px 14px;background:rgba(0,0,0,.75);color:#ddd;border-radius:6px', 3800)
        break
      case 'signal':
        overlay('Connection lost. Reconnecting…', 'left:0;right:0;top:0;padding:8px;text-align:center;background:#7a1c1c;color:#fff', 3600)
        break
      case 'power':
        scene.powerCycle()
        break
      case 'flip':
        // The picture turns over, and back.
        canvas.style.transition = 'transform .45s ease'
        canvas.style.transform = 'rotate(180deg)'
        window.setTimeout(() => (canvas.style.transform = ''), 2600)
        window.setTimeout(() => (canvas.style.transition = ''), 3200)
        break
      case 'bugs': {
        // Bugs on the glass, crawling across the picture.
        for (let n = 0; n < 26; n++) {
          const fromLeft = Math.random() < 0.5
          scene.particle(fromLeft ? 14 : 79, 3 + Math.random() * 24, {
            glyph: Math.random() < 0.5 ? '*' : '%', color: 0x7a5a32, life: 5 + Math.random() * 3, delay: Math.random() * 1.5,
            vx: (fromLeft ? 1 : -1) * (8 + Math.random() * 7), vy: (Math.random() - 0.5) * 3, z: 3, scale: 0.7, spin: (Math.random() - 0.5) * 3,
          })
        }
        break
      }
      case 'bleed':
        host.fx.play(bleedFx(Math.random() * 100), host.now())
        break
      case 'death':
        game.say('You die.', 0xff5050)
        window.setTimeout(() => {
          game.say(lv <= 2 ? '…No. You are still here. You always are.' : '…HA. Not today.', 0x9a9aa8)
        }, 2200)
        break
      case 'continued':
        overlay(
          '<div style="font:700 28px/1.1 Georgia,serif;letter-spacing:.08em">TO BE CONTINUED</div><div style="margin-top:8px;opacity:.75">in Selfawarewolf II</div>',
          'inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#000;color:#eee;text-align:center',
          2600,
        )
        break
      case 'whisper': {
        const list = WHISPERS[end]
        game.styled(list[Math.floor(Math.random() * list.length)], end === 'low' ? 0xa8a8c8 : 0xff8a6a, end === 'low' ? 'Whisper' : 'Shout')
        break
      }
    }
  }

  return {
    /** Each frame: at an end of the mood, now and then, one episode (never the same twice running). */
    tick(now: number, lv: number) {
      const extreme = game.mode === 'play' && game.depth > 0 && (lv === 1 || lv === 5)
      if (!extreme || host.quiet()) {
        wasExtreme = false
        next = -1
        return
      }
      const offMeds = game.p.food <= 300
      if (!wasExtreme) {
        wasExtreme = true
        next = now + 1000 * (SANITY.first[0] + Math.random() * (SANITY.first[1] - SANITY.first[0]))
      }
      if (next < 0 || now < next) return
      const gap = offMeds ? SANITY.offMeds : SANITY.between
      next = now + 1000 * (gap[0] + Math.random() * (gap[1] - gap[0]))
      const choices = EPISODES.filter(e => e !== last)
      last = choices[Math.floor(Math.random() * choices.length)]
      play(last)
    },
    /** For the lab and tests: play one now. */
    play,
  }
}
