import { Logo } from '../components/Logo.tsx'
import { PerchStill, Stage } from '../components/Stage.tsx'
import { sticker } from '../components/Sticker.tsx'
import { PROJECT_MESSAGE, whatsappLink } from '../content/contact.ts'
import { HERO_STACK } from '../content/logos.ts'
import { hero, profile } from '../content/profile.ts'
import { HeroNight } from '../sky/HeroNight.tsx'

/*
 * The stack that floats around the wizard is HERO_STACK in src/content/logos.ts: twelve tools in three depths,
 * each as its logo in its brand colour (owner, 2026-12-07; they were words, then one palette grey). The logos are
 * decoration (aria-hidden): the names are read out once from the visually hidden line in the hero, and the full
 * list is among the Knowledge topic tiles. Where each one stands is in src/styles.css (.tok-1 to .tok-12, in the list's
 * order): the page is served with a CSP that allows no inline styles, so positions cannot be style attributes.
 */

/** The stars (.hero-star-1 to .hero-star-3 in src/styles.css). */
const STARS: readonly { faint?: boolean; keep?: boolean }[] = [{ keep: true }, { faint: true }, { faint: true }]

/**
 * The floating logos and stars. Used twice: in the hero, and by the intro layer, which draws its own copy over
 * the same place (src/magic/IntroOverlay.tsx) and lets the words drift out to where these stand.
 */
export function HeroDecor() {
  return (
    <>
      {HERO_STACK.map((w, i) => (
        <span
          key={w.text}
          aria-hidden="true"
          data-hero-word
          data-logo={w.logo}
          className={`hero-tok tok-${String(i + 1)} ${w.depth ? `hero-tok-${w.depth}` : ''} ${w.keep ? 'keep' : ''}`}
        >
          <Logo id={w.logo} brand />
        </span>
      ))}
      {STARS.map((s, i) => (
        <span
          // a fixed list, never reordered: the index is a stable key
          key={i}
          aria-hidden="true"
          data-hero-word
          className={`star hero-star-${String(i + 1)} ${s.faint ? 'star-faint' : ''} ${s.keep ? 'keep' : ''}`}
        />
      ))}
    </>
  )
}

export function Hero() {
  return (
    <section id="home" aria-labelledby="hero-title" className="hero">
      <HeroNight />
      <div data-hero-copy>
        <h1 id="hero-title" className="display hero-title">
          <span data-hero-line>{profile.name}</span> <i data-hero-line>{profile.role}</i>
        </h1>
        <p className="hero-sub" data-hero-settle>
          {hero.intro}
        </p>
        <div className="hero-acts" data-hero-settle>
          <a className={sticker({ tone: 'blue' })} href={whatsappLink(PROJECT_MESSAGE)} target="_blank" rel="noopener noreferrer">
            {hero.primaryCta}
          </a>
          <a className={sticker()} href={hero.secondaryCta.href}>
            {hero.secondaryCta.label}
          </a>
        </div>
      </div>

      <div className="hero-stage" data-hero-stage>
        <HeroDecor />
        {/* the names of the floating logos, once, for screen readers (one line: a hidden list's items read as
            overflowing boxes to the layout check) */}
        <p className="sr-only" data-hero-stack>
          Stack: {HERO_STACK.map((w) => w.text).join(', ')}.
        </p>

        <dl className="hero-facts" data-hero-settle>
          {hero.facts.map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>

        <div className="hero-cast" data-hero-cast>
          {/* the wizard's place: his still render, and the box the live 3D wizard is drawn in */}
          <div className="hero-wizard" data-wizard-slot>
            {__HERO_FALLBACK__ && (
              <img
                src={`/images/fallback/wizard-cutout.webp?v=${__CHARACTER_VERSION__}`}
                alt="A clay wizard in a blue robe and pointed hat, holding a staff and an open spellbook"
                width={508}
                height={931}
                decoding="async"
                fetchPriority="high"
                className="cut"
              />
            )}
          </div>
          <p className={sticker({ tilt: 'r3', className: 'hero-hi' })} data-hero-hi>
            {hero.availability}
          </p>
          {/* Frosty's perch: on the top edge of the label, never on its words */}
          <Stage section="home" side="corner" perch className="hero-perch">
            {__HERO_FALLBACK__ && <PerchStill />}
          </Stage>
        </div>
      </div>
    </section>
  )
}
