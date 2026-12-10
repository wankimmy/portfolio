/**
 * Plans and prices. Prices are MYR starting estimates. Owner, 2026-12-10: every line in plain words a client who
 * is not technical understands (no Laravel, Vue, Docker, SaaS, API or MVP), and the Care Plan is RM 500 a month.
 * The facts are the previous site's (src/content.js); only the wording changed.
 */
import { whatsappLink } from './contact.ts'

export interface Plan {
  id: string
  name: string
  tagline: string
  price: number
  popular?: boolean
  cta: string
  features: string[]
}

export const pricingSection = {
  label: 'Pricing',
  heading: 'Honest pricing, no hidden traps.',
  popularBadge: 'Most popular',
  footnote:
    "Prices are starting estimates in MYR, and every project is scoped honestly after a free chat. Student or non-profit? Talk to me, I'm flexible.",
} as const

export const plans: readonly Plan[] = [
  {
    id: 'starter-website',
    name: 'Starter Website',
    tagline: 'For small businesses that need to look good online.',
    price: 1500,
    cta: 'Start a website',
    features: [
      'Up to 5 pages, designed for your brand',
      'Looks great on phones and loads fast',
      'Easy to find on Google, with visitor stats',
      'WhatsApp and contact form built in',
      'Ready in 1 to 2 weeks',
      '1 month of free support',
    ],
  },
  {
    id: 'business-web-app',
    name: 'Business Web App',
    tagline: 'Online stores, bookings, and custom dashboards.',
    price: 4500,
    popular: true,
    cta: 'Build my app',
    features: [
      'Built around how your business works',
      'Take card, FPX and e-wallet payments',
      'Your own admin panel with sales reports',
      'Hosting and launch handled for you',
      'Ready in 4 to 6 weeks',
      '2 months of free support',
    ],
  },
  {
    id: 'custom-system-mvp',
    name: 'Custom System',
    tagline: 'Turn your startup idea into a working product.',
    price: 8000,
    cta: 'Discuss my idea',
    features: [
      'A working first version with user sign-in',
      'AI features that work with your tools',
      'Set up on a secure, reliable cloud server',
      'Security check before launch',
      'A clear plan for what to build next',
      '3 months of free support',
    ],
  },
]

export const carePlan = {
  id: 'care-plan',
  name: 'Care Plan',
  copy: 'Already have a site? I keep it healthy: hosting, updates, backups, and small tweaks handled for you.',
  price: 500,
  cta: 'Ask about care',
} as const

/** "RM 1,500": the format the previous site rendered. */
export const formatRM = (amount: number): string => `RM ${amount.toLocaleString('en-US')}`

export const planLink = (plan: Plan): string =>
  whatsappLink(`Hi Safwan, I'm interested in the ${plan.name} package from your portfolio.`)

export const carePlanLink = (): string => whatsappLink(`Hi Safwan, I'm interested in the ${carePlan.name} from your portfolio.`)
