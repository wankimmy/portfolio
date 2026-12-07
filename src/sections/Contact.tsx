import { ChapterLabel } from '../components/ChapterLabel.tsx'
import { Icon } from '../components/Icon.tsx'
import { Logo } from '../components/Logo.tsx'
import { Stage, mobileStage } from '../components/Stage.tsx'
import { GITHUB, LINKEDIN, WHATSAPP, contactSection } from '../content/contact.ts'
import type { LogoId } from '../content/logos.ts'
import { profile } from '../content/profile.ts'
import { useReducedMotion } from '../magic/prefs.ts'
import { REPLAY_EVENT, useUi } from '../store/ui.ts'

/** The footer's logo buttons. Email stays the "Email instead" button of the section. */
const CHANNELS: readonly { label: string; href: string; logo: LogoId }[] = [
  { label: 'WhatsApp', href: WHATSAPP, logo: 'whatsapp' },
  { label: 'LinkedIn', href: LINKEDIN, logo: 'linkedin' },
  { label: 'GitHub', href: GITHUB, logo: 'github' },
]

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
    // pb-28 at every width: the page ends 7rem below the last row, so "Back to top" stands clear of the chat
    // button, which floats over the bottom right corner (at most 5rem tall with its offset)
    <footer id="contact" aria-labelledby="contact-title" className="relative border-t border-line bg-white pt-28 pb-28 lg:pt-32">
      <div className="wrap grid gap-12 lg:grid-cols-12 lg:gap-8">
        <Stage section="contact" side="left" className={`${mobileStage('left')} lg:relative lg:inset-auto lg:col-span-4 lg:h-auto lg:min-h-72 lg:w-auto`} />

        <div className="lg:col-span-8">
          <ChapterLabel section="contact" />
          <h2 id="contact-title" className="mt-5 max-w-3xl text-h2">
            {contactSection.heading}
          </h2>
          <p className="mt-5 max-w-2xl text-lead text-soft">{contactSection.copy}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a className="btn btn-primary" href={contactSection.primaryCta.href} target="_blank" rel="noopener noreferrer">
              {contactSection.primaryCta.label}
              <Icon name="arrowUpRight" className="size-4" />
            </a>
            <a className="btn btn-secondary" href={contactSection.secondaryCta.href}>
              {contactSection.secondaryCta.label}
            </a>
          </div>

          {/* the three channels as logo buttons (owner, 2026-12-07: no link lists here, and no section menu
              anywhere; the email address is the button above) */}
          <div className="foot-row" data-footer-settle>
            <ul className="foot-links" aria-label="Find me on">
              {CHANNELS.map((c) => (
                <li key={c.label}>
                  <a className="foot-link" href={c.href} target="_blank" rel="noopener noreferrer" aria-label={c.label}>
                    <Logo id={c.logo} />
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
              className={`btn btn-secondary min-h-11 px-4 text-sm ${offered ? '' : 'invisible'}`}
            >
              <Icon name="sparkles" className="size-4 text-blue" />
              Replay the magic
            </button>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 text-sm text-soft">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <p>
                © {__BUILD_YEAR__} {profile.name} · {contactSection.location}
              </p>
              {/* the licence notices of the icons the site draws (public/third-party-notices.txt) */}
              <a className="inline-flex min-h-8 items-center text-ink underline underline-offset-4 hover:text-blue" href="/third-party-notices.txt">
                Credits
              </a>
            </div>
            <a className="inline-flex min-h-8 items-center gap-1.5 text-ink hover:text-blue" href={`${base}#home`}>
              Back to top
              <Icon name="arrowUp" className="size-4" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
