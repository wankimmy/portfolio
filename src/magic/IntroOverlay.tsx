/**
 * The intro layer, on every load of the home page (owner, 2026-12-07; main chunk, plain DOM): a white layer over
 * the page with the wizard standing exactly where he stands in the hero, the hero's skill words gathered faintly
 * around him, and the label beside him reading "Click to begin the magic." On a phone or a small tablet
 * (< 64rem) he waits big in the middle of the screen with the label under him instead; on the click he casts
 * the spell there and then jumps down to his hero place (introJump in choreography.ts, the keyframes in
 * styles.css, the store's introJump flag). The 3D wizard is drawn by the persistent canvas between this layer's
 * white background and its controls (z-index in styles.css), in the [data-magic-wizard] button's box.
 *
 * - It copies the hero's own layout (the same classes, placed on the hero's own boxes), so when the layer fades
 *   the page underneath is already in the same place and nothing jumps. On a short window the cast is lifted to
 *   fit and glides down to its place as the layer leaves.
 * - Before the click the layer shows only the wizard, the label and Skip (owner, 2026-12-07): the copy of the
 *   hero's logos and stars waits unseen. On the cast (store: introCast) they burst out of the staff's orb with
 *   the summoning's stars and fly to where the hero's own stand, and the label takes the hero's own text; then
 *   the layer fades (introLeaving) while Frosty flies down onto that label.
 * - A modal dialog while it is open: the rest of the page is inert (out of the tab order and the accessibility tree),
 *   and Tab and Shift+Tab cycle between Skip and the wizard. The page itself is still prerendered and crawlable, and
 *   the layer is short-lived (Skip, Escape, scrolling, or the end of the summoning close it).
 * - When it starts to fade out, it stops being modal at once: no aria-modal, the layer itself is inert, the page is
 *   no longer inert, and focus is back on the page. It stays mounted only for the fade.
 * - The wizard is a real button: click, tap, Enter or Space starts the summoning. "Skip intro" is a visible,
 *   focusable button; Escape skips too. During the summoning a click anywhere jumps to the end; scrolling the
 *   wheel or a touch drag at any point skips (the visitor wants to read).
 * - While the wizard loads the button shows his still render as a light 2D wait (owner, 2026-12-10: it must never
 *   look frozen): he breathes, the staff's crystal glows and the site's stars drift up from it, and the label's
 *   dots pulse. CSS only (the magic-wait rules in styles.css), transform and opacity, and none of it moves under
 *   reduced motion. It goes with the still when the 3D wizard is drawn; MagicHost auto-skips after a few seconds.
 * - Focus moves into the layer when it opens and returns to the page when the fade starts or the layer closes:
 *   to what had it before ("Replay the magic"), else to the first stop of the page, the skip link (focusPage).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { sticker } from '../components/Sticker.tsx'
import { hero } from '../content/profile.ts'
import { HeroDecor } from '../sections/Hero.tsx'
import { live, sendMagic, useMagic } from '../store/magic.ts'
import { introJump, JUMP_MS, type IntroJump } from './choreography.ts'
import { isCompact } from './prefs.ts'

/** The stars that drift up from the staff's crystal while the wizard loads (each one's path is in styles.css). */
const SPARKS = [1, 2, 3, 4, 5] as const
/**
 * How long the wait stays after the wizard has loaded: the 3D wizard is drawn in the same step that ends the load
 * (MagicRig.showIntro), so the still, its glow and its stars stay mounted this long and fade out on the
 * html.magic-wizard opacity rules (--duration-hover, 200ms) instead of vanishing in one frame.
 */
const WAIT_FADE_MS = 260

/** Closes the layer from the DOM side too, so Skip works even before the 3D side listens. */
export function skipIntro(): void {
  sendMagic('skip')
  if (useMagic.getState().introOpen) useMagic.getState().setIntro(false)
}

/**
 * A page put back from the back/forward cache (`pageshow` with `persisted`) comes back as it was left, intro and
 * all, frozen mid-summoning. Back and Forward never show the intro (round 7), so it goes straight to its end
 * state: the same path as Skip, which releases the inert page, the scroll lock and the focus (fix round 1,
 * 2026-12-08). Returns whether it closed one.
 */
export function closeIntroOnRestore(e: { persisted: boolean }): boolean {
  if (!e.persisted || !useMagic.getState().introOpen) return false
  skipIntro()
  return true
}

