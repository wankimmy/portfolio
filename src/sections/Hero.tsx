import { Stage } from '../components/Stage.tsx'
import { Icon } from '../components/Icon.tsx'
import { contactLinks, PROJECT_MESSAGE, whatsappLink } from '../content/contact.ts'
import { hero, profile } from '../content/profile.ts'

export function Hero() {
  return (
    <section id="home" aria-labelledby="hero-title" className="relative">
      <div className="wrap grid gap-10 pt-12 pb-20 md:pt-16 lg:grid-cols-12 lg:items-center lg:gap-8 lg:pt-20 lg:pb-28">
        <div className="lg:col-span-7" data-hero-copy>
          <p className="eyebrow">{hero.eyebrow}</p>
          <h1 id="hero-title" className="mt-5 text-display">
            {profile.name}
          </h1>
          <p className="mt-6 max-w-2xl text-lead font-medium text-navy">{hero.headline}</p>
          <p className="mt-4 max-w-xl text-slate">
            {hero.intro} {hero.availability}
          </p>

          <div className="mt-9 flex flex-wrap gap-3">
            <a className="btn btn-primary" href={whatsappLink(PROJECT_MESSAGE)} target="_blank" rel="noopener noreferrer">
              {hero.primaryCta}
              <Icon name="arrowUpRight" className="size-4" />
            </a>
            <a className="btn btn-secondary" href={hero.secondaryCta.href}>
              {hero.secondaryCta.label}
            </a>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="Contact links">
            {contactLinks.map((c) => (
              <li key={c.label}>
                <a
                  className="link inline-flex min-h-6 items-center"
                  href={c.href}
                  {...(c.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                >
                  {c.label}
                </a>
              </li>
            ))}
          </ul>

          <dl className="mt-12 grid max-w-2xl grid-cols-1 gap-y-5 border-t border-line pt-8 sm:grid-cols-[auto_auto_1fr] sm:gap-x-10">
            {hero.facts.map((f) => (
              <div key={f.label}>
                <dt className="text-xs font-medium tracking-[0.08em] text-slate uppercase">{f.label}</dt>
                <dd className="mt-1.5 font-medium text-navy">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <Stage
          section="home"
          side="right"
          className="mx-auto aspect-[4/3] w-full max-w-md sm:aspect-[4/5] lg:col-span-5 lg:max-w-none"
        >
          {__HERO_FALLBACK__ && (
            <img
              src="/images/fallback/dragon-hero.webp"
              alt=""
              width={1200}
              height={1500}
              decoding="async"
              className="absolute inset-0 size-full object-contain"
            />
          )}
        </Stage>
      </div>
    </section>
  )
}
