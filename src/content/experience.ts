/**
 * Career history, newest first. Every field is verbatim from the previous site (src/content.js).
 * Owner rule: the current employer is a property company and shows only as "Confidential".
 * Jobs 5 and 6 share dates and overlap others; the source does not explain it, so it is kept as is.
 */

export interface Job {
  id: string
  period: string
  title: string
  company: string
  note?: string
  summary: string
  duties: string[]
  current?: boolean
}

export const experienceSection = {
  label: 'Experience',
  heading: 'Where I have worked.',
} as const

export const experience: readonly Job[] = [
  {
    id: 'tech-lead-confidential',
    period: 'Sep 2026 - Present',
    title: 'Software Tech Lead',
    company: 'Confidential',
    note: 'Property company',
    current: true,
    summary:
      'I lead the engineering side of a property company: the team, the codebases and the way AI is used to build them.',
    duties: [
      'Lead and mentor senior engineers, run code reviews and manage engineering work in Linear.',
      'Maintain and upgrade the company systems: faster apps, tighter security, legacy code brought up to date.',
      'Plan secure, scalable infrastructure with the CTO and turn business needs from the CEO, COO and analysts into engineering work.',
      'Build AI-powered internal tools, and set AI coding rules and reusable skills across the codebases with Claude Code.',
      'Set up CI/CD with automated tests, dependency scanning and deployment automation on every repository.',
    ],
  },
  {
    id: 'afed-digital',
    period: 'Mar 2026 - Sep 2026',
    title: 'Senior AI and ML Engineer',
    company: 'Afed Digital',
    note: 'Joined as Senior Full Stack Developer',
    summary: 'ERP Finance and HRMS Payroll modules, then AI chatbots inside the same systems.',
    duties: [
      'Built Finance and Payroll features end to end with PHP and Laravel, Vue.js and SQL: services, screens, reports and approval flows.',
      'Integrated AI chatbots into internal systems for user support, guided workflows and knowledge access.',
      'Brought in CI/CD practices to cut manual release work.',
      'Trained colleagues on practical AI use and proposed a company-wide platform to monitor, validate and train AI agents.',
    ],
  },
  {
    id: 'fiuu',
    period: 'May 2020 - Mar 2026',
    title: 'Associate Software Manager',
    company: 'Fiuu',
    note: 'Formerly Razer Merchant Services',
    summary: 'Promoted from Software Engineer to Senior Software Engineer, then Associate Software Manager.',
    duties: [
      'Led work on onboarding systems, API platforms, bank integrations, payment features, reporting and WhatsApp service integration.',
      'Delivered 900 bug fixes and enhancements across the platform.',
      'Supported operations in the Philippines, Singapore, Indonesia and Malaysia, and was the subject expert for the Philippines.',
      'Managed timelines, mentored junior developers and helped resolve production issues inside SLA.',
    ],
  },
  {
    id: 'my-innovative-wellness',
    period: 'Jan 2020 - Oct 2021',
    title: 'Web Software Developer, part-time',
    company: 'MY Innovative Wellness',
    summary: 'E-commerce and the internal systems behind it.',
    duties: [
      'Built a WooCommerce store for entrusol.com that supported online sales of up to RM10,000 a month.',
      'Built internal systems to streamline sales operations.',
      'Set up hosting and analytics: Hostinger, AWS EC2, Cloudflare, Facebook Pixel and Google Analytics.',
    ],
  },
  {
    id: 'freelance',
    period: 'Jan 2018 - Dec 2019',
    title: 'Freelance Programmer',
    company: 'Startup clients',
    summary: 'Websites, apps and e-commerce for early-stage businesses.',
    duties: [
      'Built for clients including EzDisposal, TTDI Meatpoint Restaurant and RNR Enterprise.',
      'Consulting, maintenance, bug fixes and new features with PHP, WordPress and Laravel.',
    ],
  },
  {
    id: 'tertiary-courses',
    period: 'Jan 2018 - Dec 2019',
    title: 'Raspberry Pi and Node-RED Trainer, part-time',
    company: 'Tertiary Courses',
    summary: 'Weekend IoT training for industry professionals, lecturers and hobbyists.',
    duties: [
      'Taught Raspberry Pi, Node-RED and IoT concepts with a concept-first approach.',
      'Ran sessions for UniKL MIIT, MSU and UUM Sintok on practical Industry 4.0.',
    ],
  },
  {
    id: 'unijaya',
    period: 'Aug 2016 - Aug 2018',
    title: 'Junior Programmer',
    company: 'Unijaya Resource',
    summary: 'Where it started: a large project delivered with a five-person team.',
    duties: [
      'Delivered two modules of a project valued at RM3 million.',
      'Built and released a mobile app on Google Play and the Apple App Store.',
      'Improved the company website, joined client meetings and ran user training.',
    ],
  },
]
