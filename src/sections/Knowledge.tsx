import { Stage } from '../components/Stage.tsx'
import { graph, nodesByCategory } from '../knowledge/graph.ts'

/**
 * Knowledge Universe shell. The 3D graph mounts into [data-graph-stage] in a later phase; until then the
 * stage shows the real group counts, and the full list below is the accessible alternative to the graph.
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

        <div
          data-graph-stage
          className="mt-12 flex aspect-[4/3] flex-col justify-center rounded-card bg-frost px-6 py-8 sm:aspect-[16/9] md:px-12 lg:aspect-[21/9]"
          data-reveal
        >
          <p className="text-h3 text-navy">
            {graph.nodes.length} topics, {graph.edges.length} connections
          </p>
          <p className="mt-2 max-w-xl text-sm text-navy">
            Skills, tools, projects and roles, grouped below. Every topic has its own page with the topics it connects to.
          </p>
          <ul className="mt-6 flex flex-wrap gap-2" aria-label="Groups">
            {groups.map(({ category, nodes }) => (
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
                    <a className="link inline-flex min-h-8 min-w-6 items-center justify-center text-sm" href={node.contentPath}>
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