/**
 * Focus back to where it was before the layer opened ("Replay the magic"). On a load nothing had focus: then to
 * the first stop of the page, the skip link, so Tab goes on through the header and into the content as it does
 * on a load without the intro (round 7: it went to the main landmark, and Tab skipped the header).
 *
 * The skip link shows itself while it has focus, on top of the seal. A visitor who left the intro with a key
 * (`byKey`) sees it, as after any Tab. One who left with the mouse, the wheel or a touch has the focus there too
 * but is not shown the link until a key is pressed: it is see-through and lets clicks pass until then.
 */
function focusPage(before: HTMLElement | null, byKey: boolean): void {
  if (before?.isConnected) {
    before.focus({ preventScroll: true })
    return
  }
  const skip = document.querySelector<HTMLElement>('a[href="#main"]')
  if (!skip) {
    document.getElementById('main')?.focus({ preventScroll: true })
    return
  }
  skip.focus({ preventScroll: true })
  if (byKey) return
  // (through the CSSOM, which the page's CSP allows; see the note on the layout effect below)
  skip.style.setProperty('opacity', '0')
  skip.style.setProperty('pointer-events', 'none')
  const show = (): void => {
    skip.style.removeProperty('opacity')
    skip.style.removeProperty('pointer-events')
    window.removeEventListener('keydown', show, true)
    skip.removeEventListener('blur', show)
  }
  window.addEventListener('keydown', show, true)
  skip.addEventListener('blur', show)
}

/**
 * Makes every other child of the layer's parent (the app root) inert, including children added later; returns the
 * undo, which releases only what it changed.
 */
function inertSiblings(own: HTMLElement[]): () => void {
  const root = own[0]?.parentElement
  if (!root) return () => undefined
  const changed: HTMLElement[] = []
  const mark = (): void => {
    for (const el of root.children) {
      if (!(el instanceof HTMLElement) || own.includes(el) || el.inert) continue
      el.inert = true
      changed.push(el)
    }
  }
  mark()
  const watch = new MutationObserver(mark)
  watch.observe(root, { childList: true })
  return () => {
    watch.disconnect()
    for (const el of changed) el.inert = false
  }
}

interface Box {
  left: number
  top: number
  width: number
  height: number
}

interface Layout {
  /** the hero's cast box (the wizard and his label) and its stage (the floating words), in viewport px */
  cast: Box
  stage: Box
  /** how far the cast is lifted so the wizard fits in this window (px, 0 when the hero's own place fits) */
  lift: number
  /** phones and small tablets: he waits in the middle of the screen and jumps down to the hero place */
  jump: IntroJump | null
}

/** Reads the hero's boxes, so the layer can stand exactly on them. 'too-small': a phone screen where the wizard and
 * his label cannot fit at a usable size (introJump), so the intro is skipped. */
function measure(): Layout | null | 'too-small' {
  const castEl = document.querySelector('[data-hero-cast]')
  const stageEl = document.querySelector('[data-hero-stage]')
  const slotEl = document.querySelector('[data-wizard-slot]')
  if (!castEl || !stageEl || !slotEl) return null
  const c = castEl.getBoundingClientRect()
  const s = stageEl.getBoundingClientRect()
  const box = (r: DOMRect): Box => ({ left: r.left, top: r.top, width: r.width, height: r.height })
  // phones: the cast stays on the hero's own place (the jump ends there) and the wizard is moved to the middle
  if (isCompact()) {
    // (the label's height as drawn, tilt included, so the group fits the screen's height to the pixel)
    const hint = document.getElementById('magic-intro-hint')?.getBoundingClientRect().height ?? 0
    const jump = introJump({ width: window.innerWidth, height: window.innerHeight }, box(slotEl.getBoundingClientRect()), box(c), hint > 0 ? hint : undefined)
    if (!jump) return 'too-small'
    return { cast: box(c), stage: box(s), lift: 0, jump }
  }
  // the whole wizard on screen: his feet above the bottom edge first, then his hat below the top
  const lowest = window.innerHeight - 16 - c.height
  const top = Math.max(Math.min(c.top, lowest), Math.min(16, lowest))
  return { cast: box(c), stage: box(s), lift: c.top - top, jump: null }
}

