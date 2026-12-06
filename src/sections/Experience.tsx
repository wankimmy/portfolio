import { Icon } from '../components/Icon.tsx'
import { SectionHeader } from '../components/SectionHeader.tsx'
import { Stage, mobileStage } from '../components/Stage.tsx'
import { experience, experienceSection } from '../content/experience.ts'

/** Native <details>: every duty is in the HTML, readable without JS, and the current role starts open. */
export function Experience() {
  return (
    <section id="experience" aria-labelledby="experience-title" className="relative pt-28 pb-20 lg:py-32">
      <div className="wrap grid gap-12 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-8">
          <SectionHeader id="experience-title" label={experienceSection.label} heading={experienceSection.heading} />

          <ol className="relative mt-12 border-l border-line pl-6 md:pl-10">
            {/* drawn over the faint border as the visitor scrolls (src/motion/sections.ts); full height without JS */}
            <span aria-hidden="true" data-timeline-line className="absolute top-0 -left-px h-full w-px origin-top bg-ice" />
            {experience.map((job) => (
              <li key={job.id} className="relative pb-4 last:pb-0" data-reveal>
                <span
                  aria-hidden="true"
                  data-timeline-dot
                  className={`absolute top-7 -left-[1.82rem] size-3 rounded-full ring-4 ring-white md:-left-[2.82rem] ${
                    job.current ? 'bg-magic' : 'bg-ice'
                  }`}
                />
                <details className="group rounded-card border border-transparent open:border-line open:bg-white open:shadow-clay" open={job.current}>
                  <summary className="flex cursor-pointer items-start justify-between gap-4 rounded-card px-4 py-5 transition-colors duration-200 hover:bg-clay md:px-6">
                    <div>
                      <p className="text-sm text-slate">
                        {job.period}
                        {job.current && (
                          <span className="ml-2 rounded-full bg-frost px-2.5 py-0.5 text-xs font-medium text-magic-deep">Current</span>
                        )}
                      </p>
                      <h3 className="mt-1 text-h3 text-navy">{job.title}</h3>
                      <p className="mt-1 text-sm font-medium text-navy">
                        {job.company}
                        {job.note && <span className="font-normal text-slate"> · {job.note}</span>}
                      </p>
                    </div>
                    <Icon name="chevronDown" className="mt-7 size-5 shrink-0 text-slate transition-transform duration-200 group-open:rotate-180" />
                  </summary>
                  <div className="px-4 pb-6 md:px-6">
                    <p className="text-navy">{job.summary}</p>
                    <ul className="mt-4 space-y-2.5 text-slate">
                      {job.duties.map((duty) => (
                        <li key={duty} className="flex gap-3">
                          <span aria-hidden="true" className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-ice" />
                          <span>{duty}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </div>

        <Stage
          section="experience"
          side="right"
          className={`${mobileStage('right')} lg:sticky lg:top-28 lg:col-span-4 lg:h-[26rem] lg:w-auto lg:self-start`}
        />
      </div>
    </section>
  )
}
