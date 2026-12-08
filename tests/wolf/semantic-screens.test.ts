import '../../src/game/packs/apply'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src/game/game'
import { screenReaderPage } from '../../src/screenReader'

describe('the Wolf journal as readable text', () => {
  it('reads every remembered line, from the first to the latest', () => {
    const g = new Game({ deaths: 0, wins: 0, lastName: '' })
    g.openJournal('title')
    expect(screenReaderPage(g)!.title).toBe('Journal')
    expect(screenReaderPage(g)!.paragraphs.join(' ')).toContain('No entries yet')
    g.meta.journal = Array.from({ length: 40 }, (_, i) => `Remembered line ${i + 1}.`)
    const page = screenReaderPage(g, true)!
    expect(page.list).toHaveLength(40)
    expect(page.list![0]).toBe('Remembered line 1.')
    expect(page.list![39]).toBe('Remembered line 40.')
    expect(page.status).toBe('40 entries')
    g.key(page.actions.find(a => a.label === 'Close the journal')!.key)
    expect(g.mode).toBe('title')
  })
})
