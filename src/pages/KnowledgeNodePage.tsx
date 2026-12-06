import { Icon } from '../components/Icon.tsx'
import { projects } from '../content/projects.ts'
import { nodeUrl } from '../graph/url.ts'
import { categoryLabel, neighbours } from '../knowledge/graph.ts'
import { publicEdgeNote, type KnowledgeNode } from '../knowledge/schema.ts'
import { Contact } from '../sections/Contact.tsx'

const TYPE_LABEL: Record<KnowledgeNode['type'], string> = {
  technology: 'Technology',
  concept: 'Concept',
  project: 'Project',
  experience: 'Experience',
  service: 'Service',
  note: 'Public note',
}

/** One page per graph node, prerendered at build time (/knowledge/<id>/). */
export function KnowledgeNodePage({ node }: { node: KnowledgeNode }) {
  const links = neighbours(node.id)
  const related = projects.filter((p) => node.relatedProjectIds.includes(p.id))
  // opens the home page graph focused on this node (src/graph/url.ts); without JS it lands on the list
  const graphUrl = nodeUrl(node.id)

  return (
    <>
      <main id="main" tabIndex={-1} className="outline-none" data-inert-when-menu>
        <div className="wrap max-w-4xl pt-10 pb-20 lg:pt-14 lg:pb-28">
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate">
              <li>
                <a className="link" href="/">
                  Home
                </a>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <a className="link" href={graphUrl}>
                  Knowledge Universe
                </a>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="text-navy">
                {node.label}
              </li>
            </ol>
          </nav>

          <article className="mt-10">
            <p className="eyebrow">
              {categoryLabel(node.category)} · {TYPE_LABEL[node.type]}
            </p>
            <h1 className="mt-4 text-h2 md:text-display">{node.label}</h1>
            <p className="mt-6 text-lead text-navy">{node.summary}</p>
            {node.details?.map((paragraph, i) => (
              <p key={`${node.id}-${String(i)}`} className="mt-4 text-slate">
                {paragraph}
              </p>
            ))}

            {node.usedIn && node.usedIn.length > 0 && (
              <dl className="mt-8 rounded-card bg-clay p-6">
                <dt className="text-xs font-medium tracking-[0.08em] text-slate uppercase">Used in</dt>
                <dd className="mt-2 text-navy">{node.usedIn.join(', ')}</dd>
              </dl>
            )}

            <section aria-labelledby="connected-title" className="mt-12">
              <h2 id="connected-title" className="text-h3">
                Connected topics
              </h2>
              {links.length === 0 && (
                <p className="mt-4 text-slate">No connections with a stated reason yet.</p>
              )}
              <ul className={`mt-5 divide-y divide-line border-line ${links.length ? 'border-y' : ''}`}>
                {links.map(({ node: other, edge }) => (
                  <li key={other.id} className="py-4">
                    <a className="link font-medium" href={other.contentPath}>
                      {other.label}
                    </a>
                    <span className="text-sm text-slate"> · {categoryLabel(other.category)}</span>
                    {publicEdgeNote(edge) !== null && <p className="mt-1 text-sm text-slate">{publicEdgeNote(edge)}</p>}
                  </li>
                ))}
              </ul>
            </section>

            {related.length > 0 && (
              <section aria-labelledby="projects-title" className="mt-12">
                <h2 id="projects-title" className="text-h3">
                  Related projects
                </h2>
                <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                  {related.map((p) => (
                    <li key={p.id}>
                      <a className="link" href={`/#project-${p.id}`}>
                        {p.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </article>

          <a className="btn btn-secondary mt-14" href={graphUrl}>
            <Icon name="arrowLeft" className="size-4" />
            See it in the Knowledge Universe
          </a>
        </div>
      </main>
      <Contact base="/" />
    </>
  )
}
