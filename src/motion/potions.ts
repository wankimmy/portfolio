/**
 * The potion pop-out of the Knowledge topic groups (owner, 2026-12-07). When a group that has not been seen yet
 * scrolls into view, its cork pops, a few small stars rise, and its tiles fly out of the bottle mouth to their
 * places, a little past them and back, each with a small tilt that settles. A click or Enter on a potion (a real
 * button, src/sections/Knowledge.tsx) plays its group's pop-out again.
 *
 * Rules:
 * - The tiles are in the server HTML in their final places. Nothing here changes the layout: a tile is moved with
 *   a transform from the bottle mouth to where it already stands (measured when its burst starts), and shown with
 *   opacity. Links, their order and their text never change.
 * - By itself: once a page load for each group, never on a loop, never tied to the scroll position and never
 *   blocking it. All the automatic bursts of a page load share one budget of 5 s of motion (./budget.ts); a
 *   group that comes into view when its burst no longer fits shows its tiles in place, its potion open. The
 *   paces below are sized so that all six groups fit, also when each comes into view alone.
 * - A replay is the visitor's own action: it is not counted, it plays one group at a time, and a new click
 *   starts it again from the mouth. It is at most 1.9 s from 48rem and 1.15 s on phones.
 * - A burst never runs unseen: when the tab goes to the background or the group leaves the view it ends at once,
 *   its tiles in place. A group that comes into view in a hidden tab opens without a burst.
 * - A group already on screen when this layer starts (a deep link to the tiles) keeps its tiles as they are:
 *   they are never hidden. Its potion just opens.
 * - Focus is never on something invisible or in flight: a tile that takes focus (Tab, a link from the graph)
 *   before its group was seen, or in the middle of its burst, ends that at once and stands in its place.
 * - Then everything is still, and nothing inline is left: the tiles' style attributes are removed, and the cork
 *   and the stars are moved by the stylesheet alone (src/styles.css, [data-potion='bursting']), so GSAP never
 *   writes on an SVG part. The group is marked data-potion="open".
 * - Not run at all under reduced motion (the caller, src/motion/index.ts) and with Save-Data (here): the potions
 *   stay corked and the tiles stay where the page has them. The same without JavaScript. A click on a potion
 *   then takes its cork off at once (src/store/potions.ts).
 *
 * States of a group, on [data-potion-group] as data-potion: none (never touched), "corked" (waiting, its tiles
 * hidden), "bursting", "open". src/styles.css hides the tiles of a corked group, plays the cork and the stars of
 * a bursting one (after the delay of its place in the row, data-potion-row) and draws the open potion without
 * its cork, so a waiting tile carries nothing inline. While a group is bursting its tiles are not where they
 * stand: ScrollDirector takes the whole list as taken ground then.
 */
import { gsap } from 'gsap'
import { potionShake } from '../store/potions.ts'
import { savesData } from '../three/capability.ts'
import { claim, newBudget, release } from './budget.ts'

const STATE = 'data-potion'
const ROW = 'data-potion-row'
const GROUPS = '#skills [data-potion-group]'

/** phones, two columns (48rem to 64rem), three columns */
export type PotionSize = 'small' | 'mid' | 'wide'

interface Pace {
  /** the cork is out before the first tile leaves (s) */
  lead: number
  /** one tile's flight (s) */
  fly: number
  /** the most time between two tiles leaving (s) */
  gap: number
  /** all the tiles have left by this time after the first (s) */
  spread: number
}
/**
 * By itself. A burst is lead + spread + fly at most, and groups of one row start ROW_GAP apart: two rows of three
 * take 2 x 2.14 s, three rows of two 3 x 1.57 s, six single groups 6 x 0.76 s. All under the budget of 5 s.
 */
