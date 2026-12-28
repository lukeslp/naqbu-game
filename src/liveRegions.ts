/**
 * What a screen reader is told as the game goes: new messages in the polite region, warnings in
 * the assertive one, and the short notices the terminal also draws on its last rows. The two
 * regions are emptied whenever another run takes the screen, including the same run restored: a
 * reader that reads the alert again must not hear "You died" said to a hero who is alive.
 */
export interface LiveElement { textContent: string | null }

export function createLiveRegions(log: LiveElement, alert: LiveElement) {
  const announced = new WeakSet<object>()
  let run: string | null = null
  // False until this run's log has been read once: what is in it then is history.
  let caughtUp = false
  const clear = () => {
    log.textContent = ''
    alert.textContent = ''
  }
  return {
    /** New messages of the run on screen; a different run empties both regions first. */
    messages(runId: string, msgs: readonly { text: string }[]): void {
      if (runId !== run) {
        run = runId
        clear()
        caughtUp = false
      }
      // A run taken up says only its latest twelve lines, not its whole history. After that every
      // new message is said, however many one action adds.
      const fresh = (caughtUp ? msgs : msgs.slice(-12)).filter(m => !announced.has(m))
      for (const m of caughtUp ? fresh : msgs) announced.add(m)
      caughtUp = true
      if (!fresh.length) return
      log.textContent = fresh.map(m => m.text).join(' ')
    },
    /** A warning (low health, a boss): said at once. */
    alert(text: string): void {
      alert.textContent = text
    },
    /** A notice the terminal also shows (a save file read, a load that failed): said politely. */
    notice(text: string): void {
      log.textContent = text
    },
    /** A run was restored, perhaps the very one that was on screen: nothing said before holds now. */
    restored(runId: string): void {
      run = runId
      caughtUp = false
      clear()
    },
  }
}
