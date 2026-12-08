import { describe, expect, it, vi } from 'vitest'
import { CHARSET, Term } from '../src/core/term'
import { Game, INV_X } from '../src/game/game'
import { idx } from '../src/game/mapgen'
import { T } from '../src/game/types'
import { drawGame } from '../src/game/view'

function quiet(): Game {
  const g = new Game({ deaths: 0, wins: 0, lastName: '' })
  g.newGame('Packing', 'pack-actions', { inherit: false })
  g.changeLevel(1, 'down')
  g.lv.monsters = []
  g.lv.items = []
  g.p.x = 10
  g.p.y = 10
  for (let dx = -1; dx < 20; dx++) g.lv.tiles[idx(g.lv, g.p.x + dx, g.p.y)] = T.FLOOR
  g.updateFov()
  g.events = []
  return g
}

function phone(g: Game): Term {
  const term = new Term()
  drawGame(term, g, 0, true)
  return term
}

describe('Equip and Aim once', () => {
  it.each([['sling', 'ironshot'], ['longbow', 'arrow'], ['lightxbow', 'bolt']])('aims a carried %s with its matching ammunition and keeps the equipped wand', (id, ammoId) => {
    const g = quiet()
    const equipped = g.p.ranged = g.makeItem('wmissile')
    const charges = equipped.charges
    const launcher = g.makeItem(id)
    const ammo = g.makeItem(ammoId, 3)
    const otherAmmo = g.makeItem(ammoId === 'arrow' ? 'ironshot' : 'arrow', 7)
    g.p.inv = [launcher, ammo, otherAmmo]
    const turns = g.p.turns
    g.openInv('view')
    g.packCommand(launcher, 'aim')
    expect(g.mode).toBe('dir')
    expect(g.pendingShot).toBe(launcher)
    expect(g.p.ranged).toBe(equipped)
    expect(g.p.turns).toBe(turns)
    g.key('ArrowRight')
    expect(g.mode).toBe('play')
    expect(g.p.ranged).toBe(equipped)
    expect(g.p.inv).toContain(launcher)
    expect([ammo.qty, otherAmmo.qty, equipped.charges]).toEqual([2, 7, charges])
    expect(g.p.turns).toBe(turns + 1)
    expect(g.pendingShot).toBeNull()
  })

  it('spends the carried wand’s last charge without replacing the equipped launcher', () => {
    const g = quiet()
    const equipped = g.p.ranged
    const wand = g.makeItem('wmissile')
    wand.charges = 1
    g.p.inv.push(wand)
    const turns = g.p.turns
    g.openInv('view')
    g.packCommand(wand, 'aim')
    expect(g.pendingWand).toBe(wand)
    expect(g.p.turns).toBe(turns)
    g.key('ArrowRight')
    expect(g.p.ranged).toBe(equipped)
    expect(g.p.inv).not.toContain(wand)
    expect(g.p.turns).toBe(turns + 1)
  })

  it.each(['sling', 'wmissile'])('cancels one-off %s aiming without a turn, ammunition or equipment change', id => {
    const g = quiet()
    const item = g.makeItem(id)
    g.p.inv.push(item)
    const before = JSON.stringify(g.serialize().p)
    g.openInv('view')
    g.packCommand(item, 'aim')
    expect(g.mode).toBe('dir')
    g.key('Escape')
    expect(g.mode).toBe('play')
    expect(g.pendingShot).toBeNull()
    expect(g.pendingWand).toBeNull()
    expect(JSON.stringify(g.serialize().p)).toBe(before)
  })

  it.each(['longbow', 'wmissile'])('keeps an unusable %s in its open details without spending a turn', id => {
    const g = quiet()
    const item = g.makeItem(id)
    if (item.kind === 'wand') item.charges = 0
    g.p.inv = [item, g.makeItem('ironshot', 8)]
    const equipped = g.p.ranged
    const turns = g.p.turns
    g.openInv('view')
    g.key(g.invLetter(item))
    expect(g.mode).toBe('info')
    g.key('a')
    expect(g.mode).toBe('info')
    expect(g.infoItem).toBe(item)
    expect(g.p.ranged).toBe(equipped)
    expect(g.p.turns).toBe(turns)
    expect(g.pendingShot).toBeNull()
    expect(g.pendingWand).toBeNull()
    expect(g.msgs.at(-1)?.text).toMatch(/no arrows|no charges/)
  })

  it.each(['longbow', 'wmissile'])('equips %s in one turn, returning the former ranged weapon to the pack', id => {
    const g = quiet()
    const item = g.makeItem(id)
    g.p.inv.push(item)
    const equipped = g.p.ranged
    const turns = g.p.turns
    const charges = item.charges
    g.openInv('view')
    g.key(g.invLetter(item))
    g.key('e')
    expect(g.mode).toBe('play')
    expect(g.p.ranged).toBe(item)
    expect(g.p.inv).not.toContain(item)
    expect(g.p.inv).toContain(equipped)
    expect(g.p.turns).toBe(turns + 1)
    expect(item.charges).toBe(charges)
  })

  it('gives desktop ranged items bounded clickable Equip, Aim once and Drop actions', () => {
    const g = quiet()
    const bow = g.makeItem('longbow')
    g.p.inv = [bow, g.makeItem('arrow', 3)]
    g.openInv('view')
    g.invTab = 'gear'
    const row = g.invLayout().first
    g.click(INV_X + 2, row)
    expect(g.mode).toBe('info')
    const term = new Term()
    drawGame(term, g, 0)
    const text = Array.from(term.glyph, n => CHARSET[n] ?? ' ').join('')
    expect(text).toContain('e) Equip   a) Aim once   d) Drop')
    const aim = g.infoTaps.find(tap => tap.key === 'a')!
    expect(aim.x1).toBeLessThanOrEqual(78)
    g.click(aim.x0, aim.row)
    expect(g.mode).toBe('dir')
    expect(g.pendingShot).toBe(bow)
  })
})

