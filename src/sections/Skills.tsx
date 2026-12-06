import { SectionHeader } from '../components/SectionHeader.tsx'
import { Stage, mobileStage } from '../components/Stage.tsx'
import { skillGroups, skillsSection } from '../content/skills.ts'

export function Skills() {
  return (
    <section id="tech" aria-labelledby="tech-title" className="relative bg-clay pt-28 pb-20 lg:py-32">
      <div className="wrap grid gap-12 lg:grid-cols-12 lg:gap-8">
        <Stage section="tech" side="left" className={`${mobileStage('left')} lg:relative lg:inset-auto lg:col-span-4 lg:h-auto lg:min-h-80 lg:w-auto`} />

        <div className="lg:col-span-8">
          <SectionHeader id="tech-title" label={skillsSection.label} heading={skillsSection.heading} />
          <div className="mt-12 space-y-10">
            {skillGroups.map((group) => (
              <div key={group.id} data-reveal>
                <h3 className="text-h3">{group.label}</h3>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {group.items.map((item) => (
                    <li key={item} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium text-navy">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
