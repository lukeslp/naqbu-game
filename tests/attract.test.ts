import { describe, expect, it } from 'vitest'
import { ATTRACT, captionRows, createAttract, type AttractHost } from '../src/attract'

function fakeHost(over: Partial<AttractHost> = {}) {
  const log: string[] = []
  const host: AttractHost = {
    allowed: () => true,
    demo: d => log.push(`demo ${d}`),
    step: () => (log.push('step'), 400),
    title: replay => log.push(replay ? 'title replay' : 'title'),
    ...over,
  }
  return { host, log }
}

/** Ticks every 50 ms from `from` to `to` (ms). */
const run = (a: ReturnType<typeof createAttract>, from: number, to: number) => {
  for (let t = from; t <= to; t += 50) a.tick(t)
}

describe('attract mode', () => {
  it('waits for the title to sit idle, then plays a demo, and shows the title again', () => {
    const { host, log } = fakeHost()
    const a = createAttract(host)
    run(a, 0, ATTRACT.idle * 1000 - 100)
    expect(a.stage).toBe('off')
    expect(log).toEqual([])
    run(a, ATTRACT.idle * 1000, ATTRACT.idle * 1000 + 50)
    // Straight from the title into the demo: nothing is fetched or shown before it.
    expect(a.stage).toBe('demo')
    expect(log[0]).toBe(`demo ${ATTRACT.depths[0]}`)
    expect(a.depth).toBe(ATTRACT.depths[0])
    const t1 = ATTRACT.idle * 1000
    run(a, t1 + 50, t1 + ATTRACT.demo * 1000 + 100)
    expect(log.filter(l => l === 'step').length).toBeGreaterThan(40)
    expect(log[log.length - 1]).toBe('title replay')
    expect(a.stage).toBe('off')
    // The next round comes sooner, and shows the next depth.
    const t2 = t1 + ATTRACT.demo * 1000 + 100
    run(a, t2 + 50, t2 + ATTRACT.again * 1000 + 600)
    expect(log).toContain(`demo ${ATTRACT.depths[1]}`)
  })

  it('any input ends it at once and is not passed on; the mouse only keeps the title awake', () => {
    const { host, log } = fakeHost()
    const a = createAttract(host)
    expect(a.poke(10)).toBe(false)
    run(a, 0, ATTRACT.idle * 1000 + 100)
    expect(a.stage).toBe('demo')
    a.nudge(ATTRACT.idle * 1000 + 150)
    expect(a.stage).toBe('demo')
    expect(a.poke(ATTRACT.idle * 1000 + 200)).toBe(true)
    expect(a.stage).toBe('off')
    expect(log[log.length - 1]).toBe('title')
    // Idle starts over from the input.
    run(a, ATTRACT.idle * 1000 + 250, ATTRACT.idle * 2000)
    expect(a.stage).toBe('off')
  })

  it('never starts while it is not allowed (calm, a hidden page, another screen)', () => {
    let ok = false
    const { host } = fakeHost({ allowed: () => ok })
    const a = createAttract(host)
    run(a, 0, ATTRACT.idle * 3000)
    expect(a.stage).toBe('off')
    ok = true
    run(a, ATTRACT.idle * 3000 + 50, ATTRACT.idle * 3000 + ATTRACT.idle * 1000 - 200)
    expect(a.stage).toBe('off')
  })

  it('ends a demo whose hero fell', () => {
    let steps = 0
    const { host, log } = fakeHost({ step: () => (++steps > 3 ? false : 300) })
    const a = createAttract(host)
    run(a, 0, ATTRACT.idle * 1000 + 3000)
    expect(log[0]).toBe(`demo ${ATTRACT.depths[0]}`)
    expect(log[log.length - 1]).toBe('title replay')
  })

  it('keeps two rows clear for the caption under a wide demo, none on a phone or the title', () => {
    expect([captionRows('demo', false), captionRows('demo', true), captionRows('off', false)]).toEqual([2, 0, 0])
  })
})
