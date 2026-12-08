/**
 * Attract mode, as an arcade cabinet does it: left alone on the title for a while, the game plays
 * a short demo at one depth after another (the next depth each time round), then shows the title
 * again, and loops until someone presses a key or taps. Any input ends it at once and is not
 * passed on, so a key meant to wake the screen never starts a run.
 *
 * Nothing it does is kept: the host never saves the demo's run, and puts the player's meta
 * (deaths, wins, the estate) back as it was. Calm visuals, a reduced-motion
 * setting, a hidden page and watch mode keep the title still.
 *
 * Times are the effects clock's (milliseconds), so a stall never skips a stage.
 */

export const ATTRACT = {
  /** Seconds on the title, untouched, before it starts; and between rounds after that. */
  idle: 30,
  again: 16,
  /** Seconds of each demo. */
  demo: 36,
  /** Depths the demos visit, one per round. */
  depths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
} as const

export type AttractStage = 'off' | 'demo'

/**
 * Rows at the foot of a full-width screen kept clear for the caption along the bottom: the two
 * message lines give way in a demo. A phone's narrower picture leaves room under it, so it keeps them.
 */
export function captionRows(stage: AttractStage, compact: boolean): number {
  return stage === 'off' || compact ? 0 : 2
}

export interface AttractHost {
  /** Whether attract mode may run right now (the title is showing, not calm, page visible...). */
  allowed(): boolean
  /** Starts a demo run at `depth`. */
  demo(depth: number): void
  /** One move of the demo; returns milliseconds until the next. False when the demo has ended (the hero fell). */
  step(): number | false
  /** Back to the title; the flag distinguishes a finished round from a viewer waking it. */
  title(replay: boolean): void
}

/** `idle` overrides the seconds before the first round (`?attract` on the page makes it 3, for testing). */
export function createAttract(host: AttractHost, opts: { idle?: number } = {}) {
  const firstIdle = opts.idle ?? ATTRACT.idle
  let stage: AttractStage = 'off'
  let idleSince = 0
  let stageAt = 0
  let round = 0
  let nextStep = 0
  let wait: number = firstIdle

  const go = (s: AttractStage, now: number) => {
    stage = s
    stageAt = now
  }
  const end = (now: number, replay: boolean) => {
    go('off', now)
    idleSince = now
    wait = replay ? ATTRACT.again : ATTRACT.idle
    host.title(replay)
  }

  return {
    get stage(): AttractStage {
      return stage
    },
    /** The depth the current (or last) demo shows. */
    get depth(): number {
      return ATTRACT.depths[(round + ATTRACT.depths.length - 1) % ATTRACT.depths.length]
    },
    /** The mouse moved: the title is not idle, but a running round carries on. */
    nudge(now: number): void {
      if (stage === 'off') idleSince = now
    },
    /** Any input. True when attract mode was running and the input only woke the screen. */
    poke(now: number): boolean {
      idleSince = now
      wait = ATTRACT.idle
      if (stage === 'off') return false
      end(now, false)
      return true
    },
    tick(now: number): void {
      if (stage === 'off') {
        if (!host.allowed()) {
          idleSince = now
          return
        }
        if (now - idleSince < wait * 1000) return
        host.demo(ATTRACT.depths[round % ATTRACT.depths.length])
        round++
        nextStep = now + 900
        go('demo', now)
        return
      }
      // The demo: the bot moves at its own pace until time is up or the hero falls.
      if (now - stageAt >= ATTRACT.demo * 1000) return end(now, true)
      if (now < nextStep) return
      const ms = host.step()
      if (ms === false) return end(now, true)
      nextStep = now + ms
    },
  }
}
