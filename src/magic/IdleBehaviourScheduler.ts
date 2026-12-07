/**
 * IdleBehaviourScheduler: picks the next small idle behaviour with weighted randomness, a random gap between
 * behaviours and a cooldown per behaviour, so nothing repeats mechanically. Yawns and stretches are rare.
 * Pure TypeScript with an injectable random source (tests seed it).
 */
export interface IdleEntry {
  name: string
  weight: number
  /** seconds before this one may play again */
  cooldown: number
}

export class IdleBehaviourScheduler {
  private nextAt: number
  private readonly lastPlayed = new Map<string, number>()
  private readonly entries: IdleEntry[]
  private readonly rng: () => number
  private readonly gap: [number, number]

  constructor(entries: IdleEntry[], options: { rng?: () => number; gap?: [number, number]; start?: number } = {}) {
    this.entries = entries
    this.rng = options.rng ?? Math.random
    this.gap = options.gap ?? [4, 9]
    this.nextAt = (options.start ?? 0) + this.randomGap()
  }

  private randomGap(): number {
    const [lo, hi] = this.gap
    return lo + (hi - lo) * this.rng()
  }

  /** Pushes the next pick out (an interaction or a move just happened). */
  defer(now: number, seconds = this.randomGap()): void {
    this.nextAt = Math.max(this.nextAt, now + seconds)
  }

  /** Pulls the next pick in: no later than `seconds` from `now`. */
  hurry(now: number, seconds: number): void {
    this.nextAt = Math.min(this.nextAt, now + seconds)
  }

  /**
   * The behaviour to play at time `now` (seconds), or null when it is not time yet or every entry is cooling
   * down. `boost` multiplies weights by name (a section may favour some behaviours, e.g. About favours yawns);
   * a weight of 0 excludes one.
   */
  next(now: number, boost: Partial<Record<string, number>> = {}): string | null {
    if (now < this.nextAt) return null
    const ready = this.entries
      .map((e) => ({ e, w: e.weight * (boost[e.name] ?? 1) }))
      .filter(({ e, w }) => w > 0 && now - (this.lastPlayed.get(e.name) ?? -Infinity) >= e.cooldown)
    this.nextAt = now + this.randomGap()
    if (ready.length === 0) return null
    const total = ready.reduce((sum, r) => sum + r.w, 0)
    let roll = this.rng() * total
    for (const r of ready) {
      roll -= r.w
      if (roll <= 0) {
        this.lastPlayed.set(r.e.name, now)
        return r.e.name
      }
    }
    const last = ready[ready.length - 1]?.e.name ?? null
    if (last) this.lastPlayed.set(last, now)
    return last
  }
}

/** Dragon idles (clip names from art/manifest/animations.json). 'blink' is handled by its own layer. */
export const DRAGON_IDLES: IdleEntry[] = [
  { name: 'LookAround', weight: 3, cooldown: 14 },
  { name: 'HeadTilt', weight: 3, cooldown: 10 },
  { name: 'wingFlick', weight: 2.5, cooldown: 8 },
  { name: 'tailSwish', weight: 2.5, cooldown: 8 },
  { name: 'Wave', weight: 0.8, cooldown: 40 },
  { name: 'Yawn', weight: 0.6, cooldown: 60 },
  { name: 'Stretch', weight: 0.4, cooldown: 90 },
]

/** Wizard idles during the intro: occasional reading (with a page turn), head tilts and looks. */
export const WIZARD_IDLES: IdleEntry[] = [
  { name: 'ReadBook', weight: 3, cooldown: 9 },
  { name: 'HeadTilt', weight: 2, cooldown: 7 },
  { name: 'LookLeft', weight: 1, cooldown: 10 },
  { name: 'LookRight', weight: 1, cooldown: 10 },
  { name: 'Smile', weight: 1, cooldown: 12 },
]
