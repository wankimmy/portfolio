/**
 * Lazy chunk: the 3D side of the Knowledge Universe. Renders a Drei <View> inside the graph viewport (it
 * tunnels GraphScene into the persistent canvas), the DOM label layer and tooltip above it, and turns pointer
 * input into hover, click, select, node drag and the sideways touch turn through screen-space picking (bridge.ts).
 *
 * Lint: the bridge is a plain mutable object shared with the render loop on purpose (no per-frame React
 * state), which react-hooks/immutability cannot model.
 */
/* eslint-disable react-hooks/immutability */
import { View } from '@react-three/drei'
import { useEffect, useMemo, useState } from 'react'
import { categoryLabel, getNode, graph } from '../knowledge/graph.ts'
import layout from '../knowledge/graph.layout.json' with { type: 'json' }
import type { CategoryId } from '../knowledge/schema.ts'
import { setViewVisible } from '../three/registry.ts'
import { createBridge, LABEL_POOL, pick } from './bridge.ts'
import { GraphScene } from './GraphScene.tsx'
import { buildModel, type GraphModel, type ModelInput } from './model.ts'
import { useGraph } from './state.ts'

export interface GraphViewProps {
  viewport: HTMLElement
  reduced: boolean
  onReady: () => void
  /** a node was chosen by pointer: the island remembers the viewport as the focus return point */
  onPick: () => void
}

/** Pointer travel, px, before a press becomes a drag (a resting mouse moves a pixel or two, not 5). */
const DRAG_PX = 14
/** Finger travel, px, at which a touch is read as sideways (it turns the graph) or as up and down (the page's). */
const INTENT_PX = 10

const realModel = (): GraphModel => buildModel(graph, (layout as unknown as { positions: Record<string, [number, number, number]> }).positions)

/** Perf builds only (vite --mode perf): ?synthetic=N swaps in a generated graph. Removed from production. */
async function perfModel(): Promise<GraphModel | null> {
  if (import.meta.env.MODE !== 'perf') return null
  const n = Number(new URLSearchParams(window.location.search).get('synthetic'))
  if (!n) return null
  const { syntheticGraph } = await import('../../scripts/synthetic-graph.ts')
  const input: ModelInput = syntheticGraph(n)
  return buildModel(input)
}