const AUTO: Record<PotionSize, Pace> = {
  wide: { lead: 0.25, fly: 0.8, gap: 0.06, spread: 0.85 },
  mid: { lead: 0.2, fly: 0.7, gap: 0.05, spread: 0.55 },
  small: { lead: 0.1, fly: 0.42, gap: 0.03, spread: 0.24 },
}
/** Asked for by the visitor: the full pop-out, as it was first built. */
const REPLAY: Record<PotionSize, Pace> = {
  wide: { lead: 0.25, fly: 0.8, gap: 0.06, spread: 0.85 },
  mid: { lead: 0.25, fly: 0.8, gap: 0.06, spread: 0.85 },
  small: { lead: 0.15, fly: 0.55, gap: 0.04, spread: 0.45 },
}
/** groups that come into view together start this far apart (s), three of them at most */
const ROW_GAP = 0.12
/** the cork and the stars (the stylesheet's animations: 0.04 s, five stars 0.03 s apart, 0.6 s each) */
const ART_S = 0.76

/** the automatic bursts of this page load (the layer is rebuilt on a breakpoint: the budget is not) */
const budget = newBudget()
const clock = (): number => performance.now() / 1000

const tilesOf = (group: Element): HTMLElement[] => [...group.querySelectorAll<HTMLElement>('.topic-tile')]
const onScreen = (el: Element): boolean => {
  const r = el.getBoundingClientRect()
  return r.bottom > 0 && r.top < window.innerHeight
}

interface Run {
  tl: gsap.core.Timeline
  tiles: HTMLElement[]
  /** counted in the budget to this time (s), or null for a replay */
  until: number | null
}

