import { Icon } from '../components/Icon.tsx'
import { SectionHeader } from '../components/SectionHeader.tsx'
import { Stage, mobileStage } from '../components/Stage.tsx'
import { certificates, certificatesSection } from '../content/certificates.ts'

export function Certificates() {
  return (
    <section id="certificates" aria-labelledby="certificates-title" className="relative pt-28 pb-20 lg:py-32">
      <div className="wrap grid gap-12 lg:grid-cols-12 lg:gap-8">
        <Stage section="certificates" side="left" className={`${mobileStage('left')} lg:relative lg:inset-auto lg:col-span-4 lg:h-auto lg:min-h-64 lg:w-auto`} />

        <div className="lg:col-span-8">
          <SectionHeader id="certificates-title" label={certificatesSection.label} heading={certificatesSection.heading} />
          <ul className="mt-12 divide-y divide-line border-y border-line">
            {certificates.map((c) => (
              <li key={c.id} className="grid gap-2 py-6 sm:grid-cols-[4.5rem_1fr_auto] sm:items-center sm:gap-6" data-reveal>
                <p className="text-sm font-medium text-slate">{c.year}</p>
                <div>
                  <h3 className="font-semibold text-navy">{c.name}</h3>
                  <p className="mt-0.5 text-sm text-slate">{c.issuer}</p>
                </div>
                <a className="link inline-flex min-h-11 items-center gap-1.5 text-sm font-medium" href={c.file} target="_blank" rel="noopener noreferrer">
                  <Icon name="file" className="size-4" />
                  {certificatesSection.linkText}
                  <span className="sr-only">
                    : {c.name} (PDF)
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
