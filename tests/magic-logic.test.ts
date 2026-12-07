/**
 * The magic layer's pure logic: state priorities, the idle scheduler, stage layout and travel planning, and
 * the first-visit flag. The browser behaviour is in e2e/magic.spec.ts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { anchorIn, behaviourFor, introJump, JUMP_LAND_MS, JUMP_MS, maxStep, MIN_JUMP_SCALE, MODEL_HEIGHT, pickActive, planTravel, ROOT_SPEED, STAGE_BEHAVIOUR } from '../src/magic/choreography.ts'
import { DRAGON_IDLES, IdleBehaviourScheduler } from '../src/magic/IdleBehaviourScheduler.ts'
import { CharacterStateMachine, Priority } from '../src/magic/StateMachine.ts'
import { sections } from '../src/content/sections.ts'
import manifest from '../art/manifest/animations.json' with { type: 'json' }

describe('CharacterStateMachine (brief section 12 priority order)', () => {
  it('a more important activity takes over; a less important one is refused', () => {
    const m = new CharacterStateMachine()
    expect(m.request({ name: 'idle:Yawn', priority: Priority.Idle })).toBe(true)
    expect(m.request({ name: 'arrive:about', priority: Priority.Section })).toBe(true)
    expect(m.request({ name: 'pet', priority: Priority.Interaction })).toBe(true)
    expect(m.request({ name: 'travel', priority: Priority.Scroll })).toBe(true)
    expect(m.request({ name: 'pet', priority: Priority.Interaction })).toBe(false)
    expect(m.request({ name: 'idle:Wave', priority: Priority.Idle })).toBe(false)
    expect(m.request({ name: 'summon', priority: Priority.Critical })).toBe(true)
    expect(m.request({ name: 'travel', priority: Priority.Scroll })).toBe(false)
    expect(m.current?.name).toBe('summon')
  })

  it('a new scroll move replaces the previous one; interactions and idles never cut their own kind', () => {
    const m = new CharacterStateMachine()
    m.request({ name: 'travel', priority: Priority.Scroll })
    expect(m.request({ name: 'travel', priority: Priority.Scroll })).toBe(true)
    m.clear()
    m.request({ name: 'react', priority: Priority.Interaction })
    expect(m.request({ name: 'sneeze', priority: Priority.Interaction })).toBe(false)
    m.clear()
    m.request({ name: 'idle:Yawn', priority: Priority.Idle })
    expect(m.request({ name: 'idle:Wave', priority: Priority.Idle })).toBe(false)
  })

  it('a stale finish (already replaced) is ignored; listeners see every change', () => {
    const m = new CharacterStateMachine()
    const seen: string[] = []
    m.onChange((next) => seen.push(next?.name ?? 'none'))
    m.request({ name: 'travel', priority: Priority.Scroll })
    m.request({ name: 'summon', priority: Priority.Critical })
    m.finish('travel')
    expect(m.current?.name).toBe('summon')
    m.finish('summon')
    expect(m.current).toBeNull()
    expect(seen).toEqual(['travel', 'summon', 'none'])
  })
})

describe('IdleBehaviourScheduler', () => {
  /** a seeded random source (mulberry32) */
  const seeded = (seed: number) => () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  it('waits a random gap between behaviours and respects every cooldown', () => {
    const s = new IdleBehaviourScheduler(DRAGON_IDLES, { rng: seeded(7), gap: [4, 9] })
    const played: { name: string; t: number }[] = []
    for (let t = 0; t < 3600; t += 0.25) {
      const pick = s.next(t)
      if (pick) played.push({ name: pick, t })
    }
    expect(played.length).toBeGreaterThan(300)
    for (let i = 1; i < played.length; i++) expect(played[i]!.t - played[i - 1]!.t).toBeGreaterThanOrEqual(4)
    for (const entry of DRAGON_IDLES) {
      const times = played.filter((p) => p.name === entry.name).map((p) => p.t)
      for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(entry.cooldown)
    }
  })

  it('yawns and stretches are rare', () => {
    const s = new IdleBehaviourScheduler(DRAGON_IDLES, { rng: seeded(11), gap: [7, 14] })
    const counts: Record<string, number> = {}
    for (let t = 0; t < 7200; t += 0.25) {
      const pick = s.next(t)
      if (pick) counts[pick] = (counts[pick] ?? 0) + 1
    }
    const total = Object.values(counts).reduce((a, b) => a + b, 0)
    expect((counts.Yawn ?? 0) / total).toBeLessThan(0.1)
    expect((counts.Stretch ?? 0) / total).toBeLessThan(0.08)
    expect(counts.LookAround ?? 0).toBeGreaterThan(counts.Yawn ?? 0)
  })

  it('a section boost changes the odds and a zero weight excludes a behaviour', () => {
    const s = new IdleBehaviourScheduler(DRAGON_IDLES, { rng: seeded(3), gap: [1, 1] })
    for (let t = 1; t < 2000; t += 1) expect(['Yawn', 'Stretch']).not.toContain(s.next(t, { Yawn: 0, Stretch: 0 }))
  })

  it('defer() pushes the next pick out (an interaction just happened)', () => {
    const s = new IdleBehaviourScheduler(DRAGON_IDLES, { rng: () => 0, gap: [2, 2] })
    s.defer(0, 30)
    expect(s.next(10)).toBeNull()
    expect(s.next(31)).not.toBeNull()
  })
})

