/**
 * Knowledge Universe island (main chunk, no three.js). Owns the stage box, toolbar, search, category chips,
 * explore mode, fullscreen, keyboard navigation, the detail panel and the URL sync. The 3D part (GraphView,
 * three.js, r3f-forcegraph) is a lazy chunk loaded when the stage nears the viewport and the persistent
 * canvas is available; without it (no WebGL, saved data, an error) search, the list and the panel still work.
 *
 * Layering (see src/three/README.md): the frost background [data-graph-bg] sits under the fixed canvas
 * (z-20); the shell [data-graph-shell] sits above it (z-22) with a transparent viewport, so the graph shows
 * through while labels, the tooltip, the search list and every control stay above the graph.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ErrorBoundary } from '../components/ErrorBoundary.tsx'
import { Icon, type IconName } from '../components/Icon.tsx'
import { categoryLabel, getNode, graph, neighbours, nodesByCategory } from '../knowledge/graph.ts'
import { CATEGORIES } from '../knowledge/schema.ts'
import { useQuality } from '../store/quality.ts'
import { DetailPanel } from './DetailPanel.tsx'
import { CATEGORY_COLOR } from './palette.ts'
import { SearchBox } from './SearchBox.tsx'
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

function ToolButton({
  icon,
  label,
  onClick,
  pressed,
  disabled,
  text,
}: {
  icon: IconName
  label: string
  onClick: () => void
  pressed?: boolean
  disabled?: boolean
  text?: ReactNode
}) {
  return (
    <button
      type="button"
      className={`inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-full px-2.5 text-sm sm:h-11 sm:min-w-11 sm:px-3 font-medium transition-colors duration-150 disabled:pointer-events-none disabled:bg-frost disabled:text-slate disabled:shadow-none ${
        pressed ? 'bg-navy text-white' : 'bg-white text-navy shadow-clay ring-1 ring-line hover:text-magic-deep'
      }`}
      aria-label={text ? undefined : label}
      aria-pressed={pressed}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={icon} className="size-[18px]" />
      {text}
    </button>
  )
}

export function KnowledgeGraph() {
  useUrlSync()
  const mounted = useHydrated()
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const desktop = useMedia('(min-width: 64rem)')
  const canvas = useQuality((s) => s.canvas)
  const want = useQuality((s) => s.want)
  const selectedId = useGraph((s) => s.selectedId)
  const explore = useGraph((s) => s.explore)
  const fullscreen = useGraph((s) => s.fullscreen)
  const filter = useGraph((s) => s.filter)
  const collapsed = useGraph((s) => s.collapsed)
  const autoRotate = useGraph((s) => s.autoRotate)
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null)
  const wrapper = useRef<HTMLDivElement>(null)
  const shell = useRef<HTMLDivElement | null>(null)
  const [near, setNear] = useState(false)
  const [live, setLive] = useState(false)
  const [hint, setHint] = useState(false)
  const [announce, setAnnounce] = useState('')
  const usedFullscreenApi = useRef(false)

  const has3D = canvas !== 'unavailable' && canvas !== 'error'
  const ready3D = live && has3D

  useEffect(() => {
    useGraph.getState().setAutoRotate(!reduced)
  }, [reduced])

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
  // search or keyboard brings the stage's top under the header, where the lifted node stays in view
  useEffect(
    () =>
      useGraph.subscribe((s, prev) => {
        if (!s.selectedId || s.selectedId === prev.selectedId || s.fullscreen || s.navSource !== 'ui') return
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

  // fullscreen: the document goes fullscreen (when the API exists) and the shell becomes a fixed overlay
  const setFs = useCallback((on: boolean) => {
    const html = document.documentElement
    useGraph.getState().setFullscreen(on)
    html.classList.toggle('graph-fullscreen', on)
    if (on) {
      if (typeof html.requestFullscreen === 'function') {
        html.requestFullscreen({ navigationUI: 'hide' }).then(
          () => {
            usedFullscreenApi.current = true
          },
          () => {
            usedFullscreenApi.current = false
          },
        )
      }
    } else if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined)
      usedFullscreenApi.current = false
    }
  }, [])

  useEffect(() => {
    const onChange = (): void => {
      if (!document.fullscreenElement && usedFullscreenApi.current && useGraph.getState().fullscreen) {
        usedFullscreenApi.current = false
        setFs(false)
      }
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      document.documentElement.classList.remove('graph-fullscreen')
    }
  }, [setFs])

  // Escape: fullscreen first, then the panel, then explore mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const s = useGraph.getState()
      const active = document.activeElement
      const inside =
        active === document.body ||
        (active instanceof Node && (shell.current?.contains(active) || document.querySelector('[data-graph-sheet]')?.contains(active)))
      if (s.fullscreen) {
        e.preventDefault()
        setFs(false)
      } else if (s.selectedId && inside) {
        e.preventDefault()
        closePanel()
      } else if (s.explore) {
        e.preventDefault()
        s.exitExplore()
        setAnnounce('Explore mode off. The page scrolls again.')
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [closePanel, setFs])

  // a press outside the graph leaves explore mode
  useEffect(() => {
    if (!explore || fullscreen) return
    const onDown = (e: PointerEvent): void => {
      const t = e.target
      if (!(t instanceof Node)) return
      if (shell.current?.contains(t) || document.querySelector('[data-graph-sheet]')?.contains(t)) return
      useGraph.getState().exitExplore()
    }
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('pointerdown', onDown)
    }
  }, [explore, fullscreen])

  useEffect(() => {
    if (!hint) return
    const t = setTimeout(() => {
      setHint(false)
    }, 1800)
    return () => {
      clearTimeout(t)
    }
  }, [hint])

  const toggleExplore = (): void => {
    const s = useGraph.getState()
    if (s.explore) {
      if (s.fullscreen) setFs(false)
      s.exitExplore()
      setAnnounce('Explore mode off. The page scrolls again.')
    } else {
      s.enterExplore()
      setAnnounce('Explore mode on. The wheel and pinch zoom, dragging rotates. Press Escape to leave.')
      viewport?.focus({ preventScroll: true })
    }
  }

  const choose = (id: string, from: HTMLElement): void => {
    focusReturn.el = from
    useGraph.getState().select(id)
  }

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

  const overview = (): void => {
    const s = useGraph.getState()
    s.deselect()
    s.clearFilter()
    s.setCollapsed([])
    s.camera('reset')
  }

  const allCollapsed = collapsed.length === CATEGORIES.length - (selectedId ? 1 : 0) && collapsed.length > 0
  const panelOpen = selectedId !== null && getNode(selectedId) !== undefined
  // The sheet stays mounted while a node is selected: closing it on scroll unmounted the focused panel and
  // dropped keyboard focus to <body>. It is fixed to the bottom of the screen, so it is always in reach.
  const sheetOpen = mounted && panelOpen && !desktop

  const shellNode = (
    <div
      ref={shell}
      data-graph-shell
      data-explore={explore || undefined}
      data-lenis-prevent={fullscreen || undefined}
      className={fullscreen ? 'fixed inset-0 z-[45] flex flex-col' : 'relative z-[22] flex h-full flex-col'}
    >
      {/* top bar: placeholders on the server keep the box stable (no layout shift on hydration) */}
      <div className="flex h-[6.75rem] shrink-0 flex-col gap-2 px-3 pt-3 lg:h-[4.25rem] lg:flex-row lg:items-center lg:gap-3 lg:px-4 lg:pt-0">
        {mounted && (
          <>
            <div className="flex items-center gap-2">
              <SearchBox onChoose={choose} />
              {has3D && (
                <ToolButton
                  icon="move"
                  label={explore ? 'Exit explore mode' : 'Explore the graph: zoom, rotate and drag'}
                  onClick={toggleExplore}
                  pressed={explore}
                  disabled={!ready3D}
                  text={explore ? 'Exit' : 'Explore'}
                />
              )}
            </div>
            {has3D && (
              <ul className="graph-chips -mx-1 flex min-w-0 items-center gap-1.5 overflow-x-auto px-1 pb-1 lg:flex-1 lg:pb-0" aria-label="Filter by category">
                <li>
                  <button
                    type="button"
                    aria-pressed={filter.length === 0}
                    className="graph-chip"
                    onClick={() => {
                      useGraph.getState().clearFilter()
                    }}
                  >
                    All
                  </button>
                </li>
                {CATEGORIES.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      aria-pressed={filter.includes(c.id)}
                      className="graph-chip"
                      onClick={() => {
                        useGraph.getState().toggleFilter(c.id)
                      }}
                    >
                      <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: CATEGORY_COLOR[c.id] }} />
                      {c.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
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
          data-lenis-prevent={explore || undefined}
          data-testid="graph-viewport"
          className={`graph-viewport relative min-w-0 flex-1 outline-none ${explore ? 'is-exploring' : ''}`}
        >
          {!ready3D && (
            <div className="flex h-full flex-col justify-center px-6 md:px-12">
              <p className="text-h3 text-navy">
                {graph.nodes.length} topics, {graph.edges.length} connections
              </p>
              <p className="mt-2 max-w-xl text-sm text-navy">
                {has3D
                  ? 'Skills, tools, projects and roles, grouped below. Every topic has its own page with the topics it connects to.'
                  : 'The 3D view is off on this device. Search above or pick a topic from the list below; each one opens its details.'}
              </p>
              <ul className="mt-6 flex flex-wrap gap-2" aria-label="Groups">
                {nodesByCategory().map(({ category, nodes }) => (
                  <li key={category.id}>
                    <a
                      href={`#group-${category.id}`}
                      className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-navy shadow-clay transition-colors duration-200 hover:text-magic-deep"
                    >
                      {category.label}
                      <span className="text-slate">{nodes.length}</span>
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
                  onWheelHint={() => {
                    setHint(true)
                  }}
                />
              </Suspense>
            </ErrorBoundary>
          )}
          {hint && (
            <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-navy px-4 py-2 text-xs font-medium whitespace-nowrap text-white shadow-clay">
              Press Explore to zoom the graph
            </p>
          )}
          <p className="sr-only" aria-live="polite">
            {announce}
          </p>
        </div>
        {mounted && panelOpen && desktop && selectedId && <DetailPanel id={selectedId} variant="side" onClose={closePanel} />}
      </div>

      {/* bottom bar */}
      <div className="flex h-[3.75rem] shrink-0 items-center gap-1.5 overflow-x-auto px-3 lg:px-4">
        {mounted && has3D && (
          <>
            <ToolButton
              icon="minus"
              label="Zoom out"
              disabled={!ready3D}
              onClick={() => {
                useGraph.getState().camera('zoomOut')
              }}
            />
            <ToolButton
              icon="plus"
              label="Zoom in"
              disabled={!ready3D}
              onClick={() => {
                useGraph.getState().camera('zoomIn')
              }}
            />
            <ToolButton
              icon="refresh"
              label="Reset camera"
              disabled={!ready3D}
              onClick={() => {
                useGraph.getState().camera('reset')
              }}
            />
            <ToolButton icon="arrowLeft" label="Back to overview" disabled={!ready3D} onClick={overview} text={<span className="hidden sm:inline">Overview</span>} />
            <span className="flex-1" />
            <ToolButton
              icon="circles"
              label={allCollapsed ? 'Expand all groups' : 'Collapse groups into clusters'}
              pressed={allCollapsed}
              disabled={!ready3D}
              onClick={() => {
                useGraph.getState().setCollapsed(allCollapsed ? [] : CATEGORIES.map((c) => c.id))
              }}
            />
            {!reduced && (
              <ToolButton
                icon="rotate"
                label="Auto-rotate"
                pressed={autoRotate}
                disabled={!ready3D}
                onClick={() => {
                  useGraph.getState().setAutoRotate(!autoRotate)
                }}
              />
            )}
            <ToolButton
              icon={fullscreen ? 'minimize' : 'maximize'}
              label={fullscreen ? 'Leave fullscreen' : 'Fullscreen'}
              pressed={fullscreen}
              disabled={!ready3D}
              onClick={() => {
                setFs(!fullscreen)
              }}
            />
          </>
        )}
      </div>
    </div>
  )

  return (
    <>
      {/* Fullscreen is a class on the shell, never a different parent: rendering it in the stage on one state and
          portal'd to body on the other made React unmount and remount the whole graph (new scene, new engine, new
          OrbitControls) on every toggle, and the previous generation never came back. One tree, two styles. */}
      <div ref={wrapper} data-graph-stage className="graph-stage relative mt-12 h-[clamp(32rem,80svh,46rem)] lg:h-[clamp(36rem,78vh,48rem)]">
        <div data-graph-bg aria-hidden="true" className="absolute inset-0 rounded-card bg-frost" />
        {/* frost under the canvas while fullscreen (z-43, below the canvas at 44): the canvas is transparent */}
        <div aria-hidden="true" className={`fixed inset-0 z-[43] bg-frost ${fullscreen ? '' : 'hidden'}`} />
        {shellNode}
      </div>
      <p id="graph-help" className="mt-3 text-sm text-slate">
        {has3D
          ? explore
            ? 'Explore mode: drag to rotate, wheel or pinch to zoom, right-drag or two fingers to pan, drag a node to move it. Escape or Exit leaves.'
            : 'The page scrolls as usual. Press Explore (or drag the graph) to zoom and rotate. Arrow keys move between connected topics, Enter opens one.'
          : 'Search or use the list below. Arrow keys move between connected topics, Enter opens one.'}
      </p>
      {sheetOpen && selectedId && createPortal(
        <div data-graph-sheet className={fullscreen ? 'relative z-[48]' : 'relative z-[35]'}>
          <DetailPanel id={selectedId} variant="sheet" onClose={closePanel} />
        </div>,
        document.body,
      )}
    </>
  )
}
