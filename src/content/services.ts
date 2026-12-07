/** Client services, verbatim from the previous site (src/content.js). Only the intro is reworded (migration map 2.8). */

export interface Service {
  id: string
  tag: string
  title: string
  description: string
  points: string[]
}

export const servicesSection = {
  label: 'Services',
  heading: 'Work I take on for clients.',
  intro: 'One senior engineer, or a small team from my software house when the project is bigger.',
} as const

export const services: readonly Service[] = [
  {
    id: 'web',
    tag: 'Web',
    title: 'Web app development',
    description: 'Full-stack web applications with Laravel, Vue, and Nuxt. From admin dashboards to customer portals.',
    points: ['Custom dashboards and portals', 'REST API design', 'Responsive on every device'],
  },
  {
    id: 'payments',
    tag: 'Pay',
    title: 'E-commerce and payments',
    description: 'Online stores and booking systems with payment gateways done right. I spent years in the payment industry.',
    points: ['FPX, cards and e-wallets', 'WooCommerce or custom builds', 'Order and inventory flows'],
  },
  {
    id: 'ai',
    tag: 'AI',
    title: 'AI chatbots and automation',
    description: 'Practical AI that helps your business: chatbots, smart workflows, and integrations that save hours.',
    points: ['Custom AI chatbots', 'Workflow automation', 'LLM API integrations'],
  },
  {
    id: 'iot',
    tag: 'IoT',
    title: 'IoT solutions and training',
    description: 'Connected devices and hands-on workshops using Node-RED, Raspberry Pi, MQTT, and sensors.',
    points: ['Prototypes and dashboards', 'Sensor data pipelines', 'Team training sessions'],
  },
  {
    id: 'ops',
    tag: 'Ops',
    title: 'Hosting and DevOps',
    description: 'Deployment that stays up: Docker, AWS, Nginx, and Cloudflare with monitoring and backups in place.',
    points: ['Docker and cloud setup', 'CI/CD pipelines', 'SSL, backups and monitoring'],
  },
  {
    id: 'advice',
    tag: 'Advice',
    title: 'Consulting and code review',
    description: 'A second pair of senior eyes on your project: architecture advice, security checks, and code reviews.',
    points: ['Architecture planning', 'Security review', 'Developer mentoring'],
  },
]
