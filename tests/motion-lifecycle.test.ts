/**
 * startMotion / teardownMotion race (cross-family review of 511c6524): a teardown that lands while the motion
 * chunks are still loading must win, and start-teardown-start must end with exactly one Lenis running.
 * The dynamic imports are mocked and held open with deferred promises, so the race is deterministic.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const calls = { start: 0, stop: 0, build: 0, revert: 0 }
let running = 0
let gate: Promise<void> = Promise.resolve()
let open: () => void = () => undefined

const hold = (): void => {
  gate = new Promise<void>((resolve) => {
    open = resolve
  })
}

vi.mock('../src/motion/scroll.ts', async () => {
  await gate
  return {
    startSmoothScroll: () => {
      calls.start++
      running++
      return () => {
        calls.stop++
        running--
      }
    },
  }
})
vi.mock('../src/motion/sections.ts', () => ({
  buildSectionMotion: () => {
    calls.build++
    return {
      revert: () => {
        calls.revert++
      },
    }
  },
}))
vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: { refresh: () => undefined } }))

/** A minimal browser: complete document, idle callbacks run on demand. */
let idleQueue: (() => void)[] = []
function fakeBrowser(): void {
  idleQueue = []
  const win = {
    matchMedia: () => ({ matches: false }),
    requestIdleCallback: (fn: () => void) => {
      idleQueue.push(fn)
      return idleQueue.length
    },
    cancelIdleCallback: (id: number) => {
      idleQueue[id - 1] = () => undefined
    },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }
  vi.stubGlobal('window', win)
  vi.stubGlobal('document', {
    readyState: 'complete',
    fonts: { ready: Promise.resolve() },
    images: [],
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })
  vi.stubGlobal('requestAnimationFrame', () => 0)
  vi.stubGlobal('cancelAnimationFrame', () => undefined)
}
const runIdle = (): void => {
  const queue = idleQueue
  idleQueue = []
  for (const fn of queue) fn()
}
/** lets every pending dynamic import and await settle */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0))
}

describe('motion lifecycle', () => {
  beforeEach(() => {
    vi.resetModules()
    calls.start = calls.stop = calls.build = calls.revert = 0
    running = 0
    fakeBrowser()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('a teardown before the idle callback fires means nothing ever starts', async () => {
    const m = await import('../src/motion/index.ts')
    m.startMotion()
    m.teardownMotion()
    runIdle()
    await settle()
    expect(calls.start).toBe(0)
    expect(m.motionState()).toBe('idle')
  })

  it('a teardown while the chunks are still loading means Lenis never starts', async () => {
    hold()
    const m = await import('../src/motion/index.ts')
    m.startMotion()
    runIdle() // load() is now awaiting the held imports
    m.teardownMotion()
    open()
    await settle()
    expect(calls.start).toBe(0)
    expect(calls.build).toBe(0)
    expect(m.motionState()).toBe('idle')
  })

  it('start is idempotent while loading and while running', async () => {
    hold()
    const m = await import('../src/motion/index.ts')
    m.startMotion()
    m.startMotion()
    runIdle()
    m.startMotion()
    open()
    await settle()
    m.startMotion()
    runIdle()
    await settle()
    expect(calls.start).toBe(1)
    expect(running).toBe(1)
    expect(m.motionState()).toBe('running')
  })

  it('start, teardown mid-load, start again ends with exactly one Lenis running', async () => {
    hold()
    const m = await import('../src/motion/index.ts')
    m.startMotion()
    runIdle()
    m.teardownMotion()
    m.startMotion()
    runIdle()
    open()
    await settle()
    expect(calls.start).toBe(1)
    expect(running).toBe(1)
    m.teardownMotion()
    expect(running).toBe(0)
    expect(calls.revert).toBe(1)
  })
})
