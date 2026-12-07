/**
 * Projects, verbatim from the previous site (src/content.js). Binaqi's "small quests with XP" is a
 * product feature of Binaqi, not site voice, so it stays.
 * Owner rule: images are real screenshots of each live site (tools/capture_project_shots.mjs), never generated art.
 */

export interface Project {
  id: string
  name: string
  kind: string
  category: string
  description: string
  /** the URL as shown on the page */
  url: string
  /** the link target (kept identical to the previous site) */
  href: string
  tech: string[]
  image: string
  alt: string
  width: number
  height: number
}

export const projectsSection = {
  label: 'Projects',
  heading: 'Products and projects I have built.',
  linkPrefix: 'Visit',
} as const

export const projects: readonly Project[] = [
  {
    id: 'binaqi',
    name: 'Binaqi',
    kind: 'My startup',
    category: 'Islamic habit app',
    description:
      'The Islamic habit app that keeps you consistent in solat. Log daily prayers, finish small quests with XP, and learn from short lessons with cited sources. Runs on the web and as an Android app.',
    url: 'binaqi.com',
    href: 'https://binaqi.com/',
    tech: ['Nuxt', 'Laravel', 'PostgreSQL', 'Redis', 'Expo', 'Docker'],
    image: '/images/projects/binaqi.webp',
    alt: 'Screenshot of the Binaqi home page: the headline and a phone showing the prayer tracker',
    width: 1280,
    height: 800,
  },
  {
    id: 'festivent',
    name: 'Festivent',
    kind: 'My startup',
    category: 'Event marketplace',
    description:
      'An event marketplace for Malaysia: book trusted vendors for weddings, birthdays and corporate dinners, from caterers to photographers.',
    url: 'festivent.com.my',
    href: 'https://festivent.com.my/home',
    tech: ['Laravel', 'MySQL', 'Bootstrap', 'Hostinger'],
    image: '/images/projects/festivent.webp',
    alt: 'Screenshot of the Festivent home page with its vendor search and booking headline',
    width: 1280,
    height: 800,
  },
  {
    id: 'bossku-superpowers',
    name: 'Bossku Superpowers',
    kind: 'Open source',
    category: 'AI coding agent toolkit',
    description:
      'Skills tell your AI coding agent what to do; Bossku checks that it did. It makes the agent test its code, stops risky commands and remembers your rules. For Claude Code, Codex, Cursor and OpenCode. Formerly Bossku AI.',
    url: 'github.com/wankimmy/Bossku-Superpowers',
    href: 'https://github.com/wankimmy/Bossku-Superpowers',
    tech: ['Python', 'CLI', 'Skills', 'Claude Code', 'Codex', 'Cursor'],
    image: '/images/projects/bossku-superpowers.webp',
    alt: 'Screenshot of the Bossku Superpowers repository on GitHub',
    width: 1280,
    height: 800,
  },
  {
    id: 'putra-ai',
    name: 'Putra AI',
    kind: 'My startup',
    category: 'AI software',
    description: 'AI-powered software built for real work: products that solve practical business problems across industries.',
    url: 'putra.ai',
    href: 'https://putra.ai/',
    tech: ['Laravel', 'Docker', 'Hostinger'],
    image: '/images/projects/putra-ai.webp',
    alt: 'Screenshot of the Putra AI home page with the headline AI Software Built for Real Work',
    width: 1280,
    height: 800,
  },
  {
    id: 'my-fresh-storage',
    name: 'My Fresh Storage',
    kind: 'Client',
    category: 'Meat e-commerce',
    description:
      'Premium frozen meat delivery for West Malaysia, rebuilt from WooCommerce into a custom Laravel and Inertia store: redesign, admin CMS, catalog, and checkout.',
    url: 'myfreshstorage.com.my',
    href: 'https://www.myfreshstorage.com.my/',
    tech: ['Laravel', 'Vue', 'Inertia', 'MariaDB', 'Docker', 'Fiuu'],
    image: '/images/projects/my-fresh-storage.webp',
    alt: 'Screenshot of the My Fresh Storage home page with cuts of beef and the delivery headline',
    width: 1280,
    height: 800,
  },
  {
    id: 'makanbuddy',
    name: 'MakanBuddy',
    kind: 'Client',
    category: 'Malaysian food community',
    description:
      'Weekly ranking of Malaysian food voted by diners, not critics. One vote per category per week, nominations from the community, no paid crowns.',
    url: 'makanbuddy.com',
    href: 'https://makanbuddy.com/',
    tech: ['Next.js', 'React', 'Laravel', 'Filament', 'Tailwind'],
    image: '/images/projects/makanbuddy.webp',
    alt: 'Screenshot of the MakanBuddy home page: a plate of nasi lemak under the ranking headline',
    width: 1280,
    height: 800,
  },
]
