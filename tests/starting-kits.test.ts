import { describe, expect, it } from 'vitest'
import { CHARSET, Term } from '../src/core/term'
import { CLASSES, type ClassId } from '../src/game/data/classes'
import { Game } from '../src/game/game'
import { drawGame, kitGuidance, kitName, kitSupplies } from '../src/game/view'
import { characterForm } from '../src/titleMenu'

describe('choosing weapons before the descent', () => {
  it.each([
    ['warrior', 0, 'shortsword', 'sling', 'ironshot', 'Short sword and sling'],
    ['warrior', 1, 'dagger', 'shortbow', 'arrow', 'Dagger and bow'],
    ['asipu', 0, 'tamarisk', 'wmissile', null, 'Staff and wand'],
    ['asipu', 1, 'dagger', 'shortbow', 'arrow', 'Dagger and bow'],
  ] as const)('%s choice %s carries %s and %s, ready to fire', (cls, choice, weapon, ranged, ammo, name) => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.classChoice = cls
    g.kitChoice = choice
    g.newGame('Ready', 'starting-weapons')
    expect([g.p.weapon?.id, g.p.ranged?.id]).toEqual([weapon, ranged])
    // A launcher comes with 20 of its ammunition; the āšipu's wand with its own charges.
    if (ammo) {
      expect(g.ammoFor(g.p.ranged!)?.id).toBe(ammo)
      expect(g.ammoFor(g.p.ranged!)?.qty).toBe(20)
    } else expect(g.p.ranged!.charges).toBeGreaterThan(0)
    expect(g.readyToFire()).toBe(true)
    // The āšipu starts with a second healing potion; it has the fewest hit points.
    expect(g.p.inv.find(i => i.id === 'clw')?.qty).toBe(cls === 'asipu' ? 2 : 1)
    expect(g.p.inv.find(i => i.id === 'ration')?.qty).toBe(3)
    expect(g.p.inv.find(i => i.id === 'phase')?.qty).toBe(1)
    expect(g.p.gold).toBeGreaterThanOrEqual(80)
    expect(g.p.gold).toBeLessThanOrEqual(160)
    expect(kitName(CLASSES[cls].kits[choice])).toBe(name)
  })

  it('starts the default warrior with a sword and sling, and gives both choices equal provisions', () => {
    for (const cls of Object.keys(CLASSES) as ClassId[]) {
      const starts = CLASSES[cls].kits.map((_, i) => {
        const g = new Game({ deaths: 0, wins: 0, lastName: '' })
        g.classChoice = cls
        g.kitChoice = i
        g.newGame('Ready', 'same-provisions')
        return {
          gold: g.p.gold, armor: g.p.armor?.id, light: g.p.light?.id,
          supplies: g.p.inv.filter(i => i.kind !== 'ammo').map(i => [i.id, i.qty]),
        }
      })
      expect(starts[0]).toEqual(starts[1])
    }
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.newGame('Default', 'default-weapons')
    expect([g.p.weapon?.id, g.p.ranged?.id]).toEqual(['shortsword', 'sling'])
  })

  it('draws the chosen weapons and makes each terminal gear choice select its exact kit', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '', gods: true })
    g.key('Enter')
    const t = new Term()
    for (const cls of Object.values(CLASSES)) for (const [i, kit] of cls.kits.entries()) {
      g.classChoice = cls.id
      g.kitChoice = i
      const provisions = kitSupplies(cls, kit)
      if (kit.ammo) expect(provisions).toContain('20 ')
      expect(provisions).toContain('3 rations')
      expect(provisions).toContain(kit.clw === 1 ? '1 healing potion' : `${kit.clw} healing potions`)
      expect(provisions).toContain('1 Phase Door')
      expect(provisions).toContain('80-160 gold.')
      for (const ch of kitName(kit) + kitGuidance(cls, kit) + provisions) expect(CHARSET).toContain(ch)
      for (const compact of [false, true]) {
        // The name page sums the choices up; the gear page offers the pairs.
        g.nameStep = g.nameSteps().indexOf('name')
        drawGame(t, g, 0, compact)
        expect(Array.from({ length: 30 }, (_, y) => t.row(y)).join(' ')).toContain(kitName(kit))
        g.nameStep = g.nameSteps().indexOf('kit')
        drawGame(t, g, 0, compact)
        for (const [choice, candidate] of cls.kits.entries()) {
          const hit = g.menuTaps!.find(hit => hit.key === `name:kit:${choice}` && hit.label)!
          expect(hit).toBeDefined()
          expect(hit.label).toBe(kitName(candidate))
          expect(t.row(hit.row)).toContain(kitName(candidate))
          g.click(Math.floor((hit.x0! + hit.x1!) / 2), hit.row)
          expect(g.kitChoice).toBe(choice)
        }
        g.kitChoice = i
      }
    }
    const form = characterForm()
    expect(form).toContain('for="np-name"')
    expect(form).toContain('data-step="kit"')
    expect(form).toContain('data-kit="0"')
    expect(form).toContain('data-kit="1"')
    expect(form).toContain('data-god="none"')
  })
})
