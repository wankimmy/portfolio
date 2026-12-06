import { Stage } from '../components/Stage.tsx'
import type { MouseEvent } from 'react'
import { KnowledgeGraph } from '../graph/KnowledgeGraph.tsx'
import { focusReturn, useGraph } from '../graph/state.ts'
import { nodesByCategory } from '../knowledge/graph.ts'

/**
 * With JavaScript, a list item drives the same selection as the graph (camera and panel) instead of leaving
 * the page; modifier clicks still open the node page. Without JavaScript it is a plain link to that page.
 */
function openFromList(e: MouseEvent<HTMLAnchorElement>, id: string): void {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  focusReturn.el = e.currentTarget
  useGraph.getState().select(id)
  // phones: KnowledgeGraph already brings the stage top under the header, above the bottom sheet
  if (!window.matchMedia('(min-width: 64rem)').matches) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.querySelector('[data-graph-stage]')?.scrollIntoView({ block: 'center', behavior: reduce ? 'instant' : 'smooth' })
}

/**
 * Knowledge Universe: the interactive graph (src/graph/) and, below it, the grouped list. The list is the
 * keyboard and no-WebGL path: every item selects the same node as the graph, and without JS it links to the
 * node's own page.
 */
export function Knowledge() {
  const groups = nodesByCategory()
  return (
    <section id="star-map" aria-labelledby="star-map-title" className="relative pt-28 pb-20 lg:py-32">
      <div className="wrap">
        <div className="relative grid gap-8 lg:grid-cols-12">
          <header className="max-w-3xl lg:col-span-9">
            <p className="eyebrow" data-reveal>
              Knowledge Universe
            </p>
            <h2 id="star-map-title" className="mt-4 text-h2" data-reveal>
              Explore My Knowledge Universe
            </h2>
            <p className="mt-5 text-lead text-slate" data-reveal>
              Everything I&apos;ve learned, built and explored, interconnected.
            </p>
          </header>
          <Stage
            section="star-map"
            side="corner"
            className="absolute -top-[5.75rem] right-0 h-[4.5rem] w-28 lg:relative lg:inset-auto lg:col-span-3 lg:h-40 lg:w-auto"
          />
        </div>

        <KnowledgeGraph />

        <div className="mt-16 grid gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
          {groups.map(({ category, nodes }) => (
            <section key={category.id} id={`group-${category.id}`} aria-labelledby={`group-${category.id}-title`} data-reveal>
              <h3 id={`group-${category.id}-title`} className="text-h3">
                {category.label}
              </h3>
              <p className="mt-1.5 text-sm text-slate">{category.description}</p>
              <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
                {nodes.map((node) => (
                  <li key={node.id}>
                    <a
                      className="link inline-flex min-h-8 min-w-6 items-center justify-center text-sm"
                      href={node.contentPath}
                      data-graph-node={node.id}
                      onClick={(e) => {
                        openFromList(e, node.id)
                      }}
                    >
                      {node.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </section>
  )
}
