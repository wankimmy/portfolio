/**
 * Scroll-scrubbed choreography, one per section. Rules (owner, 2026-12-06):
 * - scrubbed to the scroll position and reversible; no pinning anywhere;
 * - transforms and opacity only (the Knowledge stage also uses the clip-path the owner asked for);
 * - hidden start states are set here in JS only, so the prerendered HTML and a no-JS visit show everything;
 * - phones (< 48rem) get shorter, simpler moves; reduced motion gets none (the caller never runs this).
 *
 * Every trigger uses clamp() so an element near the end of the page still reaches its final state.
 */
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'

gsap.registerPlugin(ScrollTrigger, SplitText)

type Targets = Element | null | (Element | null)[]
interface Ctx {
  /** true on phones: shorter distances, no parallax, no line splitting */
  small: boolean
  scrub: number
  /** true from 64rem: room on the right (the stage column) for moves that come from that side */
  wide: boolean
}

const q = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T[] => [...root.querySelectorAll<T>(selector)]
const one = (selector: string): HTMLElement | null => document.querySelector<HTMLElement>(selector)

/** Drops missing elements, so a section without one of its parts animates the rest. */
const present = (targets: Targets): Element[] => (Array.isArray(targets) ? targets : [targets]).filter((t): t is Element => t !== null)

/** will-change only while a trigger is active, removed as soon as it is not. */
const layerHint =
  (targets: Targets) =>
  (self: ScrollTrigger): void => {
    const els = present(targets)
    if (els.length) gsap.set(els, { willChange: self.isActive ? 'transform, opacity' : 'auto' })
  }

/** A scrubbed from-to between two scroll positions of `trigger`. The `to` state is always the natural one. */
function scrubFrom(
  ctx: Ctx,
  targets: Targets,
  from: gsap.TweenVars,
  trigger: Element | null,
  opts: { start?: string; end?: string; stagger?: number; to?: gsap.TweenVars } = {},
): void {
  const els = present(targets)
  if (!trigger || els.length === 0) return
  const to: gsap.TweenVars = { x: 0, y: 0, xPercent: 0, yPercent: 0, scale: 1, opacity: 1, ease: 'power2.out', ...opts.to }
  for (const key of ['x', 'y', 'xPercent', 'yPercent', 'scale', 'opacity'] as const) {
    if (!(key in from)) Reflect.deleteProperty(to, key)
  }
  gsap.fromTo(els, from, {
    ...to,
    stagger: opts.stagger,
    scrollTrigger: {
      trigger,
      start: `clamp(${opts.start ?? 'top 88%'})`,
      end: `clamp(${opts.end ?? 'top 55%'})`,
      scrub: ctx.scrub,
      onToggle: layerHint(els),
    },
  })
}

/** Eyebrow, then heading, of a SectionHeader-style header. */
const headerParts = (sectionId: string): { eyebrow: HTMLElement | null; heading: HTMLElement | null } => ({
  eyebrow: one(`#${sectionId} header .eyebrow`),
  heading: one(`#${sectionId} h2`),
})

function hero(ctx: Ctx): void {
  const section = one('#home')
  const copy = one('[data-hero-copy]')
  const title = one('#hero-title')
  const stage = one('[data-stage="home"]')
  if (!section || !copy) return
  // scroll-out only: at the top of the page everything is in its natural place
  const tl = gsap.timeline({
    scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: ctx.scrub, onToggle: layerHint([copy, title, stage]) },
    defaults: { ease: 'none' },
  })
  tl.to(copy, { y: ctx.small ? -24 : -72 }, 0)
  if (title) tl.to(title, { scale: ctx.small ? 0.97 : 0.93, transformOrigin: 'left bottom' }, 0)
  if (stage && !ctx.small) tl.to(stage, { y: 64 }, 0)
}

function about(ctx: Ctx): void {
  const { eyebrow, heading } = headerParts('about')
  scrubFrom(ctx, eyebrow, { opacity: 0, y: 12 }, eyebrow, { end: 'top 70%' })
  if (heading && !ctx.small) {
    // the headline rises line by line out of a mask; re-split (and the tween rebuilt) on resize
    let lines: gsap.core.Tween | undefined
    SplitText.create(heading, {
      type: 'lines',
      mask: 'lines',
      autoSplit: true,
      onSplit: (self) => {
        lines?.revert()
        lines = gsap.fromTo(
          self.lines,
          { yPercent: 105 },
          {
            yPercent: 0,
            ease: 'power3.out',
            stagger: 0.15,
            scrollTrigger: { trigger: heading, start: 'clamp(top 88%)', end: 'clamp(top 50%)', scrub: ctx.scrub },
          },
        )
      },
    })
  } else {
    scrubFrom(ctx, heading, { opacity: 0, y: 20 }, heading)
  }
  const paragraphs = q('#about .space-y-5 > p')
  scrubFrom(ctx, paragraphs, { opacity: 0, y: ctx.small ? 14 : 28 }, paragraphs[0] ?? null, { stagger: 0.12, end: 'top 50%' })
  const principles = q('#about ul[aria-label="How I work"] > li')
  scrubFrom(ctx, principles, { opacity: 0, y: ctx.small ? 14 : 32 }, principles[0] ?? null, { stagger: 0.15, end: 'top 60%' })
  const glance = one('#about section[aria-labelledby="glance-title"]')
  scrubFrom(ctx, glance, { opacity: 0, y: ctx.small ? 20 : 48, scale: ctx.small ? 1 : 0.97 }, glance, { end: 'top 60%' })
}

