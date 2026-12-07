import { useEffect, useRef } from 'react'
import { PROJECT_MESSAGE, whatsappLink } from '../content/contact.ts'
import { hero, profile } from '../content/profile.ts'
import { SoundToggle } from './SoundToggle.tsx'
import { Seal, sticker } from './Sticker.tsx'
import { ThemeToggle } from './ThemeToggle.tsx'

/**
 * Four stickers and no menu (owner, 2026-12-07: the section navigation is gone, on desktop and on phones): the
 * seal, the speaker button that mutes the magic sounds (SoundToggle.tsx), the dark mode button (ThemeToggle.tsx)
 * and "Start a project". A visitor reads the page by scrolling; every section keeps its id, so a link to one
 * (/#about, /#skills, /#contact) still lands on it.
 *
 * From tablets up they float over the page at the very top and stand on a solid bar with a hairline once it has
 * scrolled; on phones the header is always that bar. Nothing shows under it.
 * `base` is '' on the home page (a plain #anchor) and '/' elsewhere.
 */
export function SiteHeader({ base }: { base: '' | '/' }) {
  const headerRef = useRef<HTMLElement>(null)

  // Past the very top the floating header takes a solid ground (styles.css .hd[data-scrolled]). The flag is set
  // on the node, so scrolling never renders the header again.
  useEffect(() => {
    const header = headerRef.current
    if (!header) return
    const update = (): void => {
      header.toggleAttribute('data-scrolled', window.scrollY > 4)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => {
      window.removeEventListener('scroll', update)
    }
  }, [])

  return (
    <header ref={headerRef} className="hd">
      <div className="hd-start">
        {/* the name starts with the letters people see on the seal (WCAG 2.5.3, label in name) */}
        <a href={`${base}#home`} className="hd-logo" aria-label={`SH, ${profile.name}, back to top`}>
          <Seal />
        </a>
        <SoundToggle />
        <ThemeToggle />
      </div>
      <a className={sticker({ tone: 'blue', tilt: 'r3', className: 'hd-cta' })} href={whatsappLink(PROJECT_MESSAGE)} target="_blank" rel="noopener noreferrer">
        {hero.primaryCta}
      </a>
    </header>
  )
}

export function SkipLink() {
  return (
    <a href="#main" className={sticker({ tone: 'ink', className: 'sr-only z-50 focus:not-sr-only focus:fixed focus:top-3 focus:left-3' })}>
      Skip to content
    </a>
  )
}
