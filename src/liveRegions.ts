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
      }
      const fresh = msgs.slice(-12).filter(m => !announced.has(m))
      if (!fresh.length) return
      for (const m of fresh) announced.add(m)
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
      clear()
    },
  }
}
