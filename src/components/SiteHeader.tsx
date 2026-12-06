import { useEffect, useRef, useState } from 'react'
import { contactLinks } from '../content/contact.ts'
import { profile } from '../content/profile.ts'
import { sections } from '../content/sections.ts'
import { useUi } from '../store/ui.ts'
import { Icon } from './Icon.tsx'

/** Everything outside the header that must not take focus while the mobile menu is open. */
const INERT_SELECTOR = '[data-inert-when-menu]'

function setPageInert(inert: boolean): void {
  document.documentElement.classList.toggle('menu-open', inert)
  document.querySelectorAll<HTMLElement>(INERT_SELECTOR).forEach((el) => {
    el.inert = inert
  })
}

/** Which section is in the reading zone, for aria-current on the nav. Home page only. */
function useActiveSection(enabled: boolean): string | null {
  const [active, setActive] = useState<string | null>(null)
  useEffect(() => {
    if (!enabled || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id)
        }
      },
      { rootMargin: '-45% 0px -50% 0px' },
    )
    for (const s of sections) {
      const el = document.getElementById(s.id)
      if (el) observer.observe(el)
    }
    return () => {
      observer.disconnect()
    }
  }, [enabled])
  return active
}

/** `base` is '' on the home page (plain #anchors) and '/' elsewhere (/#anchors). */
export function SiteHeader({ base }: { base: '' | '/' }) {
  const menuOpen = useUi((s) => s.menuOpen)
  const setMenuOpen = useUi((s) => s.setMenuOpen)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const active = useActiveSection(base === '')

  useEffect(() => {
    setPageInert(menuOpen)
    if (!menuOpen) return
    panelRef.current?.querySelector<HTMLElement>('a')?.focus()

    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        toggleRef.current?.focus()
      }
    }
    const wide = window.matchMedia('(min-width: 64rem)')
    const onWide = (): void => {
      if (wide.matches) setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    wide.addEventListener('change', onWide)
    return () => {
      document.removeEventListener('keydown', onKey)
      wide.removeEventListener('change', onWide)
      setPageInert(false)
    }
  }, [menuOpen, setMenuOpen])

  const closeFromLink = (): void => {
    // release the page before the browser follows the anchor
    setPageInert(false)
    setMenuOpen(false)
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <div className="wrap flex h-16 items-center justify-between gap-6 lg:h-[4.5rem]">
        {/* closes the mobile menu first: otherwise the page stays inert and lands mid-scroll, not at the top */}
        <a href={`${base}#home`} onClick={closeFromLink} className="text-base font-semibold tracking-tight text-navy">
          {profile.name}
        </a>

        <nav aria-label="Sections" className="hidden lg:block">
          <ul className="flex items-center gap-5 xl:gap-7">
            {sections
              .filter((s) => s.inBar)
              .map((s) => (
                <li key={s.id}>
                  <a
                    href={`${base}#${s.id}`}
                    aria-current={active === s.id ? 'location' : undefined}
                    className="inline-flex min-h-11 items-center text-sm text-slate transition-colors duration-200 hover:text-navy aria-[current=location]:text-navy aria-[current=location]:underline aria-[current=location]:decoration-ice aria-[current=location]:decoration-2 aria-[current=location]:underline-offset-8"
                  >
                    {s.short ?? s.label}
                  </a>
                </li>
              ))}
          </ul>
        </nav>

        <button
          ref={toggleRef}
          type="button"
          className="btn btn-secondary min-h-11 px-4 lg:hidden"
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          onClick={() => {
            setMenuOpen(!menuOpen)
          }}
        >
          <Icon name={menuOpen ? 'close' : 'menu'} />
          <span>{menuOpen ? 'Close' : 'Menu'}</span>
        </button>
      </div>

      <div
        ref={panelRef}
        id="mobile-menu"
        hidden={!menuOpen}
        data-lenis-prevent
        className="fixed inset-x-0 top-16 bottom-0 overflow-y-auto border-t border-line bg-white lg:hidden"
      >
        <nav aria-label="Site menu" className="wrap py-6">
          <ul className="divide-y divide-line">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`${base}#${s.id}`}
                  onClick={closeFromLink}
                  className="flex min-h-12 items-center justify-between py-3 text-h3 text-navy"
                >
                  {s.label}
                  <Icon name="arrowRight" className="size-5 text-slate" />
                </a>
              </li>
            ))}
          </ul>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3" aria-label="Contact">
            {contactLinks.map((c) => (
              <li key={c.label}>
                <a
                  className="link inline-flex min-h-11 items-center"
                  href={c.href}
                  {...(c.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                >
                  {c.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  )
}

export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only z-50 rounded-full bg-navy px-5 py-3 font-medium text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
    >
      Skip to content
    </a>
  )
}
