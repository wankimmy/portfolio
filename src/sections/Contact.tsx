import { Icon } from '../components/Icon.tsx'
import { Stage, mobileStage } from '../components/Stage.tsx'
import { contactLinks, contactSection } from '../content/contact.ts'
import { profile } from '../content/profile.ts'
import { sections } from '../content/sections.ts'
import { useReducedMotion } from '../magic/prefs.ts'
import { REPLAY_EVENT, useUi } from '../store/ui.ts'

/** Contact section and site footer in one landmark, as on the previous site (#contact). */
export function Contact({ base }: { base: '' | '/' }) {
  // offered only while the 3D layer listens for the event (setMagicReady) and motion is allowed: the summoning
  // is a flight, and under reduced motion there is no intro, so the button would do nothing
  const magicReady = useUi((s) => s.magicReady)
  const reduced = useReducedMotion()
  const offered = magicReady && !reduced
  const replay = (): void => {
    window.dispatchEvent(new CustomEvent(REPLAY_EVENT))
  }

  return (
    <footer id="contact" aria-labelledby="contact-title" className="relative border-t border-line bg-white pt-28 pb-28 lg:pt-32 lg:pb-16" data-inert-when-menu>
      <div className="wrap grid gap-12 lg:grid-cols-12 lg:gap-8">
        <Stage section="contact" side="left" className={`${mobileStage('left')} lg:relative lg:inset-auto lg:col-span-4 lg:h-auto lg:min-h-72 lg:w-auto`} />

        <div className="lg:col-span-8">
          <p className="eyebrow">{contactSection.label}</p>
          <h2 id="contact-title" className="mt-4 max-w-3xl text-h2">
            {contactSection.heading}
          </h2>
          <p className="mt-5 max-w-2xl text-lead text-slate">{contactSection.copy}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a className="btn btn-primary" href={contactSection.primaryCta.href} target="_blank" rel="noopener noreferrer">
              {contactSection.primaryCta.label}
              <Icon name="arrowUpRight" className="size-4" />
            </a>
            <a className="btn btn-secondary" href={contactSection.secondaryCta.href}>
              {contactSection.secondaryCta.label}
            </a>
          </div>

          <div className="mt-16 grid gap-10 border-t border-line pt-10 sm:grid-cols-2" data-footer-settle>
            <nav aria-label="Footer sections">
              <h3 className="text-xs font-medium tracking-[0.08em] text-slate uppercase">Sections</h3>
              <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                {sections.map((s) => (
                  <li key={s.id}>
                    <a className="inline-flex min-h-8 items-center text-navy transition-colors duration-200 hover:text-magic-deep" href={`${base}#${s.id}`}>
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <div>
              <h3 className="text-xs font-medium tracking-[0.08em] text-slate uppercase">Elsewhere</h3>
              <ul className="mt-4 space-y-1 text-sm">
                {contactLinks.map((c) => (
                  <li key={c.label}>
                    <a
                      className="link inline-flex min-h-8 min-w-6 items-center"
                      href={c.href}
                      {...(c.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    >
                      {c.label}
                    </a>
                  </li>
                ))}
              </ul>
              {/* its space is kept from the first paint (no late layout shift at the page end); until the 3D
                  layer is ready it is invisible, so it is out of the tab order and the accessibility tree */}
              <button
                type="button"
                onClick={replay}
                disabled={!offered}
                aria-hidden={!offered || undefined}
                className={`btn btn-secondary mt-6 min-h-11 px-4 text-sm ${offered ? '' : 'invisible'}`}
              >
                <Icon name="sparkles" className="size-4 text-magic" />
                Replay the magic
              </button>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 text-sm text-slate">
            <p>
              © {__BUILD_YEAR__} {profile.name} · {contactSection.location}
            </p>
            <a className="inline-flex min-h-8 items-center gap-1.5 text-navy hover:text-magic-deep" href={`${base}#home`}>
              Back to top
              <Icon name="arrowUp" className="size-4" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
