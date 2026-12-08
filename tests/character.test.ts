import { describe, expect, it } from 'vitest'
import { PERSONAL_GODS } from '../src/game/data/gods'
import { Game } from '../src/game/game'
import { Term } from '../src/core/term'
import { drawGame } from '../src/game/view'
import { characterForm, cleanName } from '../src/titleMenu'

const fresh = () => new Game({ deaths: 0, wins: 0, lastName: '' })
const rows = (g: Game, compact: boolean) => {
  const t = new Term()
  drawGame(t, g, 0, compact)
  return Array.from({ length: 30 }, (_, y) => t.row(y)).join('\n')
}

describe('making a character, page by page', () => {
  it('has a section for each page, a labelled name field on the last, and Back and Next', () => {
    const html = characterForm()
    const at = (step: string) => html.indexOf(`data-step="${step}"`)
    expect(at('class')).toBeGreaterThan(-1)
    expect(at('kit')).toBeGreaterThan(at('class'))
    expect(at('god')).toBeGreaterThan(at('kit'))
    expect(at('name')).toBeGreaterThan(at('god'))
    expect(html.indexOf('id="np-name" name="name"')).toBeGreaterThan(at('name'))
    expect(html).toContain('for="np-name"')
    expect(html).toContain('class="roll"')
    expect(html).toContain('class="begin"')
    expect(html).toContain('class="back"')
    expect(html).not.toContain('<details')
  })

  it('offers No god and each god as a direct named choice with its gift', () => {
    const html = characterForm()
    expect(html).toContain('data-god="none"')
    for (const god of PERSONAL_GODS) {
      expect(html).toContain(`data-god="${god.id}"`)
      expect(html).toContain(god.name)
      expect(html).toContain(god.gift)
    }
  })

  it('draws one page at a time with its question, its place, and Next until the name page begins', () => {
    for (const compact of [false, true]) {
      const g = fresh()
      g.key('Enter')
      const questions = ['Who are you?', 'What do you carry?', 'Will a god speak for you?', 'What is your name?']
      questions.forEach((q, i) => {
        const screen = rows(g, compact)
        expect(screen, q).toContain(q)
        expect(screen).toContain(`${i + 1} of 4`)
        expect(screen).toContain(i === 3 ? 'Begin' : 'Next')
        for (const other of questions.filter(o => o !== q)) expect(screen).not.toContain(other)
        if (i < 3) g.key('Enter')
      })
      expect(rows(g, compact)).toContain('Roll name')
    }
  })

  it('keeps digits entered through the native name field as part of the chosen name', () => {
    const g = fresh()
    g.key('Enter')
    while (g.nameStepId !== 'name') g.key('Enter')
    g.nameBuf = cleanName('Ea 123-9')
    expect(g.nameBuf).toBe('Ea 123-9')
    expect([g.classChoice, g.kitChoice, !!g.meta.gods]).toEqual(['warrior', 0, false])
    g.key('Enter')
    expect(g.mode).toBe('intro')
    g.key('Escape')
    expect([g.mode, g.nameStepId, g.nameBuf]).toEqual(['name', 'name', 'Ea 123-9'])
    g.key('Enter')
    g.key('Tab')
    expect(g.p.name).toBe('Ea 123-9')
  })

  it('jumps to the name page when a letter is typed, keeping the choices made', () => {
    const g = fresh()
    g.key('Enter')
    g.key('ArrowRight')
    expect(g.classChoice).toBe('asipu')
    for (const c of 'Ea') g.key(c)
    expect([g.nameStepId, g.nameBuf, g.classChoice]).toEqual(['name', 'Ea', 'asipu'])
  })

  it('leaves the old semicolon inert, and a god is chosen only on its page', () => {
    const g = fresh()
    g.key('Enter')
    g.key(';')
    expect(g.meta.gods).toBeFalsy()
    expect(g.nameStepId).toBe('class')
    g.key('Enter')
    g.key('Enter')
    g.key('name:god:istar')
    expect([g.meta.gods, g.godChoice]).toEqual([true, 'istar'])
    g.key('name:god:none')
    expect(g.meta.gods).toBe(false)
  })
})
