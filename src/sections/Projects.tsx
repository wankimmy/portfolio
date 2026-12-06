import { Icon } from '../components/Icon.tsx'
import { SectionHeader } from '../components/SectionHeader.tsx'
import { Stage, mobileStage } from '../components/Stage.tsx'
import { projects, projectsSection } from '../content/projects.ts'

export function Projects() {
  return (
    <section id="projects" aria-labelledby="projects-title" className="relative bg-clay pt-28 pb-20 lg:py-32">
      <div className="wrap">
        <div className="grid gap-8 lg:grid-cols-12">
          <SectionHeader id="projects-title" label={projectsSection.label} heading={projectsSection.heading} className="lg:col-span-8" />
          <Stage section="projects" side="right" className={`${mobileStage('right')} lg:relative lg:inset-auto lg:col-span-4 lg:h-40 lg:w-auto`} />
        </div>

        <ul className="mt-14 space-y-16 lg:space-y-24">
          {projects.map((project, index) => (
            <li key={project.id} id={`project-${project.id}`} className="grid gap-6 lg:grid-cols-12 lg:items-center lg:gap-12" data-reveal>
              <div className={`lg:col-span-7 ${index % 2 === 1 ? 'lg:order-2' : ''}`}>
                <div data-project-frame className="aspect-[16/10] overflow-hidden rounded-card border border-line bg-white shadow-clay-lg">
                  <img
                    src={project.image}
                    alt={project.alt}
                    width={project.width}
                    height={project.height}
                    loading="lazy"
                    decoding="async"
                    data-parallax
                    className="size-full object-cover"
                  />
                </div>
              </div>
              <div className="lg:col-span-5">
                <p className="eyebrow">
                  {project.kind} · {project.category}
                </p>
                <h3 className="mt-3 text-h2">{project.name}</h3>
                <p className="mt-4 text-navy">{project.description}</p>
                <ul className="mt-5 flex flex-wrap gap-2" aria-label={`${project.name} stack`}>
                  {project.tech.map((t) => (
                    <li key={t} className="rounded-full bg-white px-3 py-1 text-xs font-medium text-slate ring-1 ring-line">
                      {t}
                    </li>
                  ))}
                </ul>
                <a
                  className="link mt-6 inline-flex min-h-11 items-center gap-1.5 font-medium"
                  href={project.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {/* long URLs may wrap after a slash, never inside a word */}
                  <span className="min-w-0 break-words">
                    {projectsSection.linkPrefix}{' '}
                    {project.url.split('/').map((part, i) => (
                      <span key={part}>
                        {i > 0 && (
                          <>
                            /<wbr />
                          </>
                        )}
                        {part}
                      </span>
                    ))}
                  </span>
                  <Icon name="arrowUpRight" className="size-4 shrink-0" />
                </a>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
