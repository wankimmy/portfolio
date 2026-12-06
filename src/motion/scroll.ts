/**
 * The one smooth-scroll loop for the whole site. Lenis is driven by GSAP's ticker and feeds ScrollTrigger,
 * so there is a single requestAnimationFrame loop. The 3D phase (ScrollDirector) must reuse `getLenis()`
 * and the same ScrollTrigger instead of starting its own loop.
 *
 * - Off under prefers-reduced-motion (checked live): native scrolling, no Lenis.
 * - In-page anchors (nav, skip link, "Back to top") scroll through Lenis, update the URL and move focus to
 *   the target, as a native anchor jump would.
 * - Keyboard scrolling (Space, Page Up/Down, arrows, Home/End) stays native; Lenis follows it.
 * - Panels marked data-lenis-prevent (chat, mobile menu) scroll natively.
 */
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

gsap.registerPlugin(ScrollTrigger)

let lenis: Lenis | null = null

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
    if (top !== null) lenis.scrollTo(top + offset, { immediate: options.immediate, duration: 1.1 })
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
  // move the focus start point, so the next Tab continues inside the target (skip link, nav)
  if (!target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1')
    target.setAttribute('data-anchor-target', '')
  }
  target.focus({ preventScroll: true })
}

/** Starts Lenis and wires it to ScrollTrigger. Returns a cleanup function. */
export function startSmoothScroll(): () => void {
  if (lenis || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => undefined

  const instance = new Lenis({ autoRaf: false, lerp: 0.1, smoothWheel: true, anchors: false })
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

  // the open mobile menu locks the page (html.menu-open): pause Lenis with it
  const html = document.documentElement
  const lock = new MutationObserver(() => {
    if (html.classList.contains('menu-open')) instance.stop()
    else instance.start()
  })
  lock.observe(html, { attributes: true, attributeFilter: ['class'] })

  // the visitor switches on reduced motion mid-visit: hand scrolling back to the browser
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const stop = (): void => {
    lock.disconnect()
    reduced.removeEventListener('change', onReduced)
    document.removeEventListener('click', onAnchorClick)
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
