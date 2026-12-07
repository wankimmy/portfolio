/**
 * Knowledge detail panel: a semantic <aside> with a heading. Desktop: a column beside the graph viewport
 * (so the canvas never draws under it). Mobile: a bottom sheet with a drag handle, at most 56svh (less on
 * short screens, so some graph stays visible), scrolling inside (data-lenis-prevent). Focus moves to the
 * heading on open; the caller returns it on close.
 */
import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Icon } from '../components/Icon.tsx'
import { projects } from '../content/projects.ts'
import { categoryLabel, getNode, neighbours, TYPE_LABEL, type Neighbour } from '../knowledge/graph.ts'
import { publicEdgeNote, type KnowledgeNode } from '../knowledge/schema.ts'
import { useTheme } from '../store/theme.ts'
import { GRAPH_PALETTE } from './palette.ts'
import { useGraph } from './state.ts'
import { nodePageUrl } from './url.ts'

const GROUPS: { title: string; types: KnowledgeNode['type'][] }[] = [
  { title: 'Related concepts', types: ['concept', 'note', 'service'] },
  { title: 'Technologies', types: ['technology'] },
  { title: 'Projects', types: ['project'] },
  { title: 'Experience', types: ['experience'] },
]

/** Plain words for the source references stored on each node. */
export function sourceLabel(ref: string): string {
  const [kind = '', rest = ''] = ref.split(':')
  const [area = '', anchor] = rest.split('#')
  if (kind === 'content') {
    if (area === 'projects' && anchor) return `Project: ${projects.find((p) => p.id === anchor)?.name ?? anchor}`
    const names: Record<string, string> = {
      skills: 'Skills list',
      services: 'Services section',
      experience: 'Experience section',
      pricing: 'Pricing section',
      certificates: 'Certificates section',
    }
    return names[area] ?? `${area} section`
  }
  if (kind === 'legacy') return 'Previous version of this site (graph data)'
  if (kind === 'repo') return 'This site’s source code'
  if (kind === 'note' || kind === 'obsidian') return 'Public learning note'
  return ref
}

function NeighbourList({ items }: { items: Neighbour[] }) {
  const select = useGraph((s) => s.select)
  const dot = GRAPH_PALETTE[useTheme()].category
  return (
    <ul className="mt-2 space-y-1">
      {items.map(({ node, edge }) => (
        <li key={node.id}>
          <button
            type="button"
            className="group flex min-h-11 w-full items-start gap-3 rounded-inner px-2 py-2 text-left transition-colors duration-150 hover:bg-panel focus-visible:bg-panel"
            onClick={() => {
              select(node.id)
            }}
          >
            <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: dot[node.category] }} />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink group-hover:text-blue">{node.label}</span>
              {publicEdgeNote(edge) !== null && <span className="block text-xs text-soft">{publicEdgeNote(edge)}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h4 className="text-xs font-medium tracking-[0.08em] text-soft uppercase">{title}</h4>
      {children}
    </section>
  )
}

export function DetailPanel({ id, variant, onClose }: { id: string; variant: 'side' | 'sheet'; onClose: () => void }) {
  const node = getNode(id)
  const heading = useRef<HTMLHeadingElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const canGoBack = useGraph((s) => s.stack.length > 0)
  const dot = GRAPH_PALETTE[useTheme()].category
  const back = useGraph((s) => s.back)

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [id])

  if (!node) return null
  const links = neighbours(node.id)
  const related = projects.filter((p) => node.relatedProjectIds.includes(p.id))
  const titleId = `graph-panel-title-${variant}`

  // mobile: drag the handle down to close
  const onHandleDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const el = sheet.current
    if (!el) return
    const startY = e.clientY
    let dy = 0
    e.currentTarget.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent): void => {
      dy = Math.max(0, ev.clientY - startY)
      el.style.transform = `translateY(${String(dy)}px)`
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      el.style.transform = ''
      if (dy > 80) onClose()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const shell =
    variant === 'side'
      ? 'graph-panel relative flex h-full w-[22rem] shrink-0 flex-col border-l border-line bg-white xl:w-[24rem]'
      : // 56svh, but never so tall that less than 8rem of graph shows under the header (scroll-padding-top
        // 5.5rem): a phone on its side (844x390) gets a 174 px sheet. 9rem floor: the controls and a few lines.
        'graph-sheet fixed inset-x-0 bottom-0 flex max-h-[max(9rem,min(56svh,calc(100svh-13.5rem)))] flex-col rounded-t-card border-2 border-b-0 border-ink bg-white'

  return (
    <aside ref={sheet} aria-labelledby={titleId} className={shell} data-testid={`graph-panel-${variant}`}>
      {variant === 'sheet' && (
        <div
          className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center"
          onPointerDown={onHandleDown}
          aria-hidden="true"
          data-testid="graph-sheet-handle"
        >
          <span className="h-1.5 w-10 rounded-full bg-line" />
        </div>
      )}
      <div className={`flex shrink-0 items-center justify-between gap-2 px-5 ${variant === 'side' ? 'pt-4' : 'pt-1'}`}>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink transition-colors hover:bg-panel disabled:text-soft disabled:hover:bg-transparent"
          onClick={back}
          disabled={!canGoBack}
        >
          <Icon name="arrowLeft" className="size-4" />
          Back
        </button>
        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-panel"
          onClick={onClose}
          aria-label="Close details"
        >
          <Icon name="close" className="size-5" />
        </button>
      </div>
      {/* the side panel runs to the window's edge, where the chat button floats: its last lines scroll clear of it */}
      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 ${variant === 'side' ? 'pb-24' : 'pb-6'}`} data-lenis-prevent>
        <p className="flex items-center gap-2 text-xs font-medium tracking-[0.08em] text-blue uppercase">
          <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: dot[node.category] }} />
          {categoryLabel(node.category)} · {TYPE_LABEL[node.type]}
        </p>
        <h3 id={titleId} ref={heading} tabIndex={-1} className="mt-2 text-h3 outline-none">
          {node.label}
        </h3>
        <p className="mt-3 text-sm text-ink">{node.summary}</p>
        {node.details?.map((p, i) => (
          <p key={`${node.id}-${String(i)}`} className="mt-2 text-sm text-soft">
            {p}
          </p>
        ))}
        {node.usedIn && node.usedIn.length > 0 && (
          <p className="mt-3 text-sm text-soft">
            <span className="font-medium text-ink">Used in:</span> {node.usedIn.join(', ')}
          </p>
        )}

        {links.length === 0 && <p className="mt-6 text-sm text-soft">No connections with a stated reason yet.</p>}
        {GROUPS.map((g) => {
          const items = links.filter((l) => g.types.includes(l.node.type))
          return items.length > 0 ? (
            <Section key={g.title} title={`${g.title} (${String(items.length)})`}>
              <NeighbourList items={items} />
            </Section>
          ) : null
        })}

        {related.length > 0 && (
          <Section title="On this site">
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {related.map((p) => (
                <li key={p.id}>
                  <a className="link inline-flex min-h-8 items-center text-sm" href={`/#project-${p.id}`}>
                    {p.name}
                  </a>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {node.sourceReferences.length > 0 && (
          <Section title="Sources">
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-soft">
              {[...new Set(node.sourceReferences.map(sourceLabel))].map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </Section>
        )}

        <a className="btn btn-secondary mt-8 w-full justify-center" href={nodePageUrl(node.id)}>
          Open the full page
          <Icon name="arrowUpRight" className="size-4" />
        </a>
      </div>
    </aside>
  )
}