export default function GraphView({ viewport, reduced, onReady, onPick }: GraphViewProps) {
  const [bridge] = useState(createBridge)
  const [model, setModel] = useState<GraphModel | null>(() => (import.meta.env.MODE === 'perf' ? null : realModel()))
  const hoveredId = useGraph((s) => s.hoveredId)
  bridge.viewport = viewport

  useEffect(() => {
    if (import.meta.env.MODE !== 'perf') return
    void perfModel().then((m) => {
      setModel(m ?? realModel())
    })
    ;(window as unknown as { __graphPerf: unknown }).__graphPerf = bridge
  }, [bridge])

  // visibility: renders on scroll only while on screen; the reveal starts when a good part is visible
  useEffect(() => {
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        setViewVisible('graph', entry.isIntersecting)
        bridge.visible = entry.intersectionRatio > 0.1
        if (entry.intersectionRatio >= 0.55) bridge.revealOk = true
        bridge.invalidate()
      },
      { threshold: [0, 0.1, 0.3, 0.55, 0.8] },
    )
    io.observe(viewport)
    const onVisibility = (): void => {
      bridge.invalidate()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      io.disconnect()
      setViewVisible('graph', false)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [bridge, viewport])

  // pointer input on the viewport: hover, tap or click to select, drag a node, drag the view to explore
  useEffect(() => {
    bridge.coarse = window.matchMedia('(hover: none), (pointer: coarse)').matches
    // One gesture at a time, and only the pointer that started it drives it (`pointer`). A second pointer that
    // comes down meanwhile ends it (`over`): it turns nothing more and its release is no tap. `turn`: a finger
    // that set off sideways turns the graph; one that set off up or down never does (null until it has gone
    // INTENT_PX).
    let down: null | { pointer: number; x: number; y: number; t: number; id: string | null; cluster: CategoryId | null; type: string; moved: boolean; label: boolean; rotate: boolean; lx: number; over: boolean; turn: boolean | null } = null
    const local = (e: PointerEvent | MouseEvent): [number, number] => {
      const r = viewport.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    const labelOf = (e: Event): HTMLElement | null => (e.target instanceof Element ? e.target.closest<HTMLElement>('[data-graph-label]') : null)

    const onDown = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      // (a second finger starts no gesture: onSecond)
      if (!e.isPrimary) return
      const label = labelOf(e)
      const [x, y] = local(e)
      const labelId = label?.dataset.node ?? ''
      const hit = labelId ? null : pick(bridge, x, y)
      down = {
        pointer: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        t: performance.now(),
        id: labelId && !labelId.startsWith('cluster:') ? labelId : hit?.kind === 'node' ? hit.id : null,
        cluster: labelId.startsWith('cluster:') ? (labelId.slice(8) as CategoryId) : hit?.kind === 'cluster' ? hit.id : null,
        type: e.pointerType,
        moved: false,
        label: label !== null,
        // a press on empty space is the only one that starts the graph's own rotate gesture: a press that
        // landed on a node or a label drags that, and never turns explore mode on
        rotate: !labelId && !hit,
        lx: e.clientX,
        over: false,
        turn: null,
      }
      const s = useGraph.getState()
      if (down.id && !down.label && (e.pointerType !== 'touch' || s.explore)) bridge.dragStart(down.id)
    }
    /** A second finger, on the stage or anywhere else on the page: the first one's gesture is over (two fingers are the browser's pinch). */
    const onSecond = (e: PointerEvent): void => {
      if (!e.isPrimary && down) down.over = true
    }
    const onMove = (e: PointerEvent): void => {
      if (down) {
        if (e.pointerId !== down.pointer || down.over) return
        const far = Math.hypot(e.clientX - down.x, e.clientY - down.y)
        if (down.type === 'touch' && down.turn === null && far >= INTENT_PX) {
          // the way the finger set off decides the whole gesture: sideways turns the graph (and is no tap any more)
          down.turn = Math.abs(e.clientX - down.x) > Math.abs(e.clientY - down.y)
          if (down.turn) down.moved = true
        }
        if (!down.moved && far > DRAG_PX) {
          down.moved = true
          // A deliberate rotate on desktop is an explicit "explore" gesture. Below DRAG_PX the pointer is just
          // resting on the mouse: entering explore there would cancel every wheel event after a stray nudge and
          // trap the page (owner rule: page scroll is never trapped outside explore mode).
          if (down.type === 'mouse' && down.rotate) useGraph.getState().enterExplore()
        }
        // A finger that set off sideways turns the graph. Up and down is the page's: the browser scrolls it
        // (touch-action: pan-y) and cancels the press, and until it does nothing here turns. A tap still opens a
        // topic (onUp).
        if (down.type === 'touch') {
          if (down.turn) bridge.turn(e.clientX - down.lx)
        } else if (down.moved) bridge.dragMove(e.clientX, e.clientY)
        down.lx = e.clientX
        return
      }
      if (bridge.coarse || e.pointerType !== 'mouse') return
      const label = labelOf(e)
      const labelId = label?.dataset.node
      if (labelId) {
        useGraph.getState().hover(labelId.startsWith('cluster:') ? null : labelId)
        return
      }
      const [x, y] = local(e)
      const hit = pick(bridge, x, y)
      useGraph.getState().hover(hit?.kind === 'node' ? hit.id : null)
      // (an attribute, not an inline cursor: the stylesheet draws the wand's two states)
      viewport.toggleAttribute('data-hot', Boolean(hit))
    }
    const onUp = (e: PointerEvent): void => {
      // (another pointer's release ends nothing: the gesture is its own pointer's)
      if (down && e.pointerId !== down.pointer) return
      const d = down
      down = null
      bridge.dragEnd()
      if (!d || d.over || d.moved || performance.now() - d.t > 800) return
      const s = useGraph.getState()
      if (d.cluster) s.toggleCollapsed(d.cluster)
      else if (d.id) {
        onPick()
        s.select(d.id)
      }
    }
    const onCancel = (e: PointerEvent): void => {
      if (down && e.pointerId !== down.pointer) return
      down = null
      bridge.dragEnd()
    }
    const onLeave = (): void => {
      if (!down) useGraph.getState().hover(null)
    }
    viewport.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointerdown', onSecond, true)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    viewport.addEventListener('pointerleave', onLeave)
    return () => {
      viewport.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointerdown', onSecond, true)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      viewport.removeEventListener('pointerleave', onLeave)
      viewport.removeAttribute('data-hot')
      useGraph.getState().hover(null)
    }
  }, [bridge, viewport, onPick])

  // a label press must not start an OrbitControls rotation (the controls listen on the viewport)
  const stopPress = useMemo(
    () => (el: HTMLDivElement | null) => {
      if (!el) return
      el.addEventListener('pointerdown', (e) => {
        if (labelOf(e)) e.stopPropagation()
      })
      function labelOf(e: Event): Element | null {
        return e.target instanceof Element ? e.target.closest('[data-graph-label]') : null
      }
    },
    [],
  )

  const hovered = hoveredId ? getNode(hoveredId) : undefined
  return (
    <>
      <View className="absolute inset-0" style={{ pointerEvents: 'none' }}>
        {model && <GraphScene model={model} bridge={bridge} reduced={reduced} onReady={onReady} />}
      </View>
      <div ref={stopPress} className="graph-labels pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {Array.from({ length: LABEL_POOL }, (_, i) => (
          <span
            key={i}
            ref={(el) => {
              if (el) bridge.labels[i] = el
            }}
            data-graph-label=""
            className="graph-label"
            style={{ visibility: 'hidden' }}
          >
            <span className="graph-label-dot" />
            <span data-text="" />
          </span>
        ))}
        <div
          ref={(el) => {
            bridge.tooltip = el
          }}
          className="graph-tooltip"
          style={{ visibility: 'hidden' }}
        >
          {hovered && (
            <>
              <span className="block text-sm font-semibold text-ink">{hovered.label}</span>
              <span className="block text-xs text-soft">
                {categoryLabel(hovered.category)} · {String(model?.neighbours.get(hovered.id)?.length ?? 0)} connections
              </span>
              <span className="mt-1 line-clamp-2 block text-xs text-ink">{hovered.summary}</span>
            </>
          )}
        </div>
      </div>
    </>
  )
}
