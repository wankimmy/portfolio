import type { LogoId } from './logos.ts'

/**
 * The mark on each topic tile of the Knowledge section (owner, 2026-12-07), by topic id (src/knowledge/graph.json).
 * - brand: a real product or tool, as its Simple Icons mark in its brand colour (src/content/logos.ts).
 * - icon: a concept, as a line icon in the colour of its category. Two topics that are not concepts carry one
 *   too (coordinator, 2026-12-07): Codex (a generic code icon, not its maker's trademark) and Fintech / Fiuu
 *   (a card, not a monogram: Fiuu is not one of Safwan's products). The icons are copied from Lucide
 *   (https://lucide.dev, lucide-static 1.88.0, ISC licence; some, like `code`, `terminal`, `target` and
 *   `database`, come from Feather, MIT), each one's shapes joined into one path string (a rect or circle is written out as the
 *   same outline), drawn as a 2 px round stroke on a 24 x 24 viewBox. No package is a dependency.
 *   The full licence notices are served with the site: public/third-party-notices.txt (linked as "Credits" in
 *   the footer). See art/manifest/provenance.md.
 * - monogram: one of Safwan's own products, which has no logo file in this repository: two letters of its name
 *   on a sticker in the colour of its category. Never an invented or downloaded product logo.
 * tests/content.test.tsx checks that every topic has exactly one mark.
 */
export const ICONS = {
  arrowLeftRight:
    'M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4',
  creditCard:
    'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2zM2 10h20M6 14h2',
  code:
    'M16 18l6-6-6-6M8 6l-6 6 6 6',
  wallet:
    'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4',
  layers:
    'M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83zM2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17',
  network:
    'M17 16h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1zM3 16h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1zM10 2h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1zM5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3M12 12V8',
  workflow:
    'M5 3h4a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2v-4a2 2 0 0 1 2 -2zM7 11v4a2 2 0 0 0 2 2h4M15 13h4a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2v-4a2 2 0 0 1 2 -2z',
  brainCircuit:
    'M12 13h4M12 18h6a2 2 0 0 1 2 2v1M12 8h8M12 9a4.17 4.17 0 0 1-3 4M16 8V5a2 2 0 0 1 2-2M6 18a4 4 0 0 1-2-7.465M6.004 5.125a4 4 0 0 0-2.526 5.77M6.294 6.294A3 3 0 1 1 12 5v13a4 4 0 1 1-7.967-.518M15.5 13a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0M17.5 3a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0M19.5 21a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0M19.5 8a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0',
  library:
    'M16 6l4 14M12 6v14M8 8v12M4 4v16',
  clipboardCheck:
    'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-6a1 1 0 0 1 -1 -1v-2a1 1 0 0 1 1 -1zM16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 14l2 2 4-4',
  bot:
    'M12 8V4H8M6 8h12a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-8a2 2 0 0 1 2 -2zM2 14h2M20 14h2M15 13v2M9 13v2',
  terminal:
    'M12 19h8M4 17l6-6-6-6',
  radioTower:
    'M4.9 16.1C1 12.2 1 5.8 4.9 1.9M7.8 4.7a6.14 6.14 0 0 0-.8 7.5M10 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M16.2 4.8c2 2 2.26 5.11.8 7.47M19.1 1.9a9.96 9.96 0 0 1 0 14.1M9.5 18h5M8 22l4-11 4 11',
  gauge:
    'M12 14l4-4M3.34 19a10 10 0 1 1 17.32 0',
  graduationCap:
    'M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0zM22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5',
  infinity:
    'M6 16c5 0 7-8 12-8a4 4 0 0 1 0 8c-5 0-7-8-12-8a4 4 0 1 0 0 8',
  shieldCheck:
    'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1zM9 12l2 2 4-4',
  store:
    'M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05',
  appWindow:
    'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2zM14 4v4M18 4v4M2 8h20',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3.128a4 4 0 0 1 0 7.744M22 21v-2a4 4 0 0 0-3-3.87M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0',
  target:
    'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M6 12a6 6 0 1 0 12 0a6 6 0 1 0 -12 0M10 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  // the three below mark skills that have no topic page (src/content/skills.ts: SKILL_ONLY)
  plugZap:
    'M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4ZM2 22l3-3M7.5 13.5 10 11M10.5 16.5 13 14M18 3l-4 4h6l-4 4',
  database:
    'M3 5a9 3 0 1 0 18 0a9 3 0 1 0 -18 0M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0',
  botMessageSquare:
    'M12 6V2H8M15 11v2M2 12h2M20 12h2M20 16a2 2 0 0 1-2 2H8.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 4 20.286V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2zM9 11v2',
} as const

