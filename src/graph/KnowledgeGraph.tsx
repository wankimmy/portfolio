/**
 * Knowledge Universe island (main chunk, no three.js). Owns the stage box, keyboard navigation, the settle-in,
 * the detail panel and the URL sync. The 3D part (GraphView, three.js, r3f-forcegraph) is a lazy chunk loaded
 * when the stage nears the viewport and the persistent canvas is available; without it (no WebGL, saved data,
 * an error) the topic list under the graph and the panel still work.
 *
 * Only the graph (owner, 2026-12-07): no search, no filter chips, no zoom or fullscreen buttons, no help line.
 * It runs from edge to edge of the window, with no frame, and fades into the page's white at its edges. It turns
 * slowly for a few seconds when it first comes into view (never under reduced motion), then stands still: after
 * that it moves only when it is dragged, hovered or driven from the keyboard. The wheel always scrolls the page.
 *
 * Layering (see src/three/README.md): the stage area [data-graph-bg] (no frame: the page's white) sits under the fixed canvas
 * (z-20); the shell [data-graph-shell] sits above it (z-22) with a transparent viewport, so the graph shows
 * through while labels, the tooltip and the panel stay above the graph.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { ErrorBoundary } from '../components/ErrorBoundary.tsx'
import { categoryLabel, getNode, graph, neighbours, nodesByCategory } from '../knowledge/graph.ts'
import { useQuality } from '../store/quality.ts'
import { DetailPanel } from './DetailPanel.tsx'
import { focusReturn, useGraph } from './state.ts'
import { isCategoryVisible } from './store.ts'
import { useUrlSync } from './useUrlSync.ts'

const GraphView = lazy(() => import('./GraphView.tsx'))

/** A media query, false on the server and during hydration. */
function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const mq = window.matchMedia(query)
      mq.addEventListener('change', notify)
      return () => {
        mq.removeEventListener('change', notify)
      }
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

const noopSubscribe = (): (() => void) => () => undefined
/** true once hydrated on the client (the server render and the first client render agree on false) */
const useHydrated = (): boolean =>
  useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  )

/** The settle-in: how long after coming into view the graph may turn (its reveal takes the first 1.3 s of it). */
const SETTLE_MS = 4200
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Some part of the element's box is on screen (and it is rendered at all). */
function onScreen(el: Element): boolean {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth
}

/**
 * Nothing fixed or sticky (the header, the chat button) sits over the middle of the element's on-screen part.
 * An element scrolled under the sticky header is on screen by its box, yet its focus ring is hidden.
 */
function uncovered(el: Element): boolean {
  const r = el.getBoundingClientRect()
  const x = (Math.max(r.left, 0) + Math.min(r.right, window.innerWidth)) / 2
  const y = (Math.max(r.top, 0) + Math.min(r.bottom, window.innerHeight)) / 2
  const hit = document.elementFromPoint(x, y)
  if (!hit) return false
  // walk up from what is on top to the first ancestor that holds the element: a fixed or sticky layer on the way covers it
  for (let a: Element | null = hit; a && !a.contains(el); a = a.parentElement) {
    const position = getComputedStyle(a).position
    if (position === 'fixed' || position === 'sticky') return false
  }
  return true
}

/**
 * Where focus goes when the panel closes. The invoker (search box, list link, the graph) when it is on screen.
 * The sheet stays open while the page scrolls, so the invoker can be thousands of px away: focusing it there
 * leaves the keyboard user's focus off screen (preventScroll) or yanks the page to it (without). Then: the
 * graph if it is on screen, else the first focusable on screen in the section under the middle of the
 * screen, else the focusable on screen nearest that middle. "On screen" excludes anything under the sticky
 * header or another fixed layer.
 */
function returnFocus(invoker: HTMLElement | null, graphViewport: HTMLElement | null): HTMLElement | null {
  const usable = (el: Element | null | undefined): el is HTMLElement =>
    el instanceof HTMLElement && el.isConnected && !el.closest('[data-graph-sheet], [inert], [aria-hidden="true"]') && onScreen(el) && uncovered(el)
  if (usable(invoker)) return invoker
  if (usable(graphViewport)) return graphViewport
  const cx = window.innerWidth / 2
  const cy = window.innerHeight / 2
  const section = document.elementFromPoint(cx, cy)?.closest('section')
  const inSection = section ? [...section.querySelectorAll(FOCUSABLE)].find(usable) : undefined
  if (inSection) return inSection
  let best: HTMLElement | null = null
  let bestD = Infinity
  for (const el of document.querySelectorAll(FOCUSABLE)) {
    if (!usable(el)) continue
    const r = el.getBoundingClientRect()
    const d = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy)
    if (d < bestD) {
      bestD = d
      best = el
    }
  }
  return best
}

