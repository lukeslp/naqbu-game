/** Small deterministic RNG (mulberry32) with roguelike helpers. */
export class Rng {
  private s: number

  constructor(seed = (Math.random() * 2 ** 32) >>> 0) {
    this.s = seed >>> 0
  }

  get state(): number {
    return this.s
  }

  set state(v: number) {
    this.s = v >>> 0
  }

  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** Integer in [a, b], inclusive. */
  int(a: number, b: number): number {
    return a + Math.floor(this.next() * (b - a + 1))
  }

  chance(p: number): boolean {
    return this.next() < p
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)]
  }

  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }

  /** Roll dice notation such as "2d6", "1d4+1" or "3". */
  roll(dice: string): number {
    const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(dice.trim())
    if (!m) return Number(dice) || 0
    let total = Number(m[3] ?? 0)
    for (let i = 0; i < Number(m[1]); i++) total += this.int(1, Number(m[2]))
    return total
  }
}

/** A run seed from any text (FNV-1a), so `?seed=uruk` always builds the same run. */
export function seedFromString(text: string): number {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619)
  return h >>> 0
}

/** A short, typeable seed for a fresh run. */
export function randomSeedLabel(): string {
  return ((Math.random() * 36 ** 6) >>> 0).toString(36).padStart(6, '0')
}

export function avgDice(dice: string): number {
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(dice.trim())
  if (!m) return Number(dice) || 0
  return (Number(m[1]) * (Number(m[2]) + 1)) / 2 + Number(m[3] ?? 0)
}
