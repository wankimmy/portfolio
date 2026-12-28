/**
 * The star field behind the page: the same list for the still (NightSky.tsx, prerendered) and for the glow near the
 * wand (pointerFx.ts). A seeded generator, so both and every build agree. No imports: it can be tested on its own.
 */
export interface Star {
  /** % of the viewport's width and height */
  x: number
  y: number
  /** radius, px */
  r: number
  /** 0 = dim, 1 = brighter (both stay dark enough that text over them passes AA, see DESIGN.md) */
  tier: 0 | 1
  /** drawn as a small four-point star instead of a dot */
  spark: boolean
}

export const STAR_COUNT = 170
export const STAR_SEED = 2812

/** mulberry32: a small seeded generator, 0 <= n < 1 */
export function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const round = (n: number): number => Math.round(n * 10) / 10

export function makeStars(count = STAR_COUNT, seed = STAR_SEED): Star[] {
  const next = random(seed)
  return Array.from({ length: count }, (_, i) => {
    const x = round(next() * 100)
    // the power pulls them toward the top: denser there, thinner lower down
    const y = round(next() ** 1.6 * 100)
    const spark = i % 17 === 0
    const tier = next() > 0.62 ? 1 : 0
    const r = round(0.6 + next() ** 2 * 1.1)
    return { x, y, r, tier, spark }
  })
}

/** The four-point star around (0, 0) with arms of `s` px (the site's one drawn mark, as a path). */
export function starPath(s: number): string {
  const k = round(s * 0.18)
  return `M0 ${String(-s)}Q${String(k)} ${String(-k)} ${String(s)} 0Q${String(k)} ${String(k)} 0 ${String(s)}Q${String(-k)} ${String(k)} ${String(-s)} 0Q${String(-k)} ${String(-k)} 0 ${String(-s)}Z`
}
