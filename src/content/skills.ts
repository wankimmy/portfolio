/**
 * The resume's "Core skills", plus tools the shipped projects visibly use (previous site, src/content.js).
 * All 31 items and the 3 group labels are verbatim.
 *
 * There is no Skills section any more (owner, 2026-12-07): the skills are shown among the Knowledge topic tiles
 * (src/sections/Knowledge.tsx). 25 of them are topics, so the topic's tile is the skill's tile (SKILL_TOPIC);
 * the six without a topic page are tiles that are not links, in the topic group that fits (SKILL_ONLY).
 * This list is still what the chat prompt and the page's structured data read (the 3 groups as they are here).
 * tests/content.test.tsx checks that every item is on the page exactly once.
 */
import type { CategoryId } from '../knowledge/schema.ts'
import type { TopicMark } from './topicMarks.ts'

export interface SkillGroup {
  id: string
  label: string
  items: string[]
}

export const skillsSection = {
  label: 'Skills',
  heading: 'Tools I use day to day.',
} as const

export const skillGroups: readonly SkillGroup[] = [
  {
    id: 'languages-frameworks',
    label: 'Languages and frameworks',
    items: ['PHP', 'JavaScript', 'TypeScript', 'Laravel', 'Yii2', 'Vue.js', 'Nuxt', 'React', 'Next.js', 'Expo', 'Node.js', 'WordPress', 'WebSocket'],
  },
  {
    id: 'data-devops-hosting',
    label: 'Data, DevOps and hosting',
    items: ['MySQL', 'PostgreSQL', 'MariaDB', 'NoSQL', 'Redis', 'Git', 'Docker', 'AWS', 'Nginx', 'Cloudflare', 'Hostinger', 'Linux'],
  },
  {
    id: 'ai-automation',
    label: 'AI and automation',
    items: ['Claude Code', 'Codex', 'AI chatbots', 'Node-RED', 'Raspberry Pi', 'MQTT'],
  },
]

/**
 * The Knowledge topic (src/knowledge/graph.json, by id) that each skill is shown as. The names are the same,
 * but for "Hostinger", whose topic is "Hostinger / VPS".
 */
export const SKILL_TOPIC: Record<string, string> = {
  PHP: 'php',
  JavaScript: 'javascript',
  TypeScript: 'typescript',
  Laravel: 'laravel',
  Yii2: 'yii2',
  'Vue.js': 'vue',
  Nuxt: 'nuxt',
  React: 'react',
  'Node.js': 'nodejs',
  WordPress: 'wordpress',
  MySQL: 'mysql',
  PostgreSQL: 'postgres',
  MariaDB: 'mariadb',
  Redis: 'redis',
  Git: 'git',
  Docker: 'docker',
  AWS: 'aws',
  Nginx: 'nginx',
  Cloudflare: 'cloudflare',
  Hostinger: 'hostinger',
  'Claude Code': 'claudecode',
  Codex: 'codex',
  'Node-RED': 'nodered',
  'Raspberry Pi': 'rpi',
  MQTT: 'mqtt',
}

/**
 * The skills with no topic page (owner, 2026-12-07): a tile each, like a topic's but not a link, in the group
 * the owner named. Marks by the tiles' rule (src/content/topicMarks.ts): a brand in its Simple Icons mark and
 * colour, anything else as a Lucide line icon in the group's colour. No topic page and no graph node is added.
 */
export const SKILL_ONLY: readonly { item: string; category: CategoryId; mark: TopicMark }[] = [
  { item: 'Next.js', category: 'frontend', mark: { kind: 'brand', logo: 'nextjs' } },
  { item: 'Expo', category: 'frontend', mark: { kind: 'brand', logo: 'expo' } },
  { item: 'WebSocket', category: 'backend', mark: { kind: 'icon', icon: 'plugZap' } },
  { item: 'NoSQL', category: 'devops', mark: { kind: 'icon', icon: 'database' } },
  { item: 'Linux', category: 'devops', mark: { kind: 'brand', logo: 'linux' } },
  { item: 'AI chatbots', category: 'ai', mark: { kind: 'icon', icon: 'botMessageSquare' } },
]
