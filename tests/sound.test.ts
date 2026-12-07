/**
 * The magic sounds (src/magic/sound.ts) against a stand-in for the Web Audio API: what the module builds and when.
 * Round 6: only a real gesture unlocks it (A1), a sound stops on mute, in a hidden tab and when it is played again
 * (A2), every node leaves the graph when its sound has ended (A3), and the master level is 0.36 behind a limiter
 * (the owner found 0.2 a bit soft). Round 7: a voice that fades out still counts as a voice, and the same sound
 * played again starts only when that voice has left the graph. The real browser is checked in e2e/sound.spec.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Listener = (event: { isTrusted: boolean; type: string }) => void

class Param {
  value = 0
  /** what was scheduled on it: [kind, value, time] */
  readonly events: [string, number, number][] = []
  setValueAtTime(v: number, t: number): this {
    this.value = v
    this.events.push(['set', v, t])
    return this
  }
  exponentialRampToValueAtTime(v: number, t: number): this {
    this.events.push(['exp', v, t])
    return this
  }
  linearRampToValueAtTime(v: number, t: number): this {
    this.events.push(['lin', v, t])
    return this
  }
  cancelScheduledValues(t: number): this {
    this.events.push(['cancel', 0, t])
    return this
  }
}

/** every node that has an outgoing connection right now */
let wired = new Set<Node>()
let contexts: Context[] = []

class Node {
  readonly kind: string
  readonly outs: Node[] = []
  readonly gain = new Param()
  readonly frequency = new Param()
  readonly detune = new Param()
  readonly Q = new Param()
  readonly threshold = new Param()
  readonly knee = new Param()
  readonly ratio = new Param()
  readonly attack = new Param()
  readonly release = new Param()
  type = ''
  buffer: unknown = null
  constructor(kind: string) {
    this.kind = kind
  }
  connect(to: Node): Node {
    this.outs.push(to)
    wired.add(this)
    return to
  }
  disconnect(): void {
    this.outs.length = 0
    wired.delete(this)
  }
}

class Source extends Node {
  startAt = -1
  stopAt = Infinity
  private readonly ended: (() => void)[] = []
  start(when = 0): void {
    this.startAt = when
  }
  stop(when = 0): void {
    this.stopAt = when
  }
  addEventListener(type: string, fn: () => void): void {
    if (type === 'ended') this.ended.push(fn)
  }
  /** the browser reports that the source has stopped */
  end(): void {
    for (const fn of this.ended) fn()
  }
}

class Context {
  currentTime = 10
  state = 'running'
  readonly sampleRate = 48_000
  readonly destination = new Node('destination')
  readonly made: Node[] = []
  constructor() {
    contexts.push(this)
  }
  private node<T extends Node>(n: T): T {
    this.made.push(n)
    return n
  }
  createGain(): Node {
    return this.node(new Node('gain'))
  }
  createBiquadFilter(): Node {
    return this.node(new Node('filter'))
  }
  createDynamicsCompressor(): Node {
    return this.node(new Node('compressor'))
  }
  createOscillator(): Source {
    return this.node(new Source('oscillator'))
  }
  createBufferSource(): Source {
    return this.node(new Source('noise'))
  }
  createBuffer(_channels: number, length: number): { sampleRate: number; getChannelData: () => Float32Array } {
    return { sampleRate: this.sampleRate, getChannelData: () => new Float32Array(length) }
  }
  resume(): Promise<void> {
    this.state = 'running'
    return Promise.resolve()
  }
  get sources(): Source[] {
    return this.made.filter((n): n is Source => n instanceof Source)
  }
}

interface Hook {
  context: boolean
  gesture: boolean
  muted: boolean
  played: Record<string, number>
  voices: Record<string, number>
  nodes: number
}

interface Sound {
  play: (name: 'cast' | 'potion' | 'breath' | 'sneeze') => void
  setMuted: (muted: boolean) => void
  MASTER: number
  VOICE: number
  LIMITER: { threshold: number; knee: number; ratio: number; attack: number; release: number }
}

let onWindow: Record<string, Listener> = {}
let onDocument: Record<string, () => void> = {}
let doc: { hidden: boolean }
let activation: { isActive: boolean }
let fakeWindow: Record<string, unknown>

