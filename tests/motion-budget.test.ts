import { describe, expect, it } from 'vitest'
import { BUDGET_S, claim, newBudget, promised, release } from '../src/motion/budget.ts'

/** The shared budget of the automatic potion bursts (round 5, A2): 5 s of motion for a whole page load. */
describe('the motion budget', () => {
  it('is 5 seconds', () => {
    expect(BUDGET_S).toBe(5)
  })

  it('counts bursts that run one after the other in full, and refuses the one that no longer fits', () => {
    const b = newBudget()
    expect(claim(b, 0, 2)).toBe(true)
    release(b, 2, 2)
    expect(claim(b, 10, 12)).toBe(true)
    release(b, 12, 12)
    expect(promised(b)).toBeCloseTo(4)
    // 1.5 s would make 5.5
    expect(claim(b, 20, 21.5)).toBe(false)
    expect(promised(b), 'a refused burst is not counted').toBeCloseTo(4)
    // 1 s still fits: exactly 5
    expect(claim(b, 20, 21)).toBe(true)
    release(b, 21, 21)
    expect(promised(b)).toBeCloseTo(5)
    expect(claim(b, 30, 30.1), 'spent: nothing more').toBe(false)
  })

  it('counts bursts that run side by side once: the time during which at least one of them runs', () => {
    const b = newBudget()
    // three groups of one row, 0.12 s apart, 1.9 s each: 2.14 s of motion, not 5.7
    expect(claim(b, 0, 1.9)).toBe(true)
    expect(claim(b, 0, 2.02)).toBe(true)
    expect(claim(b, 0, 2.14)).toBe(true)
    expect(promised(b)).toBeCloseTo(2.14)
    release(b, 1.9, 1.9)
    release(b, 2.02, 2.02)
    expect(promised(b), 'the stretch goes on while one still runs').toBeCloseTo(2.14)
    release(b, 2.14, 2.14)
    expect(promised(b)).toBeCloseTo(2.14)
    // the second row the same: 4.28 in all, and then a third no longer fits
    for (const end of [101.9, 102.02, 102.14]) expect(claim(b, 100, end)).toBe(true)
    for (const end of [101.9, 102.02, 102.14]) release(b, end, end)
    expect(promised(b)).toBeCloseTo(4.28)
    expect(claim(b, 200, 201.9)).toBe(false)
  })

  it('gives back the rest of a burst that is cut short (focus, a hidden tab, out of view)', () => {
    const b = newBudget()
    expect(claim(b, 0, 2)).toBe(true)
    // ended after 0.5 s
    release(b, 0.5, 2)
    expect(promised(b)).toBeCloseTo(0.5)
    // cut short while another still runs: the stretch runs to the other's end
    expect(claim(b, 10, 12)).toBe(true)
    expect(claim(b, 10, 11)).toBe(true)
    release(b, 10.2, 12)
    expect(promised(b)).toBeCloseTo(0.5 + 1)
    release(b, 11, 11)
    expect(promised(b)).toBeCloseTo(1.5)
  })

  it('a burst that starts while another runs is charged only for what it adds', () => {
    const b = newBudget()
    expect(claim(b, 0, 4)).toBe(true)
    // 1.5 s more than the one that runs would make 5.5
    expect(claim(b, 3, 5.5)).toBe(false)
    expect(claim(b, 3, 5)).toBe(true)
    expect(promised(b)).toBeCloseTo(5)
  })

  it('ignores a release of something that was never claimed', () => {
    const b = newBudget()
    release(b, 1, 2)
    expect(promised(b)).toBe(0)
    expect(claim(b, 0, 5)).toBe(true)
  })
})
