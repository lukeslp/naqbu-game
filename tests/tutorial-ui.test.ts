import { afterEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../src/game/game'
import { MONSTER_BY_ID } from '../src/game/data/monsters'
import { mountTutorialTip } from '../src/tutorialUi'

/** The invitation's actual event handlers, without a browser or a DOM dependency. */
class TipElement extends EventTarget {
  className = ''
  hidden = false
  type = ''
  textContent = ''
  dataset: Record<string, string> = {}
  attributes: Record<string, string> = {}
  children: TipElement[] = []
  append(...children: TipElement[]) { this.children.push(...children) }
  setAttribute(name: string, value: string) { this.attributes[name] = value }
}

function setup(compact = false) {
  const ui = new TipElement()
  vi.stubGlobal('document', {
    createElement: () => new TipElement(),
    body: { classList: { contains: (name: string) => compact && name === 'portrait-touch' } },
  })
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.tutorialOwner = true
  g.newGame('Learner', 'quiet-terminal-invitation')
  g.changeLevel(4, 'down')
  g.lv.monsters.length = 0
  g.events.length = 0
  const tip = mountTutorialTip(ui as unknown as HTMLElement, g, key => g.key(key))
  const aside = ui.children[0]
  const [read, skip, announcement] = aside.children
  return { g, tip, aside, read, skip, announcement }
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('the optional terminal invitation', () => {
  it.each([false, true])('waits for a safe settled moment without opening a reader (compact %s)', compact => {
    const { g, tip, aside, announcement } = setup(compact)
    const before = g.serialize()
    tip.update(false)
    expect([g.tutorialVisible, aside.hidden, g.mode]).toEqual([false, true, 'play'])
    const rat = g.spawn(MONSTER_BY_ID.get('rat')!, g.p.x + 1, g.p.y, true)
    const visibility = vi.spyOn(g, 'monsterVisible').mockReturnValue(true)
    tip.update(true)
    expect(g.tutorialVisible).toBe(false)
    visibility.mockReturnValue(false)
    tip.update(true)
    expect([g.tutorialVisible, aside.hidden, g.mode]).toEqual([true, false, 'play'])
    expect(aside.className).toBe('tutorial-tip-semantic sr-only')
    expect(announcement.attributes.role).toBe('status')
    expect(announcement.textContent).toContain('Keep a copy of this run')
    // Once offered, it stays available; a moving creature must not steal either target.
    visibility.mockReturnValue(true)
    tip.update(false)
    expect(g.tutorialVisible).toBe(true)
    g.lv.monsters.splice(g.lv.monsters.indexOf(rat), 1)
    expect(g.p).toEqual(before.p)
    expect(g.tutorial).toEqual(before.tutorial)
    expect(g.mode).toBe('play')
  })

  it.each([false, true])('opens in town with the townsfolk in view (compact %s)', compact => {
    const { g, tip } = setup(compact)
    g.changeLevel(0, 'up')
    const folk = g.lv.monsters.filter(m => m.def.flags?.includes('town'))
    if (!folk.length) g.spawn([...MONSTER_BY_ID.values()].find(d => d.flags?.includes('town') && !d.flags.includes('friendly'))!, g.p.x + 1, g.p.y, true)
    vi.spyOn(g, 'monsterVisible').mockReturnValue(true)
    g.tutorial.pending = 'backup'
    tip.update(true)
    expect(g.tutorialVisible).toBe(true)
  })

  it('keeps the semantic controls functional and mirrors their keyboard focus', () => {
    const { g, tip, read, skip, aside } = setup()
    const before = structuredClone({ p: g.p, rng: g.rng.state })
    tip.update(true)
    expect([read.dataset.key, skip.dataset.key]).toEqual(['tip:read', 'tip:skip'])
    read.dispatchEvent(new Event('focus'))
    expect(g.menuFocus).toBe('tip:read')
    read.dispatchEvent(new Event('blur'))
    expect(g.menuFocus).toBeNull()
    read.dispatchEvent(new Event('click'))
    expect([g.mode, g.lessonTopic]).toEqual(['lesson', 'backup'])
    tip.update(true)
    expect([g.tutorialVisible, aside.hidden]).toEqual([false, true])
    expect({ p: g.p, rng: g.rng.state }).toEqual(before)
  })

  it.each([false, true])('skips through the same semantic action without a turn (compact %s)', compact => {
    const { g, tip, skip, aside } = setup(compact)
    const before = structuredClone({ p: g.p, rng: g.rng.state })
    tip.update(true)
    skip.dispatchEvent(new Event('click'))
    tip.update(true)
    expect(g.meta.lessons).toContain('backup')
    expect([g.pendingTip, g.tutorialVisible, aside.hidden, g.mode]).toEqual([null, false, true, 'play'])
    expect({ p: g.p, rng: g.rng.state }).toEqual(before)
  })

  it('retains the desktop shop invitation and keeps other menus quiet', () => {
    const { g, tip } = setup()
    g.mode = 'store'
    tip.update(true)
    expect(g.tutorialVisible).toBe(true)
    g.mode = 'inv'
    tip.update(true)
    expect(g.tutorialVisible).toBe(false)
  })
})
