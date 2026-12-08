import { describe, expect, it } from 'vitest'
import { moodText, moodTextValid } from '../../src/game/moodtext'

describe('mood text', () => {
  it('picks the variant for the mood, in two, three or five bands', () => {
    const three = 'You see {mood: a grey shape | a nurse | THE THIEF\'S MAN}.'
    expect([1, 2, 3, 4, 5].map(l => moodText(three, l))).toEqual([
      'You see a grey shape.', 'You see a grey shape.', 'You see a nurse.', "You see THE THIEF'S MAN.", "You see THE THIEF'S MAN.",
    ])
    expect([1, 2, 3, 4, 5].map(l => moodText('{mood: a|b|c|d|e}', l))).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect([1, 3].map(l => moodText('{mood: low | not low}', l))).toEqual(['low', 'not low'])
    expect(moodText('plain text', 5)).toBe('plain text')
  })

  it('knows a well formed line from a broken one', () => {
    expect(moodTextValid('{mood: a | b | c} and {mood: x | y}')).toBe(true)
    expect(moodTextValid('{mood: a | b | c | d}')).toBe(false)
    expect(moodTextValid('{mood: a | b')).toBe(false)
  })
})
