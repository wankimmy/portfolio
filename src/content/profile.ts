/**
 * Who Safwan is. Sourced from the owner's resume (Nov 2026) and the previous site copy
 * (src/content.js at commit eaa2eaa1). Reworded only where docs/revamp/audit/migration-map.md says so.
 */

export interface Education {
  what: string
  where: string
  when: string
}

export const profile = {
  name: 'Safwan Hakim',
  role: 'Software Tech Lead',
  roleLong: 'Software Tech Lead and Senior Full-Stack and AI Engineer',
  years: 9,
  location: 'Selangor, Malaysia',
  languages: ['Mandarin', 'English', 'Bahasa Melayu'],
  education: [
    { what: 'Bachelor in Computer Engineering', where: 'Management and Science University', when: '2019 - 2024' },
    { what: 'Diploma in Computer Engineering', where: 'University of Kuala Lumpur MIIT', when: '2014 - 2017' },
  ] satisfies Education[],
} as const

export const hero = {
  eyebrow: `${profile.role} · ${profile.location}`,
  headline: profile.roleLong,
  intro: 'Nine years across fintech, ERP, e-commerce and property.',
  availability: 'Available for client work.',
  primaryCta: 'Start a project',
  secondaryCta: { label: 'View projects', href: '#projects' },
  facts: [
    { label: 'Role', value: 'Software Tech Lead' },
    { label: 'Experience', value: '9 years' },
    { label: 'Industries', value: 'Fintech / ERP / E-commerce / AI' },
  ],
} as const

export const about = {
  label: 'About',
  heading: 'I like building products that are useful for the community.',
  lead: 'I do not just write code. I think about the full product: the design, the flow, the system behind it, how people use it and how you want to sell it.',
  body: 'Over the years, I have worked as a software engineer and a manager. I still like solving real problems and keeping things done.',
  motto: 'Cheap cheap no good, good good no cheap.',
  principles: [
    { name: 'Keep it simple', copy: 'Simple is better than complex.' },
    { name: 'Keep it nice', copy: 'Beautiful design and smooth user experience.' },
    { name: 'Keep it useful', copy: 'Every feature should help the user, not add noise.' },
  ],
  /** The current employer is never named (owner rule). */
  currentRole: 'Software Tech Lead · Confidential (property company)',
} as const

/**
 * The owner's own 0-100 ratings from the previous "character sheet".
 * NOT rendered: brief section 14 forbids proficiency percentages without a source.
 * Kept here so the facts are not lost; see docs/revamp/reports/foundation-migration.md.
 */
export const selfAssessment = [
  { label: 'Backend', value: 95 },
  { label: 'Frontend', value: 92 },
  { label: 'Architecture', value: 90 },
  { label: 'Code review', value: 93 },
  { label: 'Team leading', value: 88 },
  { label: 'Shipping on time', value: 97 },
] as const