describe('dropping several items from one list', () => {
  it('keeps the Drop list open through separate items and an empty pack, spending a turn each', () => {
    const g = quiet()
    const first = g.makeItem('dagger'), second = g.makeItem('torch')
    g.p.inv = [first, second]
    const turns = g.p.turns
    g.openInv('drop')
    for (const item of [first, second]) {
      g.key(g.invLetter(item))
      expect(g.mode).toBe('inv')
      expect(g.invPurpose).toBe('drop')
      expect(g.lv.items).toContain(item)
    }
    expect(g.p.inv).toEqual([])
    expect(g.p.turns).toBe(turns + 2)
    g.key('Escape')
    expect(g.mode).toBe('play')
  })

  it('keeps a remaining stack chosen, then clears its selection instead of choosing the next letter', () => {
    const g = quiet()
    const stack = g.makeItem('clw', 3), next = g.makeItem('ration')
    g.p.inv = [stack, next]
    g.openInv('view')
    const turns = g.p.turns
    for (let n = 2; n >= 0; n--) {
      g.packCommand(stack, 'drop')
      expect(g.mode).toBe('inv')
      expect(g.invTab).toBe('consumables')
      expect(g.packChoice).toBe(n ? g.invLetter(stack) : null)
      expect(g.p.inv.includes(stack)).toBe(n > 0)
    }
    // A delayed action still refers to the removed object, not the ration now bearing its letter.
    g.packCommand(stack, 'drop')
    expect(g.p.inv).toEqual([next])
    expect(g.p.turns).toBe(turns + 3)
  })

  it('returns from item details to the same pack tab and page after dropping', () => {
    const g = quiet()
    g.p.weapon = g.makeItem('dagger')
    g.p.inv = Array.from({ length: 20 }, () => g.makeItem('longbow'))
    g.openInv('view')
    g.invTab = 'junk'
    phone(g)
    g.key('PageDown')
    phone(g)
    const scroll = g.menuScroll
    expect(scroll).toBeGreaterThan(0)
    const selected = g.menuTaps!.find(tap => tap.key.startsWith('#'))!
    const item = g.invAt(selected.key.slice(1))!
    g.key('?')
    g.key(g.invLetter(item))
    phone(g)
    expect(g.menuScroll).toBe(0)
    g.packCommand(item, 'drop')
    expect([g.mode, g.invPurpose, g.invTab]).toEqual(['inv', 'view', 'junk'])
    phone(g)
    expect(g.menuScroll).toBe(scroll)
    expect(g.packChoice).toBeNull()
  })

  it('clamps the final Drop page as it empties while every remaining row still drops its own item', () => {
    const g = quiet()
    g.p.inv = Array.from({ length: 18 }, () => g.makeItem('dagger'))
    g.openInv('drop')
    phone(g)
    while (g.menuPages!.next !== null) { g.key('PageDown'); phone(g) }
    const originalPage = g.menuPages!.page
    expect(originalPage).toBeGreaterThan(1)
    for (let n = 0; n < 6; n++) {
      const tap = g.menuTaps!.find(tap => tap.key.length === 1 && g.invAt(tap.key))!
      const item = g.invAt(tap.key)!
      const oldPage = g.menuPages!.page
      g.click(22, tap.row)
      expect(g.mode).toBe('inv')
      expect(g.lv.items).toContain(item)
      phone(g)
      expect(g.menuPages!.page).toBeLessThanOrEqual(oldPage)
      expect(g.menuPages!.next).toBeNull()
    }
    expect(g.menuPages!.page).toBeLessThan(originalPage)
  })

  it('keeps the shop’s pack open for more drops, and Close returns to that shop', () => {
    const g = quiet()
    g.mode = 'store'
    g.storeN = 3
    g.key('I')
    expect(g.invFromStore).toBe(true)
    const item = g.p.inv[0]
    g.packCommand(item, 'drop')
    expect(g.mode).toBe('inv')
    expect(g.invFromStore).toBe(true)
    g.key('Escape')
    expect(g.mode).toBe('store')
    expect(g.storeN).toBe(3)
  })

  it('keeps Drop all junk on its original empty tab and spends its existing single turn', () => {
    const g = quiet()
    g.p.weapon = g.makeItem('skyiron')
    g.p.inv = [g.makeItem('dagger'), g.makeItem('shortsword')]
    g.openInv('view')
    g.invTab = 'junk'
    const turns = g.p.turns
    g.key('D')
    expect([g.mode, g.invTab, g.p.inv.length]).toEqual(['inv', 'junk', 0])
    expect(g.p.turns).toBe(turns + 1)
  })

  it.each(['drop', 'view', 'info', 'junk'] as const)('never reopens the %s menu after a lethal drop turn', source => {
    const g = quiet()
    g.p.hp = 1
    g.p.fx.poison = 2
    g.p.weapon = g.makeItem('skyiron')
    const item = g.makeItem('dagger')
    g.p.inv = [item]
    g.openInv(source === 'drop' ? 'drop' : 'view')
    if (source === 'info') { g.key('?'); g.key(g.invLetter(item)); phone(g) }
    const turns = g.p.turns
    if (source === 'drop') g.key(g.invLetter(item))
    else if (source === 'junk') g.key('D')
    else g.packCommand(item, 'drop')
    expect(g.mode).toBe('dead')
    expect(g.lv.items).toContain(item)
    expect(g.p.turns).toBe(turns + 1)
  })

  it('lets a lesson opened during the turn keep the screen', () => {
    const g = quiet()
    g.openInv('view')
    const turn = vi.spyOn(g, 'endTurn').mockImplementation(() => { g.mode = 'lesson' })
    g.packCommand(g.p.inv[0], 'drop')
    expect(turn).toHaveBeenCalledOnce()
    expect(g.mode).toBe('lesson')
  })

  it('lets Recall’s arrival replace the pack during a drop turn', () => {
    const g = quiet()
    const level = g.lv
    g.p.fx.recall = 1
    g.p.inv = [g.makeItem('dagger')]
    g.openInv('view')
    const item = g.p.inv[0]
    g.packCommand(item, 'drop')
    expect(g.depth).toBe(0)
    expect(g.mode).toBe('play')
    expect(g.lv).not.toBe(level)
    expect(level.items).toContain(item)
  })
})