function experience(ctx: Ctx): void {
  const { eyebrow, heading } = headerParts('experience')
  scrubFrom(ctx, [eyebrow, heading], { opacity: 0, x: ctx.small ? -16 : -48 }, heading, { stagger: 0.1 })

  // the timeline draws itself as the visitor reads down it
  const list = one('#experience ol')
  const line = one('[data-timeline-line]')
  if (list && line) {
    gsap.fromTo(
      line,
      { scaleY: 0 },
      { scaleY: 1, ease: 'none', scrollTrigger: { trigger: list, start: 'clamp(top 75%)', end: 'clamp(bottom 65%)', scrub: ctx.scrub } },
    )
  }
  // each milestone arrives as the line reaches it, from alternating sides
  q('#experience ol > li').forEach((item, i) => {
    const dot = item.querySelector('[data-timeline-dot]')
    const card = item.querySelector('details')
    // from the right only when the stage column leaves room there; otherwise it would pass the viewport edge
    const side = ctx.wide && i % 2 === 1 ? 1 : -1
    scrubFrom(ctx, dot, { scale: 0, opacity: 0 }, item, { start: 'top 82%', end: 'top 68%' })
    scrubFrom(ctx, card, { opacity: 0, x: side * (ctx.small ? 14 : 44) }, item, { start: 'top 88%', end: 'top 64%' })
  })
}

function skills(ctx: Ctx): void {
  const { eyebrow, heading } = headerParts('tech')
  scrubFrom(ctx, [eyebrow, heading], { opacity: 0, y: ctx.small ? 14 : 30 }, heading, { stagger: 0.12 })
  // groups cascade in; their chips rise in a staggered wave
  for (const group of q('#tech [data-reveal]')) {
    const title = group.querySelector('h3')
    const chips = q('li', group)
    scrubFrom(ctx, title, { opacity: 0, y: 16 }, group, { start: 'top 88%', end: 'top 70%' })
    scrubFrom(ctx, chips, { opacity: 0, y: ctx.small ? 12 : 26, scale: ctx.small ? 1 : 0.9 }, group, {
      start: 'top 86%',
      end: 'top 52%',
      stagger: ctx.small ? 0.02 : 0.04,
    })
  }
}

function knowledge(ctx: Ctx): void {
  const { eyebrow, heading } = headerParts('star-map')
  const subtitle = one('#star-map header p:last-child')
  // the heading tracks in from the left (never from the right: no sideways overflow on phones)
  scrubFrom(ctx, [eyebrow, heading, subtitle], { opacity: 0, x: ctx.small ? -20 : -72 }, heading, { stagger: 0.1, end: 'top 50%' })
  // the graph stage opens out: a soft clip-path reveal while it scales up. Only its frost background moves:
  // a transform or clip on the stage itself would trap the graph shell under the WebGL canvas (src/three/README.md)
  const stage = one('[data-graph-bg]')
  if (stage) {
    gsap.fromTo(
      stage,
      { scale: 0.92, clipPath: ctx.small ? 'inset(4% 4% 4% 4% round 24px)' : 'inset(10% 8% 10% 8% round 24px)' },
      {
        scale: 1,
        clipPath: 'inset(0% 0% 0% 0% round 24px)',
        ease: 'power2.out',
        scrollTrigger: { trigger: stage, start: 'clamp(top 92%)', end: 'clamp(top 45%)', scrub: ctx.scrub, onToggle: layerHint(stage) },
        // the final state carries no clip, so nothing is cut once it has opened
        onComplete: () => {
          gsap.set(stage, { clearProps: 'clipPath' })
        },
      },
    )
  }
  for (const group of q('#star-map section[id^="group-"]')) {
    scrubFrom(ctx, group, { opacity: 0, y: ctx.small ? 12 : 24 }, group, { start: 'top 92%', end: 'top 72%' })
  }
}

