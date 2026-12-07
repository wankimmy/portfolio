/**
 * CharacterStateMachine: which activity owns the dragon's bones right now (MASTER_BRIEF section 12).
 * Priority, highest first: critical scene > scroll movement > user interaction > section animation > idle.
 *
 * - A more important request always takes over (the runner cancels the old activity's sequence).
 * - Same priority: a scroll move replaces the previous one (a new destination), a section animation replaces
 *   the previous section's; an interaction or an idle never cuts into one of its own kind.
 * - A less important request is refused while something runs (an idle never interrupts a move).
 * Pure TypeScript, no three.js: tests/magic-logic.test.ts covers it.
 */
export const Priority = {
  Critical: 1,
  Scroll: 2,
  Interaction: 3,
  Section: 4,
  Idle: 5,
} as const
export type PriorityLevel = (typeof Priority)[keyof typeof Priority]

export interface Activity {
  /** e.g. 'summon', 'travel', 'pet', 'arrive:about', 'idle:yawn', 'sleep' */
  name: string
  priority: PriorityLevel
}

const REPLACES_SAME: ReadonlySet<PriorityLevel> = new Set([Priority.Critical, Priority.Scroll, Priority.Section])

export class CharacterStateMachine {
  private active: Activity | null = null
  private readonly listeners = new Set<(next: Activity | null, prev: Activity | null) => void>()

  get current(): Activity | null {
    return this.active
  }

  /** Would `next` take over right now? */
  canStart(next: Activity): boolean {
    const cur = this.active
    if (!cur) return true
    if (next.priority < cur.priority) return true
    if (next.priority === cur.priority) return REPLACES_SAME.has(next.priority)
    return false
  }

  /** Starts `next` when allowed. Returns true when it now owns the character. */
  request(next: Activity): boolean {
    if (!this.canStart(next)) return false
    const prev = this.active
    this.active = next
    for (const fn of this.listeners) fn(next, prev)
    return true
  }

  /** The activity called `name` ended by itself. A stale end (it was already replaced) is ignored. */
  finish(name: string): void {
    if (this.active?.name !== name) return
    const prev = this.active
    this.active = null
    for (const fn of this.listeners) fn(null, prev)
  }

  /** Drops whatever runs (teardown, skip to an end state). */
  clear(): void {
    const prev = this.active
    this.active = null
    if (prev) for (const fn of this.listeners) fn(null, prev)
  }

  onChange(fn: (next: Activity | null, prev: Activity | null) => void): () => void {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
}
