/**
 * <head> tags per prerendered page. Title, description, canonical and OG values keep the previous site's
 * (docs/revamp/audit/seo.md); og:description drops the retired RPG phrase. JSON-LD uses only facts from
 * src/content: no employer (owner rule), no invented claims.
 */
import { certificates } from '../content/certificates.ts'
import { EMAIL, GITHUB, LINKEDIN } from '../content/contact.ts'
import { profile } from '../content/profile.ts'
import { skillGroups } from '../content/skills.ts'
import { categoryLabel, getNode } from '../knowledge/graph.ts'
import type { Route } from '../routes.ts'

export const SITE_URL = 'https://safwanhakim.com'
export const HOME_TITLE = 'Safwan Hakim | Software Tech Lead, Full-Stack and AI Engineer'
export const HOME_DESCRIPTION =
  'Safwan Hakim is a software tech lead and senior full-stack and AI engineer in Selangor, Malaysia. Nine years across fintech, ERP, e-commerce and AI. Available for client work.'
export const OG_DESCRIPTION =
  'Nine years across fintech, ERP, e-commerce and AI. Web apps, payments, AI chatbots and DevOps for clients.'
// Chat apps cache the preview by URL: raise ?v= whenever og-cover.jpg changes, so they fetch it again.
export const OG_IMAGE = `${SITE_URL}/images/og-cover.jpg?v=2`
export const OG_IMAGE_ALT =
  'Home page of safwanhakim.com: Safwan Hakim, Software Tech Lead, above a cartoon wizard and a small white dragon.'

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** JSON inside <script> must not be able to close the tag. */
const jsonLd = (data: unknown): string =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`

const truncate = (text: string, max = 158): string => (text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…`)

const PERSON_ID = `${SITE_URL}/#person`
const WEBSITE_ID = `${SITE_URL}/#website`

function personLd(): Record<string, unknown> {
  return {
    '@type': 'Person',
    '@id': PERSON_ID,
    name: profile.name,
    url: `${SITE_URL}/`,
    jobTitle: profile.role,
    description: HOME_DESCRIPTION,
    email: `mailto:${EMAIL}`,
    address: { '@type': 'PostalAddress', addressRegion: 'Selangor', addressCountry: 'MY' },
    knowsLanguage: [...profile.languages],
    alumniOf: profile.education.map((e) => ({ '@type': 'CollegeOrUniversity', name: e.where })),
    knowsAbout: skillGroups.flatMap((g) => g.items),
    hasCredential: certificates.map((c) => ({
      '@type': 'EducationalOccupationalCredential',
      name: c.name,
      dateCreated: c.year,
      recognizedBy: { '@type': 'Organization', name: c.issuer },
      url: `${SITE_URL}${c.file}`,
    })),
    sameAs: [LINKEDIN, GITHUB],
  }
}

interface PageMeta {
  title: string
  description: string
  path: string
  ogType: 'website' | 'profile' | 'article'
  robots?: string
  ld?: unknown
}

function metaFor(route: Route): PageMeta {
  if (route.kind === 'home') {
    return {
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
      path: '/',
      ogType: 'website',
      ld: {
        '@context': 'https://schema.org',
        '@graph': [
          personLd(),
          { '@type': 'WebSite', '@id': WEBSITE_ID, url: `${SITE_URL}/`, name: profile.name, inLanguage: 'en' },
          {
            '@type': 'ProfilePage',
            '@id': `${SITE_URL}/#profile`,
            url: `${SITE_URL}/`,
            name: HOME_TITLE,
            isPartOf: { '@id': WEBSITE_ID },
            mainEntity: { '@id': PERSON_ID },
          },
        ],
      },
    }
  }
  const node = route.kind === 'knowledge' ? getNode(route.id) : undefined
  if (node) {
    const url = `${SITE_URL}${node.contentPath}`
    return {
      title: `${node.label} | Knowledge Universe | ${profile.name}`,
      description: truncate(`${node.label} (${categoryLabel(node.category)}): ${node.summary}`),
      path: node.contentPath,
      ogType: 'article',
      ld: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebPage',
            '@id': url,
            url,
            name: `${node.label} | Knowledge Universe`,
            description: node.summary,
            isPartOf: { '@id': WEBSITE_ID },
            about: { '@type': 'Thing', name: node.label },
            author: { '@id': PERSON_ID },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'Knowledge Universe', item: `${SITE_URL}/#star-map` },
              { '@type': 'ListItem', position: 3, name: node.label, item: url },
            ],
          },
        ],
      },
    }
  }
  return {
    title: `Page not found | ${profile.name}`,
    description: 'This page does not exist.',
    path: '/404.html',
    ogType: 'website',
    robots: 'noindex',
  }
}

/** The tags that replace <!--head:start-->...<!--head:end--> in index.html. */
export function headFor(route: Route): string {
  const m = metaFor(route)
  const url = `${SITE_URL}${m.path}`
  const tags = [
    `<title>${escapeHtml(m.title)}</title>`,
    `<meta name="description" content="${escapeHtml(m.description)}" />`,
    m.robots ? `<meta name="robots" content="${m.robots}" />` : `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="${m.ogType}" />`,
    `<meta property="og:site_name" content="${profile.name}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${escapeHtml(m.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(route.kind === 'home' ? OG_DESCRIPTION : m.description)}" />`,
    `<meta property="og:image" content="${OG_IMAGE}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escapeHtml(OG_IMAGE_ALT)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(m.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(route.kind === 'home' ? OG_DESCRIPTION : m.description)}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtml(OG_IMAGE_ALT)}" />`,
  ]
  if (m.ld) tags.push(jsonLd(m.ld))
  return tags.join('\n    ')
}

export function sitemapXml(paths: readonly string[]): string {
  const urls = paths.map((p) => `  <url><loc>${SITE_URL}${p}</loc></url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}
