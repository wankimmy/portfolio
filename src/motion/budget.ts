/**
 * One budget of motion for effects that start by themselves (the potion pop-outs, src/motion/potions.ts): however
 * many of them a page load brings, together they move for BUDGET_S seconds at most (.bossku/DESIGN.md, "nothing
 * loops past 5s"). What is counted is the time during which at least one of them runs, so bursts that run side by
 * side count once. A burst that would go past the budget is not started at all. No imports: plain numbers in
 * seconds on any clock, so it can be tested without a page.
 */
export const BUDGET_S = 5

export interface Budget {
  /** motion time of the stretches that are over (s) */
  spent: number
  /** when the stretch that runs now began */
  since: number
  /** the planned ends of the bursts that run now */
  ends: number[]
}

export const newBudget = (): Budget => ({ spent: 0, since: 0, ends: [] })

/** Motion time used and already promised (the bursts that run now, counted to their planned ends). */
export function promised(b: Budget): number {
  return b.spent + (b.ends.length > 0 ? Math.max(...b.ends) - b.since : 0)
}

/** Asks for a burst from `now` to `end`. True when it fits the budget (and it is then counted). */
export function claim(b: Budget, now: number, end: number): boolean {
  const busy = b.ends.length > 0 ? Math.max(...b.ends) : now
  if (promised(b) + Math.max(0, end - busy) > BUDGET_S + 1e-6) return false
  if (b.ends.length === 0) b.since = now
  b.ends.push(end)
  return true
}

/** A burst that was claimed to `end` is over at `now`: on time, or cut short (the rest of its time comes back). */
export function release(b: Budget, now: number, end: number): void {
  const i = b.ends.indexOf(end)
  if (i < 0) return
  b.ends.splice(i, 1)
  // the stretch goes on while another burst runs; it ends here when this was the last one
  if (b.ends.length === 0) b.spent += Math.max(0, Math.min(now, end) - b.since)
}