export function IntroOverlay() {
  const loading = useMagic((s) => s.introLoading)
  const phase = useMagic((s) => s.phase)
  const leaving = useMagic((s) => s.introLeaving)
  const cast = useMagic((s) => s.introCast)
  const jumping = useMagic((s) => s.introJump)
  const modal = !leaving
  const summoning = phase === 'summoning'
  const bgRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const castRef = useRef<HTMLDivElement>(null)
  const wizardRef = useRef<HTMLButtonElement>(null)
  const before = useRef<HTMLElement | null>(null)
  const returned = useRef(false)
  /** the visitor's last input here was a key (not the mouse, the wheel or a touch): focusPage shows the skip link */
  const byKey = useRef(false)
  const [layout, setLayout] = useState<Layout | null>(null)
  // the wait lingers for its fade once the load ends (set while rendering, React's way to follow a prop change)
  const [wasLoading, setWasLoading] = useState(loading)
  const [lingering, setLingering] = useState(false)
  if (loading !== wasLoading) {
    setWasLoading(loading)
    setLingering(!loading)
  }
  useEffect(() => {
    if (!lingering) return undefined
    const timer = setTimeout(() => {
      setLingering(false)
    }, WAIT_FADE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [lingering])
  const waiting = loading || lingering

  // stand on the hero's own boxes (again when the window changes, and once the fonts have settled the layout)
  useLayoutEffect(() => {
    const place = (): void => {
      const next = measure()
      // fix round 2 (2026-12-08): no room for the wizard and his label: straight to the hero, the same path as Skip
      if (next === 'too-small') skipIntro()
      else setLayout(next)
    }
    place()
    window.addEventListener('resize', place)
    void document.fonts.ready.then(place)
    return () => {
      window.removeEventListener('resize', place)
    }
  }, [])

  // while modal, everything else in the app root is inert (also what mounts later, such as the canvas). Declared
  // before the focus effects: on close React runs cleanups in this order, so the page is no longer inert when focus
  // goes back to it (an inert element cannot take focus)
  useEffect(() => {
    if (!modal || !bgRef.current || !dialogRef.current) return undefined
    return inertSiblings([bgRef.current, dialogRef.current])
  }, [modal])

  // focus: into the layer on open (the dialog itself: no ring on the big wizard button for mouse visitors; Enter
  // or Space starts the summoning from there, Tab reaches the wizard button and Skip), back to the page when the
  // fade starts or, at the latest, when the layer closes
  useEffect(() => {
    const active = document.activeElement
    before.current = active instanceof HTMLElement && active !== document.body ? active : null
    dialogRef.current?.focus({ preventScroll: true })
    return () => {
      if (!returned.current) focusPage(before.current, byKey.current)
    }
  }, [])
  useEffect(() => {
    if (!leaving || returned.current) return
    returned.current = true
    const active = document.activeElement
    if (!active || active === document.body || dialogRef.current?.contains(active)) focusPage(before.current, byKey.current)
  }, [leaving])

  // Escape skips; wheel and touch drags skip (never hijack scrolling: the visitor wants the page)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      byKey.current = true
      if (e.key === 'Escape') {
        e.preventDefault()
        skipIntro()
      } else if (e.key === 'Tab' && !useMagic.getState().introLeaving) {
        // focus stays in the layer while it is open: Tab and Shift+Tab cycle between Skip and the wizard
        const items = [...(dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? [])]
        if (items.length === 0) return
        e.preventDefault()
        const at = items.indexOf(document.activeElement as HTMLButtonElement)
        const step = e.shiftKey ? -1 : 1
        const next = at < 0 ? items[e.shiftKey ? items.length - 1 : 0] : items[(at + step + items.length) % items.length]
        next?.focus()
      } else if ((e.key === 'Enter' || e.key === ' ') && e.target === dialogRef.current && !useMagic.getState().introLoading) {
        e.preventDefault()
        sendMagic('begin')
      }
    }
    const onScrollIntent = (): void => {
      byKey.current = false
      skipIntro()
    }
    // during the summoning a click or tap anywhere jumps to the end state
    const onPress = (): void => {
      byKey.current = false
      if (useMagic.getState().phase === 'summoning') skipIntro()
    }
    document.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPress, { passive: true })
    window.addEventListener('wheel', onScrollIntent, { passive: true })
    window.addEventListener('touchmove', onScrollIntent, { passive: true })
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('wheel', onScrollIntent)
      window.removeEventListener('touchmove', onScrollIntent)
      window.removeEventListener('pointerdown', onPress)
    }
  }, [])

  // The cast: each logo and star of the copy is given its way from the orb to its place (--ox, --oy; the
  // magic-burst keyframes in styles.css fly it back along it). Written as the flag is set, inside the store's own
  // update: before React draws the cast class, so the animation starts with them (the rig notes the orb's
  // screen point just before it sets the flag)
  useEffect(
    () =>
      useMagic.subscribe((s, before) => {
        if (!s.introCast || before.introCast) return
        const box = live.wizard.box
        const orb = live.wizard.orb ?? (box.w > 0 ? { x: box.x + box.w * 0.2, y: box.y + box.h * 0.2 } : null)
        if (!orb) return
        for (const el of stageRef.current?.querySelectorAll<HTMLElement>('[data-hero-word]') ?? []) {
          const r = el.getBoundingClientRect()
          if (r.width === 0) continue
          el.style.setProperty('--ox', `${String(Math.round(orb.x - (r.left + r.width / 2)))}px`)
          el.style.setProperty('--oy', `${String(Math.round(orb.y - (r.top + r.height / 2)))}px`)
        }
      }),
    [],
  )

  // Where the two copies stand is measured at run time, so it cannot be a stylesheet class: it is written through
  // the CSSOM (element.style.setProperty), which the page's CSP (style-src 'self') allows; no style attribute is
  // ever rendered. Lifted to fit the window while it waits; back on the hero's own place as the layer leaves
  // (CSS glides --lift).
  useLayoutEffect(() => {
    if (!layout) return
    const put = (el: HTMLElement | null, box: Box, height: boolean): void => {
      if (!el) return
      el.style.setProperty('--lift', `${String(leaving ? 0 : -layout.lift)}px`)
      el.style.setProperty('left', `${String(box.left)}px`)
      el.style.setProperty('top', `${String(box.top)}px`)
      el.style.setProperty('width', `${String(box.width)}px`)
      if (height) el.style.setProperty('height', `${String(box.height)}px`)
    }
    put(stageRef.current, layout.stage, true)
    put(castRef.current, layout.cast, false)
    // phones: the wizard in the middle and the label under him, until the jump (CSS) brings him to the hero place
    const cast = castRef.current
    const wizard = wizardRef.current
    const j = layout.jump
    if (!cast || !wizard) return
    for (const [name, value] of [
      ['--jx', `${String(j?.x ?? 0)}px`],
      ['--jy', `${String(j?.y ?? 0)}px`],
      ['--js', String(j?.scale ?? 1)],
      ['--jh', `${String(j?.peak ?? 0)}px`],
      ['--jump-ms', `${String(JUMP_MS)}ms`],
    ] as const)
      wizard.style.setProperty(name, value)
    if (j) {
      cast.style.setProperty('--hint-x', `${String(j.hintX)}px`)
      cast.style.setProperty('--hint-y', `${String(j.hintY)}px`)
    }
  }, [layout, leaving])

  return (
    <>
      <div ref={bgRef} className={`magic-intro-bg ${cast ? 'is-cast' : ''}`} aria-hidden="true">
        {layout && (
          <div ref={stageRef} className="hero-stage magic-stage-copy">
            <HeroDecor />
          </div>
        )}
      </div>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal={modal ? 'true' : undefined}
        inert={!modal}
        aria-labelledby="magic-intro-title"
        aria-describedby="magic-intro-hint"
        className={`magic-intro-ui ${jumping ? 'is-jumping' : ''}`}
        data-magic-intro={phase}
      >
        <h2 id="magic-intro-title" className="sr-only">
          Intro: a wizard summons Frosty the ice dragon
        </h2>
        <button
          type="button"
          className={sticker({ className: 'magic-skip' })}
          onClick={() => {
            skipIntro()
          }}
        >
          Skip intro
        </button>
        <div ref={castRef} className="hero-cast magic-cast">
          <button
            ref={wizardRef}
            type="button"
            data-magic-wizard=""
            className="hero-wizard magic-wizard"
            disabled={loading || summoning}
            aria-label="Begin the magic: the wizard summons the dragon"
            onClick={() => {
              sendMagic('begin')
            }}
          >
            {waiting && (
              <>
                {/* the crystal's glow, behind the still; the stars in front of it. Decoration: the label says it */}
                <span className="magic-wait-glow" aria-hidden="true" />
                <img src={`/images/fallback/wizard-cutout.webp?v=${__CHARACTER_VERSION__}`} alt="" width={508} height={931} className="cut magic-wait-still" />
                <span className="magic-wait-sparks" aria-hidden="true">
                  {SPARKS.map((n) => (
                    <i key={n} className="star" />
                  ))}
                </span>
              </>
            )}
          </button>
          {/* the label beside him: the call to click, then the hero's own label, which Frosty lands on */}
          <p id="magic-intro-hint" className={sticker({ tilt: 'r3', className: 'hero-hi' })} aria-live="polite">
            {loading ? (
              // one inline child (the sticker is a flex box with a gap); three dots that pulse in turn, the same width
              // at every step, so the label never shifts
              <span>
                Preparing the magic
                <span className="magic-dots" aria-hidden="true">
                  <span>.</span>
                  <span>.</span>
                  <span>.</span>
                </span>
              </span>
            ) : summoning ? (
              hero.availability
            ) : (
              'Click to begin the magic.'
            )}
          </p>
        </div>
      </div>
    </>
  )
}
