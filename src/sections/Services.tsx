import { SectionHeader } from '../components/SectionHeader.tsx'
import { Stage, mobileStage } from '../components/Stage.tsx'
import { services, servicesSection } from '../content/services.ts'

export function Services() {
  return (
    <section id="services" aria-labelledby="services-title" className="relative pt-28 pb-20 lg:py-32">
      <div className="wrap">
        <div className="grid gap-8 lg:grid-cols-12">
          <SectionHeader id="services-title" label={servicesSection.label} heading={servicesSection.heading} className="lg:col-span-8">
            <p className="mt-5 text-lead text-slate" data-reveal>
              {servicesSection.intro}
            </p>
          </SectionHeader>
          <Stage section="services" side="right" className={`${mobileStage('right')} lg:relative lg:inset-auto lg:col-span-4 lg:h-48 lg:w-auto`} />
        </div>

        <ul className="mt-14 grid border-t border-line md:grid-cols-2 lg:grid-cols-3">
          {services.map((s) => (
            <li key={s.id} className="border-b border-line py-8 md:px-6 md:odd:border-r lg:border-r lg:odd:border-r lg:[&:nth-child(3n)]:border-r-0" data-reveal>
              <p className="inline-flex rounded-full bg-frost px-3 py-1 text-xs font-medium text-magic-deep">{s.tag}</p>
              <h3 className="mt-4 text-h3">{s.title}</h3>
              <p className="mt-3 text-slate">{s.description}</p>
              <ul className="mt-5 space-y-2 text-sm text-navy">
                {s.points.map((p) => (
                  <li key={p} className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-ice" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