const hook = (): Hook => fakeWindow.__sound as Hook
const gesture = (type = 'pointerup', isTrusted = true): void => {
  onWindow[type]?.({ isTrusted, type })
}
/** The sound module, fresh, in a page the visitor has just clicked in. */
async function unlocked(): Promise<{ sound: Sound; ctx: Context }> {
  const sound = (await import('../src/magic/sound.ts')) as Sound
  gesture()
  const ctx = contexts[0]
  if (!ctx) throw new Error('no context was made')
  return { sound, ctx }
}

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  wired = new Set()
  contexts = []
  onWindow = {}
  onDocument = {}
  activation = { isActive: true }
  const stored = new Map<string, string>()
  doc = { hidden: false }
  fakeWindow = {
    AudioContext: Context,
    location: { search: '?debug=magic' },
    addEventListener: (type: string, fn: Listener) => {
      onWindow[type] = fn
    },
    removeEventListener: (type: string) => {
      Reflect.deleteProperty(onWindow, type)
    },
    localStorage: {
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => void stored.set(k, v),
      removeItem: (k: string) => void stored.delete(k),
    },
  }
  vi.stubGlobal('window', fakeWindow)
  vi.stubGlobal('document', {
    get hidden() {
      return doc.hidden
    },
    addEventListener: (type: string, fn: () => void) => {
      onDocument[type] = fn
    },
  })
  vi.stubGlobal('navigator', { userActivation: activation })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('unlocking (A1)', () => {
  it('listens for the release of a press or touch, a click and a key; never for pointerdown, scroll, move or focus', async () => {
    await import('../src/magic/sound.ts')
    expect(Object.keys(onWindow).sort()).toEqual(['click', 'keydown', 'pointerup', 'touchend'])
  })

  it('a scripted event makes no AudioContext and is no gesture, on any of the four', async () => {
    const sound = (await import('../src/magic/sound.ts')) as Sound
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) gesture(type, false)
    expect(contexts).toHaveLength(0)
    expect(hook().gesture).toBe(false)
    sound.play('potion')
    expect(contexts).toHaveLength(0)
    expect(hook().played.potion).toBe(0)
  })

  it('a trusted event the browser does not count as an activation (the Escape key) is none either', async () => {
    await import('../src/magic/sound.ts')
    activation.isActive = false
    gesture('keydown')
    expect(contexts).toHaveLength(0)
    expect(hook().gesture).toBe(false)
  })

  it('a real gesture makes one context, and a second gesture makes no second one', async () => {
    await unlocked()
    gesture('click')
    gesture('keydown')
    expect(contexts).toHaveLength(1)
    expect(hook().gesture).toBe(true)
  })
})

describe('the master level and the limiter', () => {
  it('master gain 0.36, then the limiter, then the speakers', async () => {
    const { sound, ctx } = await unlocked()
    const [master, limiter] = ctx.made
    expect(sound.MASTER).toBe(0.36)
    expect(master?.kind).toBe('gain')
    expect(master?.gain.value).toBe(0.36)
    expect(limiter?.kind).toBe('compressor')
    expect(master?.outs).toEqual([limiter])
    expect(limiter?.outs).toEqual([ctx.destination])
    expect(ctx.made, 'nothing else is made until a sound plays').toHaveLength(2)
  })

  it('the limiter: -6 dB threshold, hard knee, 20:1, a 3 ms attack', async () => {
    const { ctx } = await unlocked()
    const limiter = ctx.made[1]
    expect([limiter?.threshold.value, limiter?.knee.value, limiter?.ratio.value, limiter?.attack.value, limiter?.release.value]).toEqual([-6, 0, 20, 0.003, 0.1])
  })

  it("each voice is turned down by the compressor's own make-up gain, so the level is the master's alone", async () => {
    const { sound, ctx } = await unlocked()
    // Web Audio: make-up gain = (1 / what the curve makes of a full-scale signal) ^ 0.6. Full scale is 6 dB over
    // the threshold; 20:1 lets 0.3 dB of that through: -5.7 dB.
    const makeUp = (1 / 10 ** (-5.7 / 20)) ** 0.6
    expect(sound.VOICE * makeUp).toBeCloseTo(1, 6)
    sound.play('potion')
    const bus = ctx.made[2]
    expect(bus?.kind).toBe('gain')
    expect(bus?.gain.value).toBe(sound.VOICE)
    expect(bus?.outs).toEqual([ctx.made[0]])
  })
})

