/** The night sky and the wand's magic (owner, 2026-12-28): the star field, the trail, the colours and the gate. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { startPointerFx } from '../src/sky/startPointerFx.ts'
import { makeStars, STAR_COUNT, starPath } from '../src/sky/stars.ts'
import { burst, BURST, MAX_LIFE, MAX_PARTICLES, move, newTrail, SPAWN_EVERY, SPAWN_PER_MOVE, step } from '../src/sky/trail.ts'

describe('star field', () => {
  const stars = makeStars()
  it('is the same every time, inside the window', () => {
    expect(stars).toHaveLength(STAR_COUNT)
    expect(makeStars()).toEqual(stars)
    for (const s of stars) {
      expect(s.x).toBeGreaterThanOrEqual(0)
      expect(s.x).toBeLessThanOrEqual(100)
      expect(s.y).toBeGreaterThanOrEqual(0)
      expect(s.y).toBeLessThanOrEqual(100)
      expect(s.r).toBeGreaterThan(0)
      expect(s.r).toBeLessThanOrEqual(1.7)
    }
  })
  it('is denser at the top and has more than one size and brightness', () => {
    const half = stars.filter((s) => s.y < 50).length
    const quarter = stars.filter((s) => s.y < 25).length
    expect(half).toBeGreaterThan(STAR_COUNT * 0.55)
    expect(quarter).toBeGreaterThan(STAR_COUNT * 0.3)
    expect(new Set(stars.map((s) => s.r)).size).toBeGreaterThan(5)
    expect(new Set(stars.map((s) => s.tier))).toEqual(new Set([0, 1]))
    expect(stars.some((s) => s.spark)).toBe(true)
  })
  it('draws a closed four-point star', () => {
    expect(starPath(5)).toMatch(/^M0 -5Q.*5 0Q.*0 5Q.*-5 0Q.*0 -5Z$/)
  })
})

describe('wand trail', () => {
  const next = (): number => 0.5
  it('drops one particle per stretch of travel, a few at most per move, and keeps the rest', () => {
    const trail = newTrail()
    move(trail, 0, 0, SPAWN_EVERY - 1, 0, next)
    expect(trail.particles).toHaveLength(0)
    move(trail, SPAWN_EVERY - 1, 0, SPAWN_EVERY + 1, 0, next)
    expect(trail.particles).toHaveLength(1)
    move(trail, 0, 0, 1000, 0, next)
    expect(trail.particles).toHaveLength(1 + SPAWN_PER_MOVE)
  })
  it('never holds more than the cap, and every particle is gone within the longest life', () => {
    const trail = newTrail()
    for (let i = 0; i < 40; i++) burst(trail, 10, 10)
    expect(trail.particles).toHaveLength(MAX_PARTICLES)
    expect(MAX_LIFE).toBeLessThan(1)
    let t = 0
    while (step(trail, 1 / 60) > 0) t += 1 / 60
    expect(t).toBeLessThanOrEqual(MAX_LIFE)
  })
  it('a click throws a ring outward', () => {
    const trail = newTrail()
    burst(trail, 100, 100, next)
    expect(trail.particles).toHaveLength(BURST)
    step(trail, 0.1)
    for (const p of trail.particles) expect(Math.hypot(p.x - 100, p.y - 100)).toBeGreaterThan(2)
  })
})

const lum = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)

describe('sky colours', () => {
  const css = readFileSync(join('src', 'styles.css'), 'utf8')
  const dark = /:root\[data-theme='dark'\] \{([^}]+)\}/.exec(css)?.[1] ?? ''
  const light = /@theme static \{([\s\S]+?)\n\}/.exec(css)?.[1] ?? ''
  const token = (block: string, name: string): string => new RegExp(`--color-${name}: (#[0-9a-f]{6});`).exec(block)?.[1] ?? ''

  it('text over any star of the field still passes AA, in both themes (tone is large text only: 3:1)', () => {
    for (const [theme, block] of [
      ['light', light],
      ['dark', dark],
    ] as const) {
      for (const star of ['star', 'star-dim']) {
        const ground = token(block, star)
        expect(ground, `${theme} ${star}`).not.toBe('')
        for (const text of ['ink', 'soft', 'blue']) expect(contrast(token(block, text), ground), `${theme}: ${text} on ${star}`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(token(block, 'tone'), ground), `${theme}: tone on ${star}`).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('the dark ground is near black with a little blue, and it is the same everywhere it is repeated', () => {
    const ground = token(dark, 'white')
    expect(ground).not.toBe('#000000')
    expect(lum(ground)).toBeLessThan(0.005)
    expect(parseInt(ground.slice(5), 16)).toBeGreaterThan(parseInt(ground.slice(1, 3), 16))
    expect(readFileSync(join('public', 'theme-init.js'), 'utf8')).toContain(`'${ground}'`)
    expect(readFileSync(join('src', 'content', 'logos.ts'), 'utf8')).toContain(`const NIGHT = '${ground}'`)
    expect(readFileSync(join('src', 'graph', 'palette.ts'), 'utf8')).toContain(`ground: '${ground}'`)
  })

  it('the light veil over white is exactly the mist', () => {
    const [, r, g, b, a] = /--color-veil: rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)/.exec(light) ?? []
    const over = [r, g, b].map((c) => Math.round(Number(c) * Number(a) + 255 * (1 - Number(a))))
    expect(`#${over.map((c) => c.toString(16).padStart(2, '0')).join('')}`).toBe(token(light, 'mist'))
  })
})

describe('the magic waits for a mouse (startPointerFx)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })
  function page(reduced: boolean) {
    const target = new EventTarget()
    const media = Object.assign(new EventTarget(), { matches: reduced })
    vi.stubGlobal('window', Object.assign(target, { matchMedia: () => media }))
    const stop = vi.fn()
    const create = vi.fn(() => stop)
    const load = vi.fn(() => Promise.resolve({ createPointerFx: create }))
    const move = (pointerType: string): void => {
      target.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType }))
    }
    const reduce = (on: boolean): void => {
      media.matches = on
      media.dispatchEvent(new Event('change'))
    }
    const off = startPointerFx(load)
    return { move, reduce, load, create, stop, off }
  }
  const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0))

  it('a touch or a pen loads nothing; the first mouse move loads it once', async () => {
    const p = page(false)
    p.move('touch')
    p.move('pen')
    expect(p.load).not.toHaveBeenCalled()
    p.move('mouse')
    p.move('mouse')
    await settle()
    expect(p.load).toHaveBeenCalledTimes(1)
    expect(p.create).toHaveBeenCalledTimes(1)
    p.off()
    expect(p.stop).toHaveBeenCalledTimes(1)
  })

  it('reduced motion: nothing loads; turned off it comes with the next move, turned on it goes at once', async () => {
    const p = page(true)
    p.move('mouse')
    expect(p.load).not.toHaveBeenCalled()
    p.reduce(false)
    p.move('mouse')
    await settle()
    expect(p.create).toHaveBeenCalledTimes(1)
    p.reduce(true)
    expect(p.stop).toHaveBeenCalledTimes(1)
    p.move('mouse')
    await settle()
    expect(p.create).toHaveBeenCalledTimes(1)
  })

  it('reduced motion on and off again while the chunk is on its way: one magic, not two', async () => {
    const p = page(false)
    p.move('mouse')
    p.reduce(true)
    p.reduce(false)
    await settle()
    p.move('mouse')
    await settle()
    expect(p.create).toHaveBeenCalledTimes(1)
  })

  it('reduced motion turned on while the chunk is on its way: nothing is made', async () => {
    const p = page(false)
    p.move('mouse')
    p.reduce(true)
    await settle()
    expect(p.create).not.toHaveBeenCalled()
  })
})
