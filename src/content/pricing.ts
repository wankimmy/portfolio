/** Plans and prices, verbatim from the previous site (src/content.js). Prices are MYR starting estimates. */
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
      'Up to 5 custom-designed pages',
      'Mobile-friendly and fast loading',
      'Basic SEO and analytics setup',
      'WhatsApp and contact integration',
      'Delivered in 1 to 2 weeks',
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
      'Custom Laravel and Vue build',
      'Payment gateway (FPX, cards, e-wallets)',
      'Admin dashboard and reporting',
      'Hosting and deployment included',
      'Delivered in 4 to 6 weeks',
      '2 months of free support',
    ],
  },
  {
    id: 'custom-system-mvp',
    name: 'Custom System / MVP',
    tagline: 'Turn your startup idea into a working product.',
    price: 8000,
    cta: 'Discuss my idea',
    features: [
      'Full SaaS MVP with user accounts',
      'AI features and API integrations',
      'Docker-based cloud deployment',
      'Security review included',
      'Roadmap and architecture advice',
      '3 months of free support',
    ],
  },
]

export const carePlan = {
  id: 'care-plan',
  name: 'Care Plan',
  copy: 'Already have a site? I keep it healthy: hosting, updates, backups, and small tweaks handled for you.',
  price: 200,
  cta: 'Ask about care',
} as const

/** "RM 1,500": the format the previous site rendered. */
export const formatRM = (amount: number): string => `RM ${amount.toLocaleString('en-US')}`

export const planLink = (plan: Plan): string =>
  whatsappLink(`Hi Safwan, I'm interested in the ${plan.name} package from your portfolio.`)

export const carePlanLink = (): string => whatsappLink(`Hi Safwan, I'm interested in the ${carePlan.name} from your portfolio.`)