describe('choreography', () => {
  const vp = { width: 1440, height: 900, header: 64 }
  const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height })

  it('every page section has a behaviour, and every clip it names exists in the manifest', () => {
    const clips = new Set(manifest.dragon.clips.map((c) => c.name))
    for (const s of sections) expect(STAGE_BEHAVIOUR[s.id], s.id).toBeDefined()
    for (const b of Object.values(STAGE_BEHAVIOUR)) for (const clip of b.arrive ?? []) expect(clips.has(clip), clip).toBe(true)
    expect(behaviourFor('contact').rest).toBe('sleep')
    expect(behaviourFor('tech').rest).toBe('read')
  })

  it('root speeds match the manifest (no foot sliding)', () => {
    expect(ROOT_SPEED.Walk).toBe(manifest.dragon.root_speed_mps.Walk)
    expect(ROOT_SPEED.Run).toBe(manifest.dragon.root_speed_mps.Run)
  })

  it('the active stage is the last section whose top passed 45% of the viewport', () => {
    const list = [
      { id: 'home', top: -900 },
      { id: 'about', top: 300 },
      { id: 'experience', top: 1400 },
    ]
    expect(pickActive(list, vp)).toBe('about')
    expect(pickActive([{ id: 'home', top: 0 }, { id: 'about', top: 800 }], vp)).toBe('home')
  })

  it('a dragon always stands inside its stage box, sized to fit, on its side', () => {
    for (const box of [rect(40, 100, 400, 1400), rect(1000, -600, 420, 2000), rect(1100, 200, 300, 160), rect(20, 30, 112, 72)]) {
      for (const side of ['left', 'right', 'corner'] as const) {
        const a = anchorIn(box, side, vp, 300)
        const w = a.size * 1.25
        expect(a.y).toBeLessThanOrEqual(box.bottom + 0.01)
        expect(a.y - a.size).toBeGreaterThanOrEqual(box.top - 0.01)
        expect(a.x - w / 2).toBeGreaterThanOrEqual(box.left - 0.01)
        expect(a.x + w / 2).toBeLessThanOrEqual(box.right + 0.01)
        expect(a.size).toBeLessThanOrEqual(300)
      }
    }
  })

  it('in a tall box it stays beside the reading line while the box is in view (no pinning, inside the box)', () => {
    const a = anchorIn(rect(40, -500, 400, 2000), 'left', vp, 300)
    expect(a.y).toBeCloseTo(vp.height * 0.7)
    // the box is scrolling out at the top: the dragon goes with it
    const b = anchorIn(rect(40, -1800, 400, 2000), 'left', vp, 300)
    expect(b.y).toBeLessThanOrEqual(200)
  })

  it('travel: short sideways hops walk or run at the authored pace, cross-screen moves fly, flights stay short', () => {
    const at = (x: number, y: number) => ({ x, y, size: 275 })
    const walk = planTravel(at(300, 600), at(360, 600), { reduced: false, compact: false })
    expect(walk.mode).toBe('walk')
    // ground speed in model metres per second equals the root speed times the playback rate
    const metres = (60 * MODEL_HEIGHT) / 275
    expect(metres / walk.duration).toBeCloseTo(ROOT_SPEED.Walk * walk.timeScale, 5)
    const run = planTravel(at(300, 600), at(450, 620), { reduced: false, compact: false })
    expect(run.mode).toBe('run')
    expect(run.timeScale).toBeLessThanOrEqual(1.8)
    expect(planTravel(at(300, 600), at(1100, 400), { reduced: false, compact: false }).mode).toBe('fly')
    expect(planTravel(at(1100, -3000), at(300, 600), { reduced: false, compact: false }).duration).toBeLessThanOrEqual(1.6)
    expect(planTravel(at(300, 600), at(1100, 400), { reduced: true, compact: false }).mode).toBe('fade')
    expect(planTravel(at(300, 600), at(1100, 400), { reduced: false, compact: true }).mode).toBe('pop')
  })

  it('maxStep measures the biggest frame-to-frame jump', () => {
    expect(maxStep([{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 3, y: 5 }])).toBe(5)
    expect(maxStep([])).toBe(0)
  })
})

