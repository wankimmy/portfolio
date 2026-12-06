/**
 * The resume's "Core skills", plus tools the shipped projects visibly use (previous site, src/content.js).
 * All 31 items and the 3 group labels are verbatim. Shown as text, not logos: see .bossku/DESIGN.md.
 */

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