function projects(ctx: Ctx): void {
  const { eyebrow, heading } = headerParts('projects')
  scrubFrom(ctx, [eyebrow, heading], { opacity: 0, y: ctx.small ? 14 : 24, scale: ctx.small ? 1 : 0.97 }, heading, { stagger: 0.1 })
  for (const item of q('#projects li[id^="project-"]')) {
    const frame = item.querySelector<HTMLElement>('[data-project-frame]')
    const image = item.querySelector<HTMLElement>('[data-parallax]')
    const text = item.querySelector<HTMLElement>(':scope > div:last-child')
    scrubFrom(ctx, frame, { opacity: 0, scale: 0.94 }, item, { start: 'top 90%', end: 'top 55%' })
    scrubFrom(ctx, text, { opacity: 0, y: ctx.small ? 16 : 36 }, item, { start: 'top 85%', end: 'top 50%' })
    if (image && frame && !ctx.small) {
      // the screenshot drifts slower than its frame; scaled up so its edges never show
      gsap.fromTo(
        image,
        { yPercent: -5, scale: 1.12 },
        { yPercent: 5, scale: 1.12, ease: 'none', scrollTrigger: { trigger: frame, start: 'top bottom', end: 'bottom top', scrub: true } },
      )
    }
  }
}

function services(ctx: Ctx): void {
  const { eyebrow, heading } = headerParts('services')
  const intro = one('#services header p:last-child')
  scrubFrom(ctx, [eyebrow, heading, intro], { opacity: 0, y: ctx.small ? 14 : 28 }, heading, { stagger: 0.12 })
  const items = q('#services ul > li')
  // a staggered rise, row by row
  scrubFrom(ctx, items, { opacity: 0, y: ctx.small ? 18 : 56 }, one('#services ul'), {
    start: 'top 88%',
    end: 'bottom 85%',
    stagger: 0.12,
  })
}

function pricing(ctx: Ctx): void {
  const { eyebrow, heading } = headerParts('pricing')
  scrubFrom(ctx, [eyebrow, heading], { opacity: 0, y: 18 }, heading, { stagger: 0.1 })
  // the cards lift into place, the popular one last
  const cards = q('#pricing ul > li')
  scrubFrom(ctx, cards, { opacity: 0, y: ctx.small ? 20 : 64 }, one('#pricing ul'), { start: 'top 90%', end: 'top 45%', stagger: 0.1 })
  const care = q('#pricing [data-reveal]:not(li)')
  scrubFrom(ctx, care, { opacity: 0, y: 20 }, care[0] ?? null, { start: 'top 92%', end: 'top 75%' })
}

function certificates(ctx: Ctx): void {
  const { eyebrow, heading } = headerParts('certificates')
  scrubFrom(ctx, [eyebrow, heading], { opacity: 0, y: 18 }, heading, { stagger: 0.1 })
  // each credential row slides in from the left
  const rows = q('#certificates ul > li')
  scrubFrom(ctx, rows, { opacity: 0, x: ctx.small ? -16 : -56 }, one('#certificates ul'), { start: 'top 88%', end: 'bottom 80%', stagger: 0.12 })
}

function contact(ctx: Ctx): void {
  const eyebrow = one('#contact .eyebrow')
  const heading = one('#contact-title')
  scrubFrom(ctx, eyebrow, { opacity: 0, y: 12 }, heading, { end: 'top 70%' })
  // the headline grows into place
  scrubFrom(ctx, heading, { opacity: 0, scale: ctx.small ? 0.96 : 0.86 }, heading, {
    start: 'top 92%',
    end: 'top 55%',
    to: { transformOrigin: 'left bottom' },
  })
  const settle = one('[data-footer-settle]')
  scrubFrom(ctx, settle, { opacity: 0, y: ctx.small ? 14 : 32 }, settle, { start: 'top 98%', end: 'top 70%' })
}

/** Builds every section's motion inside a matchMedia context, so it reverts on breakpoint or preference change. */
export function buildSectionMotion(): gsap.MatchMedia {
  const media = gsap.matchMedia()
  media.add(
    {
      wide: '(min-width: 64rem) and (prefers-reduced-motion: no-preference)',
      large: '(min-width: 48rem) and (max-width: 63.99rem) and (prefers-reduced-motion: no-preference)',
      small: '(max-width: 47.99rem) and (prefers-reduced-motion: no-preference)',
    },
    (context) => {
      const conditions = context.conditions ?? {}
      if (!conditions.wide && !conditions.large && !conditions.small) return
      const ctx: Ctx = { small: Boolean(conditions.small), wide: Boolean(conditions.wide), scrub: conditions.small ? 0.6 : 0.9 }
      for (const build of [hero, about, experience, skills, knowledge, projects, services, pricing, certificates, contact]) build(ctx)
    },
  )
  return media
}