const LIST_ORDER = nodesByCategory().flatMap((g) => g.nodes.map((n) => n.id))
/** Connected ids, from the one neighbour helper the detail panel uses too (src/knowledge/graph.ts). */
const neighboursOf = (id: string): string[] => neighbours(id).map((n) => n.node.id)

export function KnowledgeGraph() {
  useUrlSync()
  const mounted = useHydrated()
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const desktop = useMedia('(min-width: 64rem)')
  const canvas = useQuality((s) => s.canvas)
  const want = useQuality((s) => s.want)
  const selectedId = useGraph((s) => s.selectedId)
  const explore = useGraph((s) => s.explore)
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null)
  const wrapper = useRef<HTMLDivElement>(null)
  const shell = useRef<HTMLDivElement | null>(null)
  const settled = useRef(false)
  /** the settle-in: waiting for the graph to come into view, turning, or over (data-settle on the shell) */
  const [settle, setSettle] = useState<'wait' | 'turn' | 'done'>('wait')
  const [near, setNear] = useState(false)
  const [live, setLive] = useState(false)
  const [announce, setAnnounce] = useState('')

  const has3D = canvas !== 'unavailable' && canvas !== 'error'
  const ready3D = live && has3D

  // the settle-in: once, when the drawn graph is well in view, it turns slowly for a few seconds and then stands
  // still (the store's autoRotate is the turn; GraphScene asks for frames only while something moves)
  useEffect(() => {
    const el = wrapper.current
    if (!ready3D || reduced || settled.current || !el) return undefined
    let timer = 0
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e || e.intersectionRatio < 0.55 || settled.current) return
        settled.current = true
        io.disconnect()
        useGraph.getState().setAutoRotate(true)
        setSettle('turn')
        timer = window.setTimeout(() => {
          useGraph.getState().setAutoRotate(false)
          setSettle('done')
        }, SETTLE_MS)
      },
      { threshold: [0.55] },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      window.clearTimeout(timer)
      useGraph.getState().setAutoRotate(false)
    }
  }, [ready3D, reduced])

  // a drag on empty space turns the graph: GraphView switches explore on for it (the camera's own gesture; Frosty
  // steps aside for it). It ends with the press. The wheel is the page's all the while: nothing here takes it
  useEffect(() => {
    if (!explore) return undefined
    const end = (): void => {
      useGraph.getState().exitExplore()
    }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }, [explore])

  // load the 3D part when the stage nears the viewport
  useEffect(() => {
    const el = wrapper.current
    if (!el) return
    const nearIo = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setNear(true)
          want()
          nearIo.disconnect()
        }
      },
      { rootMargin: '900px 0px' },
    )
    nearIo.observe(el)
    return () => {
      nearIo.disconnect()
    }
  }, [want])

  // phones: the bottom sheet covers the lower half of the screen, so a new selection made from the graph,
  // a topic tile or the keyboard brings the stage's top under the header, where the lifted node stays in view
  useEffect(
    () =>
      useGraph.subscribe((s, prev) => {
        if (!s.selectedId || s.selectedId === prev.selectedId || s.navSource !== 'ui') return
        if (window.matchMedia('(min-width: 64rem)').matches) return
        const stage = wrapper.current
        if (!stage) return
        const pad = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
        const top = stage.getBoundingClientRect().top + window.scrollY - pad
        if (Math.abs(window.scrollY - top) < 8) return
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        window.scrollTo({ top, behavior: reduce ? 'instant' : 'smooth' })
      }),
    [],
  )

  // announce selections for screen readers
  useEffect(
    () =>
      useGraph.subscribe((s, prev) => {
        const node = s.selectedId && s.selectedId !== prev.selectedId ? getNode(s.selectedId) : undefined
        if (node) setAnnounce(`${node.label}, ${categoryLabel(node.category)}. ${String(neighboursOf(node.id).length)} connections. Details open.`)
      }),
    [],
  )

  const closePanel = useCallback(() => {
    useGraph.getState().deselect()
    requestAnimationFrame(() => {
      // measured after the panel is gone; preventScroll: closing never moves the page
      returnFocus(focusReturn.el, viewport)?.focus({ preventScroll: true })
    })
  }, [viewport])

  // Escape closes the panel
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const s = useGraph.getState()
      const active = document.activeElement
      const inside =
        active === document.body ||
        (active instanceof Node && (shell.current?.contains(active) || document.querySelector('[data-graph-sheet]')?.contains(active)))
      if (s.selectedId && inside) {
        e.preventDefault()
        closePanel()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [closePanel])

  const onViewportKey = (e: ReactKeyboardEvent<HTMLDivElement>): void => {
    const s = useGraph.getState()
    const visible = (id: string): boolean => {
      const n = getNode(id)
      return !!n && isCategoryVisible(s, n.category)
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      const ring = (s.selectedId ? neighboursOf(s.selectedId) : LIST_ORDER).filter(visible)
      if (ring.length === 0) {
        setAnnounce('No connected topics.')
        return
      }
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
      const at = s.cursorId ? ring.indexOf(s.cursorId) : -1
      const next = ring[(at + step + ring.length) % ring.length] ?? ring[0]
      if (!next) return
      s.setCursor(next)
      const node = getNode(next)
      if (node) {
        setAnnounce(
          `${node.label}, ${categoryLabel(node.category)}. ${String(ring.indexOf(next) + 1)} of ${String(ring.length)}${s.selectedId ? ' connections' : ''}. Press Enter to open.`,
        )
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (s.cursorId && s.cursorId !== s.selectedId) {
        e.preventDefault()
        focusReturn.el = e.currentTarget
        s.select(s.cursorId)
      }
    } else if (e.key === '+' || e.key === '=') {
      s.camera('zoomIn')
    } else if (e.key === '-') {
      s.camera('zoomOut')
    } else if (e.key === '0') {
      s.camera('reset')
    }
  }

  const panelOpen = selectedId !== null && getNode(selectedId) !== undefined
  // The sheet stays mounted while a node is selected: closing it on scroll unmounted the focused panel and
  // dropped keyboard focus to <body>. It is fixed to the bottom of the screen, so it is always in reach.
  const sheetOpen = mounted && panelOpen && !desktop

  const shellNode = (
    <div
      ref={shell}
      data-graph-shell
      data-ready={ready3D || undefined}
      data-settle={reduced ? 'done' : settle}
      data-explore={explore || undefined}
      className="relative z-[22] flex h-full"
    >
        {/* role=application is the ARIA pattern for a custom keyboard widget like this graph: arrow keys move
            between connected topics, Enter opens one. jsx-a11y does not count it as interactive. */}
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
        <div
          ref={setViewport}
          role="application"
          aria-roledescription="3D knowledge graph"
          aria-label={`Knowledge graph, ${String(graph.nodes.length)} topics`}
          aria-describedby="graph-help"
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          onKeyDown={onViewportKey}
          data-testid="graph-viewport"
          className="graph-viewport relative min-w-0 flex-1 outline-none"
        >
          {!ready3D && (
            <div className="wrap flex h-full flex-col justify-center">
              <p className="text-h3 text-ink">
                {graph.nodes.length} topics, {graph.edges.length} connections
              </p>
              <p className="mt-2 max-w-xl text-sm text-ink">
                {has3D
                  ? 'Skills, tools, projects and roles, grouped below. Every topic has its own page with the topics it connects to.'
                  : 'The 3D view is off on this device. Pick a topic from the list below; each one opens its details.'}
              </p>
              <ul className="mt-6 flex flex-wrap gap-2" aria-label="Groups">
                {nodesByCategory().map(({ category, nodes }) => (
                  <li key={category.id}>
                    <a
                      href={`#group-${category.id}`}
                      className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-ink ring-1 ring-line transition-colors duration-200 hover:text-blue"
                    >
                      {category.label}
                      <span className="text-soft">{nodes.length}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {mounted && near && has3D && canvas === 'ready' && viewport && (
            <ErrorBoundary
              onError={() => {
                useQuality.getState().setCanvas('error')
              }}
            >
              <Suspense fallback={null}>
                <GraphView
                  viewport={viewport}
                  reduced={reduced}
                  onReady={() => {
                    setLive(true)
                  }}
                  onPick={() => {
                    focusReturn.el = viewport
                  }}
                />
              </Suspense>
            </ErrorBoundary>
          )}
          {/* the graph fades into the page's white at the edges of the stage: nothing ends on a hard line */}
          <div aria-hidden="true" className="graph-fade" />
          <p className="sr-only" aria-live="polite">
            {announce}
          </p>
        </div>
        {mounted && panelOpen && desktop && selectedId && <DetailPanel id={selectedId} variant="side" onClose={closePanel} />}
    </div>
  )

  return (
    <>
      {/* from edge to edge of the window (src/sections/Knowledge.tsx keeps it outside the text column), tall */}
      <div ref={wrapper} data-graph-stage className="graph-stage relative mt-10 h-[clamp(26rem,70svh,44rem)] lg:h-[clamp(36rem,86vh,64rem)]">
        {/* no frame (owner, 2026-12-07): the graph stands straight on the page; this is only the area the motion layer reveals */}
        <div data-graph-bg aria-hidden="true" className="absolute inset-0" />
        {shellNode}
      </div>
      {/* how to use it, for screen readers (the viewport's aria-describedby): no visible help line */}
      <p id="graph-help" className="sr-only">
        {has3D
          ? 'Drag to turn the graph. Arrow keys move between connected topics, Enter opens one. The page scrolls as usual.'
          : 'Use the list below. Arrow keys move between connected topics, Enter opens one.'}
      </p>
      {sheetOpen && selectedId && createPortal(
        <div data-graph-sheet className="relative z-[35]">
          <DetailPanel id={selectedId} variant="sheet" onClose={closePanel} />
        </div>,
        document.body,
      )}
    </>
  )
}
