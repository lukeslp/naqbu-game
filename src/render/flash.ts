/**
 * Flash safety (WCAG 2.3.1, three flashes a second): every bright full-screen pulse asks this
 * budget first. At most `limit` pulses start in any `windowMs`; the rest are dropped, so mashing
 * the stairs or trading blows quickly can never strobe the screen.
 */
export class FlashBudget {
  private starts: number[] = []

  constructor(readonly limit = 2, readonly windowMs = 1000) {}

  /** True (and counted) if a pulse may start at `now` (ms). */
  take(now: number): boolean {
    this.starts = this.starts.filter(t => now - t < this.windowMs)
    if (this.starts.length >= this.limit) return false
    this.starts.push(now)
    return true
  }
}
