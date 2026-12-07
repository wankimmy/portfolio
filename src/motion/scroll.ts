/**
 * The one smooth-scroll loop for the whole site. Lenis is driven by GSAP's ticker and feeds ScrollTrigger,
 * so there is a single requestAnimationFrame loop. The 3D phase (ScrollDirector) must reuse `getLenis()`
 * and the same ScrollTrigger instead of starting its own loop.
 *
 * - Off under prefers-reduced-motion (checked live): native scrolling, no Lenis.
 * - Feel: a weighted wheel (a low lerp, so the page carries a little after the wheel stops) and nothing else:
 *   no snapping, no pinning, no scroll hijack. Touch scrolling is the browser's own.
 * - In-page anchors (the hero link, the seal, the skip link, "Back to top") glide through Lenis on the site's expo-out ease, for a time
 *   that grows with the distance, land below the header (html scroll-padding-top), update the URL and move
 *   focus to the target, as a native anchor jump would.
 * - Keyboard scrolling (Space, Page Up/Down, arrows, Home/End) stays native; Lenis follows it.
 * - Any scroll that is not Lenis's own (a key, Tab moving focus, find-in-page, scrollIntoView) ends a glide
 *   that is still running. Lenis alone ignores native scrolling while it animates and pulls the page back.
 * - Panels marked data-lenis-prevent (the chat) scroll natively.
 */
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

gsap.registerPlugin(ScrollTrigger)

let lenis: Lenis | null = null

/** Wheel weight: the share of the remaining distance covered each frame (lower is heavier). */
const LERP = 0.085
/** Anchor glides: seconds, by distance, between these two. */
const GLIDE_MIN = 0.9
const GLIDE_MAX = 1.5
/** Keys that scroll the page or move focus (which scrolls to it). */
const SCROLL_KEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])
/** The site's one ease (styles.css --ease-out-expo), as a function of 0..1. */
const expoOut = (t: number): number => (t >= 1 ? 1 : 1 - 2 ** (-10 * t))

/** The running Lenis instance, or null (reduced motion, or not started yet). */
export const getLenis = (): Lenis | null => lenis

/**
 * Scroll to an element, a selector or a pixel offset: smooth through Lenis when it runs, native otherwise.
 * Elements land under the sticky header: both Lenis and the browser apply the html scroll-padding-top
 * (styles.css), so no extra offset is added here.
 */
export function scrollTo(target: string | HTMLElement | number, options: { immediate?: boolean; offset?: number } = {}): void {
  const offset = options.offset ?? 0
  const el = typeof target === 'number' ? null : typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target
  if (lenis) {
    // measured from the real scroll position: Lenis's own element lookup uses its cached position, which is
    // stale if the page moved natively just before (keyboard, find-in-page, a test runner's scroll)
    const padding = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
    const top = el ? el.getBoundingClientRect().top + window.scrollY - padding : typeof target === 'number' ? target : null
    if (top === null) return
    const to = top + offset
    // farther targets take a little longer, so a long jump does not blur past and a short one does not drag
    const screens = Math.abs(to - window.scrollY) / Math.max(1, window.innerHeight)
    const duration = Math.min(GLIDE_MAX, GLIDE_MIN + screens * 0.12)
    lenis.scrollTo(to, { immediate: options.immediate, duration, easing: expoOut })
    return
  }
  const behavior = options.immediate ? 'instant' : 'smooth'
  if (typeof target === 'number') window.scrollTo({ top: target + offset, behavior })
  else el?.scrollIntoView({ behavior, block: 'start' })
}

/** Same-page anchor links scroll through Lenis; the URL and keyboard focus follow, like a native jump. */
function onAnchorClick(event: MouseEvent): void {
  if (!lenis || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href*="#"]')
  if (!link || link.target === '_blank') return
  const url = new URL(link.href)
  if (url.origin !== location.origin || url.pathname !== location.pathname || !url.hash) return
  const target = document.getElementById(decodeURIComponent(url.hash.slice(1)))
  if (!target) return

  event.preventDefault()
  scrollTo(target)
  if (location.hash !== url.hash) history.pushState(null, '', url.hash)
  // move the focus start point, so the next Tab continues inside the target (the skip link, a section link)
  if (!target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1')
    target.setAttribute('data-anchor-target', '')
  }
  target.focus({ preventScroll: true })
}

/** Starts Lenis and wires it to ScrollTrigger. Returns a cleanup function. */
export function startSmoothScroll(): () => void {
  if (lenis || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => undefined

  const instance = new Lenis({ autoRaf: false, lerp: LERP, smoothWheel: true, anchors: false })
  lenis = instance
  instance.on('scroll', () => {
    ScrollTrigger.update()
  })
  const tick = (time: number): void => {
    instance.raf(time * 1000)
  }
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)
  document.addEventListener('click', onAnchorClick)

  // A glide gives way to the visitor. Before a scroll or focus key acts, and when the page has moved somewhere
  // Lenis did not put it (find-in-page, scrollIntoView, focus), the glide ends where the page is now.
  // Lenis's own reset: it stops the animation and takes the page's position as its own. (scrollTo(here) does
  // nothing when "here" is the glide's target, so a jump that landed exactly there was pulled back.)
  const settleHere = (): void => {
    instance.reset()
  }
  const onKey = (event: KeyboardEvent): void => {
    if (instance.isScrolling === 'smooth' && SCROLL_KEYS.has(event.key)) settleHere()
  }
  const onScroll = (): void => {
    if (instance.isScrolling === 'smooth' && Math.abs(window.scrollY - instance.animatedScroll) > 2) settleHere()
  }
  document.addEventListener('keydown', onKey, true)
  window.addEventListener('scroll', onScroll, { passive: true })

  // the visitor switches on reduced motion mid-visit: hand scrolling back to the browser
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const stop = (): void => {
    reduced.removeEventListener('change', onReduced)
    document.removeEventListener('click', onAnchorClick)
    document.removeEventListener('keydown', onKey, true)
    window.removeEventListener('scroll', onScroll)
    gsap.ticker.remove(tick)
    instance.destroy()
    lenis = null
  }
  const onReduced = (): void => {
    if (reduced.matches) stop()
  }
  reduced.addEventListener('change', onReduced)
  return stop
}