/** Starts the pop-out for the groups on the page. Returns its undo (the motion layer is rebuilt on a breakpoint). */
export function buildPotions(size: PotionSize): () => void {
  const groups = [...document.querySelectorAll<HTMLElement>(GROUPS)]
  if (groups.length === 0 || savesData() || !('IntersectionObserver' in window)) return () => undefined
  const running = new Map<Element, Run>()

  /** The end state, at once: tiles where the page has them, the potion open, nothing inline left. */
  const open = (group: Element): void => {
    const run = running.get(group)
    if (run) {
      running.delete(group)
      run.tl.kill()
      if (run.until !== null) release(budget, clock(), run.until)
      if (run.tiles.length > 0) gsap.set(run.tiles, { clearProps: 'all' })
      // as the server sent them: no style attribute is left behind
      for (const tile of run.tiles) tile.removeAttribute('style')
    }
    gone.unobserve(group)
    group.removeAttribute(ROW)
    group.setAttribute(STATE, 'open')
  }

  /**
   * The cork and the stars, and with `fly` the tiles too. `row`: its place among the groups that came into view
   * together (they start ROW_GAP apart). `auto`: it started by itself, so it must fit the budget.
   */
  const burst = (group: Element, row: number, fly: boolean, pace: Pace, auto: boolean): void => {
    // (a burst that still runs here is started again: first its end state, so the tiles are measured in place)
    const again = running.has(group)
    if (again) open(group)
    const tiles = fly ? tilesOf(group) : []
    const mouth = group.querySelector('[data-potion-mouth]')?.getBoundingClientRect()
    const each = tiles.length > 1 ? Math.min(pace.gap, pace.spread / (tiles.length - 1)) : 0
    const length = Math.max(ART_S, tiles.length > 0 && mouth ? pace.lead + each * (tiles.length - 1) + pace.fly : 0)
    const delay = row * ROW_GAP
    const now = clock()
    // never unseen, and by itself only while the budget holds: else the end state, with no motion
    if (document.hidden || (auto && !claim(budget, now, now + delay + length))) {
      open(group)
      return
    }
    // the stylesheet plays the cork and the stars from the moment the state is set (a burst that was cut short just
    // now: the page takes in its end first, so they play from the start)
    if (again) void (group as HTMLElement).offsetWidth
    group.setAttribute(ROW, String(row))
    group.setAttribute(STATE, 'bursting')
    const tl = gsap.timeline({
      delay,
      onComplete: () => {
        open(group)
      },
    })
    running.set(group, { tl, tiles, until: auto ? now + delay + length : null })
    gone.observe(group)
    // (the timeline is as long as the burst, also when no tile flies)
    tl.to({}, { duration: length }, 0)
    if (tiles.length === 0 || !mouth) return
    // from the bottle mouth to where each tile stands now (measured here: no transform is on them)
    const mx = mouth.left + mouth.width / 2
    const my = mouth.top
    const from = tiles.map((tile) => {
      const r = tile.getBoundingClientRect()
      return { x: mx - (r.left + r.width / 2), y: my - (r.top + r.height / 2) }
    })
    const at = (i: number): { x: number; y: number } => from[i] ?? { x: 0, y: 0 }
    // (hidden by the stylesheet while corked: from here on, by the tween)
    gsap.set(tiles, { opacity: 0, willChange: 'transform, opacity' })
    // sideways it eases straight in; up and down, its size and its tilt go a little past and come back
    tl.fromTo(tiles, { x: (i: number) => at(i).x }, { x: 0, duration: pace.fly, ease: 'expo.out', stagger: each }, pace.lead)
    tl.fromTo(
      tiles,
      { y: (i: number) => at(i).y, scale: 0.2, rotation: (i: number) => (i % 2 === 0 ? -1 : 1) * (12 + ((i * 7) % 10)) },
      { y: 0, scale: 1, rotation: 0, duration: pace.fly, ease: 'back.out(1.3)', stagger: each },
      pace.lead,
    )
    tl.fromTo(tiles, { opacity: 0 }, { opacity: 1, duration: 0.16, ease: 'none', stagger: each }, pace.lead)
  }

  const seen = new IntersectionObserver(
    (entries) => {
      let k = 0
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        seen.unobserve(entry.target)
        if (entry.target.getAttribute(STATE) === 'corked') burst(entry.target, Math.min(2, k++), true, AUTO[size], true)
      }
    },
    // a group counts as seen once it is a little way into the window from below
    { rootMargin: '0px 0px -12% 0px' },
  )
  /** a bursting group that leaves the view: its burst ends there */
  const gone = new IntersectionObserver((entries) => {
    for (const entry of entries) if (!entry.isIntersecting && running.has(entry.target)) open(entry.target)
  })

  for (const group of groups) {
    const state = group.getAttribute(STATE)
    // played already this page load (this layer was rebuilt, or the visitor shook it before the layer came)
    if (state === 'open') continue
    if (onScreen(group)) {
      burst(group, 0, false, AUTO[size], true)
      continue
    }
    group.setAttribute(STATE, 'corked')
    seen.observe(group)
  }

  // focus on a tile: never on one that is hidden or in flight
  const onFocus = (event: FocusEvent): void => {
    const tile = event.target instanceof Element ? event.target.closest('.topic-tile') : null
    const group = tile?.closest(GROUPS)
    const state = group?.getAttribute(STATE)
    if (!group || (state !== 'corked' && state !== 'bursting')) return
    seen.unobserve(group)
    open(group)
  }
  const onHide = (): void => {
    if (document.hidden) for (const group of [...running.keys()]) open(group)
  }
  document.addEventListener('focusin', onFocus)
  document.addEventListener('visibilitychange', onHide)

  // the visitor shook a potion: its pop-out again, one group at a time
  potionShake.replay = (group) => {
    if (!groups.includes(group as HTMLElement)) return
    for (const [other, run] of [...running]) if (other !== group && run.until === null) open(other)
    seen.unobserve(group)
    burst(group, 0, true, REPLAY[size], false)
  }

  return () => {
    seen.disconnect()
    document.removeEventListener('focusin', onFocus)
    document.removeEventListener('visibilitychange', onHide)
    potionShake.replay = null
    for (const group of groups) {
      const state = group.getAttribute(STATE)
      if (state === 'bursting') open(group)
      else if (state === 'corked') group.removeAttribute(STATE)
    }
    gone.disconnect()
  }
}