describe('a sound stops when it should (A2)', () => {
  it('ten plays of one sound, 20 ms apart: one voice of it in the graph at every moment, a fading one counted; the next starts only when the old one is out', async () => {
    const { sound, ctx } = await unlocked()
    const master = ctx.made[0]
    /** voices wired into the master right now, fading or not */
    const buses = (): number => [...wired].filter((n) => master !== undefined && n.outs.includes(master)).length
    for (let i = 0; i < 10; i++) {
      sound.play('potion')
      expect(hook().voices.potion, 'the page counts one').toBe(1)
      expect(buses(), 'and one is wired into the master').toBe(1)
      // 20 ms pass, one at a time: the old voice fades and leaves, the next one starts
      for (let ms = 0; ms < 20; ms++) {
        ctx.currentTime += 0.001
        vi.advanceTimersByTime(1)
        expect(buses(), 'never two, and never none while a sound is owed').toBe(1)
      }
    }
    expect(hook().played.potion, 'every play was answered').toBe(10)
    // one potion is 8 sources. A play that comes while the last voice still fades (30 ms, out of the graph after
    // 50) shares the voice that follows it, so ten plays in 200 ms are four voices, one after the other
    expect(ctx.sources).toHaveLength(32)
    for (let v = 1; v < 4; v++) {
      const before = ctx.sources.slice((v - 1) * 8, v * 8)
      const mine = ctx.sources.slice(v * 8, (v + 1) * 8)
      const ends = Math.max(...before.map((s) => s.stopAt))
      expect(Math.min(...mine.map((s) => s.startAt)), `voice ${String(v + 1)} starts after voice ${String(v)} has stopped`).toBeGreaterThan(ends)
    }
    vi.advanceTimersByTime(100)
    // 17 nodes with their filters and gains, and its voice's own gain
    expect(hook().nodes).toBe(18)
    expect(wired.size, 'connected: master, limiter and the one voice').toBe(2 + 18)
  })

  it('a sound that waited for its turn does not start once the visitor has muted', async () => {
    const { sound, ctx } = await unlocked()
    sound.play('potion')
    ctx.currentTime += 0.02
    sound.play('potion')
    expect(ctx.sources, 'the second waits for the first to fade').toHaveLength(8)
    sound.setMuted(true)
    ctx.currentTime += 0.2
    vi.advanceTimersByTime(200)
    expect(ctx.sources, 'and never starts').toHaveLength(8)
    expect(hook().voices.potion).toBe(0)
    expect(wired.size, 'only master and limiter are connected').toBe(2)
  })

  it('another sound does not stop it: a potion and a breath play side by side', async () => {
    const { sound } = await unlocked()
    sound.play('potion')
    sound.play('breath')
    expect(hook().voices).toEqual({ cast: 0, potion: 1, breath: 1, sneeze: 0 })
  })

  it('muting in the middle of a sound: its gain goes to 0 in 30 ms, every source stops by 40 ms, the nodes are gone', async () => {
    const { sound, ctx } = await unlocked()
    sound.play('breath')
    const bus = ctx.made[2]
    ctx.currentTime += 0.3
    const now = ctx.currentTime
    sound.setMuted(true)
    expect(hook().voices.breath, 'still in the graph while it fades').toBe(1)
    expect(bus?.gain.events.slice(-2)).toEqual([
      ['set', sound.VOICE, now],
      ['lin', 0, now + 0.03],
    ])
    expect(Math.max(...ctx.sources.map((s) => s.stopAt))).toBeCloseTo(now + 0.04, 6)
    vi.advanceTimersByTime(100)
    expect(hook().voices.breath).toBe(0)
    expect(hook().nodes).toBe(0)
    expect(wired.size, 'only master and limiter are connected').toBe(2)
    // and nothing plays while muted
    sound.play('potion')
    expect(hook().played.potion).toBe(0)
  })

  it('a tab that goes to the background: the same', async () => {
    const { sound, ctx } = await unlocked()
    sound.play('cast')
    ctx.currentTime += 0.2
    doc.hidden = true
    onDocument.visibilitychange?.()
    expect(hook().voices.cast, 'still in the graph while it fades').toBe(1)
    expect(Math.max(...ctx.sources.map((s) => s.stopAt))).toBeCloseTo(ctx.currentTime + 0.04, 6)
    vi.advanceTimersByTime(100)
    expect(hook().voices.cast).toBe(0)
    expect(hook().nodes).toBe(0)
    sound.play('cast')
    expect(hook().played.cast, 'nothing starts in a hidden tab').toBe(1)
  })
})

describe('nothing is left in the graph (A3)', () => {
  it('a sound that ends by itself: each source takes its own nodes out, the last one the voice', async () => {
    const { sound, ctx } = await unlocked()
    sound.play('potion')
    expect(hook().nodes).toBe(18)
    const [first, ...rest] = ctx.sources
    first?.end()
    // the pop is an oscillator and its gain
    expect(hook().nodes).toBe(16)
    expect(hook().voices.potion, 'still playing').toBe(1)
    for (const s of rest) s.end()
    expect(hook().nodes).toBe(0)
    expect(hook().voices.potion).toBe(0)
    expect(wired.size).toBe(2)
    // a source that reports twice changes nothing
    first?.end()
    expect(hook().nodes).toBe(0)
  })

  it('50 plays of every sound in turn: tracked nodes are back at 0 and only master and limiter stay connected', async () => {
    const { sound, ctx } = await unlocked()
    const names = ['cast', 'potion', 'breath', 'sneeze'] as const
    for (let i = 0; i < 50; i++) {
      sound.play(names[i % names.length] ?? 'potion')
      ctx.currentTime += 0.05
      vi.advanceTimersByTime(50)
    }
    expect(hook().nodes, 'while the last four still play').toBeGreaterThan(0)
    for (const s of ctx.sources) s.end()
    vi.advanceTimersByTime(200)
    expect(hook().nodes).toBe(0)
    expect(hook().voices).toEqual({ cast: 0, potion: 0, breath: 0, sneeze: 0 })
    expect(wired.size).toBe(2)
  })
})

describe('the sounds', () => {
  it('each one is over within 1.5 s', async () => {
    const { sound, ctx } = await unlocked()
    for (const name of ['cast', 'potion', 'breath', 'sneeze'] as const) {
      const from = ctx.sources.length
      const at = ctx.currentTime
      sound.play(name)
      const mine = ctx.sources.slice(from)
      expect(mine.length, name).toBeGreaterThan(0)
      expect(Math.max(...mine.map((s) => s.stopAt)) - at, `${name} ends`).toBeLessThanOrEqual(1.5)
      ctx.currentTime += 2
    }
  })
})