export type IconId = keyof typeof ICONS

export type TopicMark = { kind: 'brand'; logo: LogoId } | { kind: 'icon'; icon: IconId } | { kind: 'monogram'; text: string }

export const TOPIC_MARK: Record<string, TopicMark> = {
  vue: { kind: 'brand', logo: 'vue' },
  nuxt: { kind: 'brand', logo: 'nuxt' },
  react: { kind: 'brand', logo: 'react' },
  typescript: { kind: 'brand', logo: 'typescript' },
  javascript: { kind: 'brand', logo: 'javascript' },
  tailwind: { kind: 'brand', logo: 'tailwind' },
  bootstrap: { kind: 'brand', logo: 'bootstrap' },
  threejs: { kind: 'brand', logo: 'threejs' },
  gsap: { kind: 'brand', logo: 'gsap' },
  figma: { kind: 'brand', logo: 'figma' },
  wordpress: { kind: 'brand', logo: 'wordpress' },
  laravel: { kind: 'brand', logo: 'laravel' },
  php: { kind: 'brand', logo: 'php' },
  nodejs: { kind: 'brand', logo: 'nodejs' },
  python: { kind: 'brand', logo: 'python' },
  yii2: { kind: 'brand', logo: 'yii' },
  rest: { kind: 'icon', icon: 'arrowLeftRight' },
  payments: { kind: 'icon', icon: 'creditCard' },
  fpx: { kind: 'icon', icon: 'wallet' },
  queues: { kind: 'icon', icon: 'layers' },
  architecture: { kind: 'icon', icon: 'network' },
  claudecode: { kind: 'brand', logo: 'claude' },
  codex: { kind: 'icon', icon: 'code' },
  cursor: { kind: 'brand', logo: 'cursor' },
  agentic: { kind: 'icon', icon: 'workflow' },
  llm: { kind: 'icon', icon: 'brainCircuit' },
  ollama: { kind: 'brand', logo: 'ollama' },
  rag: { kind: 'icon', icon: 'library' },
  evals: { kind: 'icon', icon: 'clipboardCheck' },
  aicoach: { kind: 'icon', icon: 'bot' },
  prompting: { kind: 'icon', icon: 'terminal' },
  nodered: { kind: 'brand', logo: 'nodered' },
  rpi: { kind: 'brand', logo: 'raspberrypi' },
  mqtt: { kind: 'brand', logo: 'mqtt' },
  arduino: { kind: 'brand', logo: 'arduino' },
  sensors: { kind: 'icon', icon: 'radioTower' },
  iotdash: { kind: 'icon', icon: 'gauge' },
  training: { kind: 'icon', icon: 'graduationCap' },
  docker: { kind: 'brand', logo: 'docker' },
  aws: { kind: 'brand', logo: 'aws' },
  nginx: { kind: 'brand', logo: 'nginx' },
  cloudflare: { kind: 'brand', logo: 'cloudflare' },
  hostinger: { kind: 'brand', logo: 'hostinger' },
  mysql: { kind: 'brand', logo: 'mysql' },
  postgres: { kind: 'brand', logo: 'postgresql' },
  redis: { kind: 'brand', logo: 'redis' },
  mariadb: { kind: 'brand', logo: 'mariadb' },
  mongodb: { kind: 'brand', logo: 'mongodb' },
  sqlite: { kind: 'brand', logo: 'sqlite' },
  git: { kind: 'brand', logo: 'git' },
  ci: { kind: 'icon', icon: 'infinity' },
  security: { kind: 'icon', icon: 'shieldCheck' },
  festivent: { kind: 'monogram', text: 'Fe' },
  bosskuai: { kind: 'monogram', text: 'Bo' },
  binaqi: { kind: 'monogram', text: 'Bi' },
  putraai: { kind: 'monogram', text: 'Pu' },
  marketplace: { kind: 'icon', icon: 'store' },
  saas: { kind: 'icon', icon: 'appWindow' },
  leadership: { kind: 'icon', icon: 'users' },
  scoping: { kind: 'icon', icon: 'target' },
}