describe('the old first-visit flag (owner, 2026-12-07: the intro shows on every load)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('is deleted and never read or written again; blocked storage does not throw', async () => {
    const store = new Map<string, string>([['magic:intro-seen', '1'], ['magic:sound', 'off']])
    const reads: string[] = []
    const writes: string[] = []
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => (reads.push(k), store.get(k) ?? null),
        setItem: (k: string, v: string) => (writes.push(k), store.set(k, v)),
        removeItem: (k: string) => store.delete(k),
      },
    })
    const prefs = await import('../src/magic/prefs.ts')
    prefs.forgetIntroFlag()
    expect(store.has('magic:intro-seen'), 'the old key is gone').toBe(false)
    expect(store.get('magic:sound'), 'nothing else is touched').toBe('off')
    expect(reads).toEqual([])
    expect(writes).toEqual([])
    // the functions that read and wrote it are gone with it
    expect(Object.keys(prefs).filter((k) => /seen/i.test(k))).toEqual([])

    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('SecurityError')
      },
    })
    expect(() => {
      prefs.forgetIntroFlag()
    }).not.toThrow()
  })
})

describe('the phone intro jump (owner, 2026-12-07)', () => {
  /** introJump where the group is expected to fit (null fails the test) */
  const fits = (...args: Parameters<typeof introJump>): NonNullable<ReturnType<typeof introJump>> => {
    const j = introJump(...args)
    if (!j) throw new Error('expected the wizard and his label to fit')
    return j
  }
  // the hero place of the wizard and his cast box at 390 x 844 (measured in Edge)
  const slot = { left: 16, top: 432, width: 170, height: 312 }
  const cast = { left: 16, top: 432, width: 358, height: 312 }

  it('stands him in the middle, bigger than in the hero, with the label under him, all on screen', () => {
    const view = { width: 390, height: 844 }
    const j = fits(view, slot, cast)
    expect(j.scale).toBeGreaterThan(1)
    expect(j.scale).toBeLessThanOrEqual(1.35)
    const h = slot.height * j.scale
    const feet = slot.top + slot.height + j.y
    const centre = { x: slot.left + slot.width / 2 + j.x, y: feet - h / 2 }
    expect(Math.abs(centre.x - view.width / 2)).toBeLessThan(1)
    expect(Math.abs(centre.y - view.height / 2) / view.height).toBeLessThanOrEqual(0.08)
    expect(feet - h).toBeGreaterThanOrEqual(16)
    // the label's top centre: under his feet, across the middle
    expect(cast.top + j.hintY).toBeGreaterThan(feet)
    expect(cast.left + j.hintX).toBe(view.width / 2)
    expect(cast.top + j.hintY + 38).toBeLessThanOrEqual(view.height)
    expect(j.peak).toBeGreaterThan(0)
  })

  it('never shrinks him below the hero size, and keeps him inside a narrow or short screen', () => {
    for (const view of [{ width: 320, height: 568 }, { width: 360, height: 640 }, { width: 430, height: 932 }]) {
      const j = fits(view, slot, cast)
      expect(j.scale).toBeGreaterThanOrEqual(1)
      expect(slot.width * j.scale).toBeLessThanOrEqual(Math.max(slot.width, view.width - 32) + 0.001)
    }
  })

  // fix round 1 (2026-12-08): the group (him, the gap, the label) fits inside 16 px margins on every screen, phones
  // held sideways too, even when that means smaller than his hero size. Hero boxes measured in Edge at each size.
  it.each([
    { view: { width: 844, height: 360 }, slot: { left: 232, top: 410, width: 192, height: 352 }, cast: { left: 232, top: 410, width: 380, height: 352 }, below: true },
    { view: { width: 667, height: 375 }, slot: { left: 144, top: 353, width: 192, height: 352 }, cast: { left: 144, top: 353, width: 380, height: 352 }, below: true },
    { view: { width: 390, height: 844 }, slot: { left: 16, top: 432, width: 170, height: 312 }, cast: { left: 16, top: 432, width: 358, height: 312 }, below: false },
    { view: { width: 360, height: 780 }, slot: { left: 16, top: 487, width: 140, height: 257 }, cast: { left: 16, top: 487, width: 328, height: 257 }, below: false },
  ])('fits him and the label inside the margins at $view.width x $view.height', ({ view, slot: s, cast: c, below }) => {
    const j = fits(view, s, c)
    const h = s.height * j.scale
    const feet = s.top + s.height + j.y
    const head = feet - h
    const labelTop = c.top + j.hintY
    expect(head).toBeGreaterThanOrEqual(16)
    expect(labelTop).toBeGreaterThan(feet)
    expect(labelTop + 38).toBeLessThanOrEqual(view.height - 16 + 0.001)
    expect(s.width * j.scale).toBeLessThanOrEqual(view.width - 32 + 0.001)
    expect(Math.abs(s.left + s.width / 2 + j.x - view.width / 2)).toBeLessThan(1)
    // sideways he is smaller than in the hero; upright never
    if (below) expect(j.scale).toBeLessThan(1)
    else expect(j.scale).toBeGreaterThanOrEqual(1)
  })

  // fix round 2 (2026-12-08): where the group cannot fit at a usable size (under half his hero size, or a button
  // under 44 px) there is no jump: the intro is skipped (IntroOverlay). Hero boxes measured in Edge at each size:
  // at 390 x 130 the label's bottom was at 135 px with the old 0.2 floor; at 160 x 400 his box was 0 x 0.
  it.each([
    { view: { width: 390, height: 130 }, slot: { left: 16, top: 432, width: 170, height: 312 }, cast: { left: 16, top: 432, width: 358, height: 312 } },
    { view: { width: 160, height: 400 }, slot: { left: 16, top: 957, width: 0, height: 0 }, cast: { left: 16, top: 957, width: 128, height: 0 } },
  ])('gives no jump (the intro is skipped) at $view.width x $view.height', ({ view, slot: s, cast: c }) => {
    expect(introJump(view, s, c)).toBeNull()
    expect(introJump(view, s, c, 47)).toBeNull()
  })

  it('a usable size still gets its jump: never under half his hero size, his button never under 44 px', () => {
    for (const view of [{ width: 844, height: 360 }, { width: 667, height: 375 }, { width: 390, height: 844 }, { width: 360, height: 780 }]) {
      const j = fits(view, slot, cast)
      expect(j.scale).toBeGreaterThanOrEqual(MIN_JUMP_SCALE)
      expect(Math.min(slot.width, slot.height) * j.scale).toBeGreaterThanOrEqual(44)
    }
  })

  it('lands inside the jump, before it ends', () => {
    expect(JUMP_LAND_MS).toBeGreaterThan(JUMP_MS / 2)
    expect(JUMP_LAND_MS).toBeLessThan(JUMP_MS)
  })
})

