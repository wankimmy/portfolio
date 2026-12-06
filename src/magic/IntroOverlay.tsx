/**
 * Scene 01, the Awakening: the white first-visit layer (main chunk, plain DOM). The 3D wizard is drawn by the
 * persistent canvas between this layer's white background and its controls (z-index in styles.css), standing
 * on the [data-magic-wizard] button's box.
 *
 * - A modal dialog while it is open: the rest of the page is inert (out of the tab order and the accessibility tree),
 *   and Tab and Shift+Tab cycle between Skip and the wizard. The page itself is still prerendered and crawlable, and
 *   the layer is short-lived (Skip, Escape, scrolling, or the end of the summoning close it).
 * - When it starts to fade out (the dragon flies to the hero), it stops being modal at once: no aria-modal, the
 *   layer itself is inert, the page is no longer inert, and focus is back on the page. It stays mounted only for
 *   the fade (the CSS already lets clicks through to the page).
 * - The wizard is a real button: click, tap, Enter or Space starts the summoning. "Skip intro" is a visible,
 *   focusable button; Escape skips too. During the summoning a click anywhere jumps to the end; scrolling the
 *   wheel or a touch drag at any point skips (the visitor wants to read).
 * - While the wizard loads it shows a light loading state; MagicHost auto-skips after a few seconds.
 * - Focus moves into the layer when it opens and returns to the page when the fade starts or the layer closes.
 */
import { useEffect, useRef } from 'react'
import { sendMagic, useMagic } from '../store/magic.ts'
import { markIntroSeen } from './prefs.ts'

/** Closes the layer from the DOM side too, so Skip works even before the 3D side listens. */
export function skipIntro(): void {
  sendMagic('skip')
  if (useMagic.getState().introOpen) {
    markIntroSeen()
    useMagic.getState().setIntro(false)
  }
}

/** Focus back to where it was before the layer opened, else the main landmark. */
function focusPage(before: HTMLElement | null): void {
  const back = before?.isConnected ? before : document.getElementById('main')
  back?.focus({ preventScroll: true })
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

export function IntroOverlay() {
  const loading = useMagic((s) => s.introLoading)
  const phase = useMagic((s) => s.phase)
  const leaving = useMagic((s) => s.introLeaving)
  const modal = !leaving
  const summoning = phase === 'summoning'
  const bgRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const before = useRef<HTMLElement | null>(null)
  const returned = useRef(false)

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
      if (!returned.current) focusPage(before.current)
    }
  }, [])
  useEffect(() => {
    if (!leaving || returned.current) return
    returned.current = true
    const active = document.activeElement
    if (!active || active === document.body || dialogRef.current?.contains(active)) focusPage(before.current)
  }, [leaving])

  // Escape skips; wheel and touch drags skip (never hijack scrolling: the visitor wants the page)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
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
      skipIntro()
    }
    // during the summoning a click or tap anywhere jumps to the end state
    const onPress = (): void => {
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

  return (
    <>
      <div ref={bgRef} className="magic-intro-bg" aria-hidden="true" />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal={modal ? 'true' : undefined}
        inert={!modal}
        aria-labelledby="magic-intro-title"
        aria-describedby="magic-intro-hint"
        className="magic-intro-ui"
        data-magic-intro={phase}
      >
        <h2 id="magic-intro-title" className="sr-only">
          Intro: a wizard summons Frosty the ice dragon
        </h2>
        <button
          type="button"
          className="magic-skip btn btn-secondary"
          onClick={() => {
            skipIntro()
          }}
        >
          Skip intro
        </button>
        <button
          type="button"
          data-magic-wizard=""
          className="magic-wizard"
          disabled={loading || summoning}
          aria-label="Begin the magic: the wizard summons the dragon"
          onClick={() => {
            sendMagic('begin')
          }}
        >
          {loading && <span className="magic-loading" aria-hidden="true" />}
        </button>
        <p id="magic-intro-hint" className="magic-hint" aria-live="polite">
          {loading ? 'Preparing the magic…' : summoning ? '' : 'Click to begin the magic.'}
        </p>
      </div>
    </>
  )
}
