/**
 * Contact channels. Every href here must match docs/revamp/audit/links-and-contact.md.
 * Owner rule: the current employer is never named anywhere on the site.
 */

export const WHATSAPP = 'https://wa.me/60177786836'
export const EMAIL = 'putrafyp@gmail.com'
export const LINKEDIN = 'https://www.linkedin.com/in/safwan-hakim/'
export const GITHUB = 'https://github.com/wankimmy'

export const whatsappLink = (message: string): string => `${WHATSAPP}?text=${encodeURIComponent(message)}`

export interface ContactLink {
  label: string
  href: string
  /** opens outside the site (new tab) */
  external: boolean
}

export const contactLinks: readonly ContactLink[] = [
  { label: 'WhatsApp', href: WHATSAPP, external: true },
  { label: 'Email', href: `mailto:${EMAIL}`, external: false },
  { label: 'LinkedIn', href: LINKEDIN, external: true },
  { label: 'GitHub', href: GITHUB, external: true },
]

/** The prefilled message used by "Start a project" (hero) and "WhatsApp me" (contact). */
export const PROJECT_MESSAGE = 'Hi Safwan, I have a project in mind!'

export const contactSection = {
  label: 'Contact',
  heading: "Got something in mind? Let's make it real.",
  copy: "Tell me what you're building, and I'll reply with honest advice, a realistic timeline, and a fair quote.",
  primaryCta: { label: 'WhatsApp me', href: whatsappLink(PROJECT_MESSAGE) },
  secondaryCta: { label: 'Email instead', href: `mailto:${EMAIL}` },
  location: 'Selangor, Malaysia',
} as const