describe('a page put back from the back/forward cache (fix round 1, 2026-12-08)', () => {
  it('closes an intro that was open, through Skip; a fresh pageshow or no intro is left alone', async () => {
    const { closeIntroOnRestore } = await import('../src/magic/IntroOverlay.tsx')
    const { magicBus, useMagic } = await import('../src/store/magic.ts')
    const sent: string[] = []
    const onSkip = (): void => {
      sent.push('skip')
    }
    magicBus.addEventListener('skip', onSkip)
    try {
      useMagic.getState().setIntro(true, false)
      useMagic.getState().setIntroLeaving(true)
      expect(closeIntroOnRestore({ persisted: false })).toBe(false)
      expect(useMagic.getState().introOpen).toBe(true)
      expect(sent).toEqual([])
      expect(closeIntroOnRestore({ persisted: true })).toBe(true)
      expect(useMagic.getState().introOpen).toBe(false)
      expect(useMagic.getState().introLeaving).toBe(false)
      expect(sent).toEqual(['skip'])
      // nothing open: nothing to do
      expect(closeIntroOnRestore({ persisted: true })).toBe(false)
      expect(sent).toEqual(['skip'])
    } finally {
      magicBus.removeEventListener('skip', onSkip)
      useMagic.getState().setIntro(false)
    }
  })
})
