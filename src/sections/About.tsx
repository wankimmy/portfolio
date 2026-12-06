import { SectionHeader } from '../components/SectionHeader.tsx'
import { Stage, mobileStage } from '../components/Stage.tsx'
import { about, profile } from '../content/profile.ts'

export function About() {
  return (
    <section id="about" aria-labelledby="about-title" className="relative bg-clay pt-28 pb-20 lg:py-32">
      <div className="wrap grid gap-12 lg:grid-cols-12 lg:gap-8">
        <Stage section="about" side="left" className={`${mobileStage('left')} lg:relative lg:inset-auto lg:col-span-4 lg:h-auto lg:min-h-80 lg:w-auto`} />

        <div className="lg:col-span-8">
          <SectionHeader id="about-title" label={about.label} heading={about.heading} />
          <div className="mt-8 max-w-2xl space-y-5">
            <p className="text-lead text-navy" data-reveal>
              {about.lead}
            </p>
            <p className="text-slate" data-reveal>
              {about.body}
            </p>
            <p className="text-lead font-medium text-magic-deep italic" data-reveal>
              {about.motto}
            </p>
          </div>

          <ul className="mt-12 grid gap-6 border-t border-line pt-8 md:grid-cols-3" aria-label="How I work">
            {about.principles.map((p) => (
              <li key={p.name} data-reveal>
                <h3 className="font-semibold text-navy">{p.name}</h3>
                <p className="mt-1.5 text-sm text-slate">{p.copy}</p>
              </li>
            ))}
          </ul>

          <section aria-labelledby="glance-title" className="mt-12 rounded-card bg-white p-6 shadow-clay md:p-8" data-reveal>
            <h3 id="glance-title" className="text-h3">
              Profile at a glance
            </h3>
            <dl className="mt-6 grid gap-x-8 gap-y-5 text-sm md:grid-cols-2">
              <div>
                <dt className="text-slate">Name</dt>
                <dd className="mt-1 font-medium">{profile.name}</dd>
              </div>
              <div>
                <dt className="text-slate">Current role</dt>
                <dd className="mt-1 font-medium">{about.currentRole}</dd>
              </div>
              <div>
                <dt className="text-slate">Location</dt>
                <dd className="mt-1 font-medium">{profile.location}</dd>
              </div>
              <div>
                <dt className="text-slate">Experience</dt>
                <dd className="mt-1 font-medium">{profile.years} years</dd>
              </div>
              <div>
                <dt className="text-slate">Languages</dt>
                <dd className="mt-1 font-medium">{profile.languages.join(', ')}</dd>
              </div>
              <div className="md:col-span-2">
                <dt className="text-slate">Education</dt>
                <dd className="mt-1">
                  <ul className="space-y-2">
                    {profile.education.map((e) => (
                      <li key={e.what}>
                        <span className="font-medium">{e.what}</span>, {e.where}{' '}
                        <span className="whitespace-nowrap text-slate">({e.when})</span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </section>
  )
}
