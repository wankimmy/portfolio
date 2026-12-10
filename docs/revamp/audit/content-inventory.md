# Content inventory — safwanhakim.com (live) vs repo source

Phase 1 discovery for the React + TypeScript rebuild. Facts only.

- **Live site**: https://safwanhakim.com, inspected 2026-12-06 in Microsoft Edge via Playwright (`?intro=0`), scrolled top to bottom. Build served: `assets/index-xeuZssQ_.js`, `assets/index-C5UiFdZI.css`, `Last-Modified: Fri, 04 Dec 2026 14:33:58 GMT`.
- **Repo source**: `portfolio` @ branch `revamp/magic-of-engineering`, commit `eaa2eaa1`.
- **Vault notes**: `Safwan-Obsidian-Vault/Projects/Portfolio/README.md`, `features.md` (read only; several statements there are stale, noted where used).

Source tags used below: `[live]` = read from the rendered page, `[src]` = read from the repo, `[both]` = identical in both.

**Live vs source drift — headline result:** the live bundle contains **all 290** strings exported by `src/content.js` (every string, nested included, compared programmatically; 0 missing), so the professional content is the same in both. Drift is confined to (a) the `star-map`/`bestiary` 3D scene code, and (b) the vault notes, which describe an older theme and an older chat model.

---

## 0. Page order, nav and title screen

Live section order in the DOM `[live]`, matching `src/App.vue:26-37` `[src]`:

| # | id | Nav label (RPG / plain) | Component |
|---|---|---|---|
| 1 | `home` | Title screen / Intro | `HeroSection.vue` |
| 2 | `about` | Status / About | `AboutSection.vue` |
| 3 | `encounter-naga` | (none — "Bestiary 01") | `EncounterPlate.vue` |
| 4 | `tech` | Abilities / Skills | `TechSection.vue` |
| 5 | `experience` | Quest log / Experience | `ExperienceSection.vue` |
| 6 | `projects` | Completed quests / Projects | `ProjectsSection.vue` |
| 7 | `encounter-phoenix` | (none — "Bestiary 02") | `EncounterPlate.vue` |
| 8 | `services` | Party for hire / Services | `ServicesSection.vue` |
| 9 | `pricing` | Shop / Pricing | `PricingSection.vue` |
| 10 | `certificates` | Trophies / Certifications | `CertificatesSection.vue` |
| 11 | `star-map` | Star map / Skill graph | `KnowledgeGraph.vue` |
| 12 | `contact` (footer) | New quest / Contact | `SiteFooter.vue` |

Nav labels are the only source for both columns: `src/content.js:365-376` `[src]`, rendered in the pause menu `[live]`. The nav bar itself shows only the brand "Safwan Hakim" and a `MENU` button `[both]` (`SiteNav.vue:3-26`).

### Title screen — `[both]`, `src/components/TitleScreen.vue:1-44`

| Element | Exact text | Source line |
|---|---|---|
| Name | `Safwan Hakim` | `TitleScreen.vue:21` |
| Label | `Portfolio` | `TitleScreen.vue:22` |
| Primary button | `Begin journey` | `TitleScreen.vue:25` |
| Secondary button | `Skip intro` | `TitleScreen.vue:26` |
| Load status | `Summoning dragon {0-100}%` → `Dragon summoned` / `Dragon is resting: showing a still instead` | `TitleScreen.vue:70-74` |
| Note | `Begin plays a short intro film with sound.` | `TitleScreen.vue:30` |
| Skip (during film) | `Skip` | `TitleScreen.vue:43` |
| Dialog label | `Title screen` (`role="dialog"`, `aria-modal="true"`) | `TitleScreen.vue:6-8` |

Intro film: `/videos/intro-journey.mp4`, 1,858,240 bytes, HTTP 200, `video/mp4` `[both]` — `TitleScreen.vue:36`, `public/videos/`.

### Pause menu — `[both]`, `src/components/SiteNav.vue:1-74`



Save-data block (`aria-label="Save data"`, `nav aria-label="Chapters"`), `SiteNav.vue:38-71`:

| Field | Value |
|---|---|
| Name | Safwan Hakim |
| Class | Software Tech Lead |
| Level | 30 |
| Region | Selangor, Malaysia |
| Play time | 9 years |

Contact list: `WhatsApp`, `Email`, `LinkedIn`, `GitHub` (`SiteNav.vue:63-70`). Menu dialog label is `Pause menu` (`SiteNav.vue:35`); the toggle reads `Menu` / `Close` (`SiteNav.vue:24`).

---

## 1. Hero — `home`

Component: `src/components/HeroSection.vue:1-61`. `[both]`

| Element | Exact text | Source |
|---|---|---|
| Eyebrow | `Software Tech Lead · Selangor, Malaysia` | `HeroSection.vue:17` (from `content.js:16,20`) |
| H1 name | `Safwan Hakim` | `HeroSection.vue:20` (`content.js:15`) |
| H1 role | `World builder.` (italic) | `HeroSection.vue:21` |
| Lede | `Software tech lead and senior full-stack and AI engineer. Nine years of quests across fintech, ERP, e-commerce and property. Still taking new party members for client work.` | `HeroSection.vue:25-28`; "Nine" hard-coded at `HeroSection.vue:78` |
| Primary CTA | `Start a quest` → `https://wa.me/60177786836?text=Hi%20Safwan%2C%20I%20have%20a%20quest%20for%20you!` | `HeroSection.vue:30-37` |
| Secondary CTA | `View completed quests` → `#projects` | `HeroSection.vue:38` |
| Stat 1 | `Level` / `30` | `HeroSection.vue:44-45`, `content.js:18` |
| Stat 2 | `Class` / `Tech lead` | `HeroSection.vue:48-49` |
| Stat 3 | `Play time` / `9 years` | `HeroSection.vue:52-53`, `content.js:19` |
| Stat 4 | `Realms` / `Fintech / ERP / AI` | `HeroSection.vue:56-57` |

Hero media: `/images/hero-dragon-poster.webp`, alt `""` (decorative), 1600×1120, `fetchpriority="high"` (`HeroSection.vue:5-13`). Live transfer 71,950 bytes.

## 2. About — `about`

Component: `src/components/AboutSection.vue:1-64`. `[both]`

| Element | Exact text | Source |
|---|---|---|
| Label | `Status` | `AboutSection.vue:5` |
| H2 | `I like building products that are useful for the community.` | `AboutSection.vue:6` |
| Lead paragraph | `I do not just write code. I think about the full product: the design, the flow, the system behind it, how people use it and how you want to sell it.` | `AboutSection.vue:11-14` |
| Paragraph 2 | `Over the years, I have worked as a software engineer and a manager. I still like solving real problems and keeping things done.` | `AboutSection.vue:15-18` |
| Motto | `Cheap cheap no good, good good no cheap.` (italic; owner 2026-12-10: shown on two lines, split after the comma) | `AboutSection.vue:19` |
| Principle 1 | `Keep it simple` — `Simple is better than complex.` | `AboutSection.vue:22-25`, `content.js:39` |
| Principle 2 | `Keep it nice` — `Beautiful design and smooth user experience.` | `content.js:40` |
| Principle 3 | `Keep it useful` — `Every feature should help the user, not add noise.` | `content.js:41` |

Character sheet (`aria-label="Character sheet"`, `AboutSection.vue:29-61`):

| Element | Exact text | Source |
|---|---|---|
| Avatar | `SH` (decorative) | `AboutSection.vue:31` |
| Name | `Safwan Hakim` | `AboutSection.vue:33`, `content.js:15` |
| Class line | `Software Tech Lead · Confidential` (owner 2026-12-10: the sector is never mentioned; was `Confidential (property)`) | `AboutSection.vue:34`, `content.js:16,64-65` |
| Level line | `Level 30 · Class: Builder` | `AboutSection.vue:35`, `content.js:18` |

Self-rated stats (owner's own ratings, `[src]` comment at `content.js:28`), `content.js:29-36`:

| Label | Value |
|---|---|
| Backend | 95 |
| Frontend | 92 |
| Architecture | 90 |
| Code review | 93 |
| Team leading | 88 |
| Shipping on time | 97 |

Facts block, `AboutSection.vue:51-60`, `content.js:21-25`:

| Field | Value |
|---|---|
| Languages | `Mandarin, English, Bahasa Melayu` |
| `2019 - 2024` | `Bachelor in Computer Engineering, Management and Science University` |
| `2014 - 2017` | `Diploma in Computer Engineering, University of Kuala Lumpur MIIT` |

## 3. Encounter band 1 — `encounter-naga`

`src/components/EncounterPlate.vue:1-21` + `src/content.js:348-363`. `[both]`

| Element | Exact text | Source |
|---|---|---|
| Label | `Bestiary 01` | `EncounterPlate.vue:14`, `content.js:350` |
| Name | `Gergasi` | `content.js:351` |
| Role | `Keeper of the forge` | `content.js:352` |
| Line | `It guards the weapons in the next room. Nine years of them.` | `content.js:353` |
| Section label | `Bestiary: Gergasi` (`aria-label`) | `EncounterPlate.vue:3` |

Key: `content.js` key is `naga`; the displayed name is `Gergasi`. The 3D sculpture file is `creature-kaiju*.glb` (`src/world/creatures/naga.js:25-26`), i.e. three different names for one creature across content, code and assets.

## 4. Skills — `tech`

`src/components/TechSection.vue:1-26`, data `src/content.js:45-58`. `[both]`

| Element | Exact text | Source |
|---|---|---|
| Label | `Abilities` | `TechSection.vue:5` |
| H2 | `Nine years of weapons forged.` | `TechSection.vue:6` |

Three groups, each item reproduced in an `sr-only` list once and twice more in the marquee (decorative, `aria-hidden`), `TechSection.vue:15-27`:

| Group | Items (exact, in order) |
|---|---|
| `Languages and frameworks` | PHP, JavaScript, TypeScript, Laravel, Yii2, Vue.js, Nuxt, React, Next.js, Expo, Node.js, WordPress, WebSocket |
| `Data, DevOps and hosting` | MySQL, PostgreSQL, MariaDB, NoSQL, Redis, Git, Docker, AWS, Nginx, Cloudflare, Hostinger, Linux |
| `AI and automation` | Claude Code, Codex, AI chatbots, Node-RED, Raspberry Pi, MQTT |

Source: `content.js:46-57`. Comment at `content.js:44` states the list is the resume's "Core skills" plus tools the shipped projects visibly use — i.e. **not** a full skill list; the 60-node knowledge graph is broader.

## 5. Experience — `experience`

`src/components/ExperienceSection.vue:1-38`, data `src/content.js:60-144`. `[both]` Accordion; the current role starts open (`ExperienceSection.vue:49`). Every row's period, title, company and note render as the row header; summary and duties only render when the row is open (`ExperienceSection.vue:29-33`).

| Element | Exact text | Source |
|---|---|---|
| Label | `Quest log` | `ExperienceSection.vue:5` |
| H2 | `Years of coding, stressing, and feeding my tummy.` | `ExperienceSection.vue:6` |

### 5.1 `Sep 2026 - Present` — `Software Tech Lead` — `Confidential` (no note; owner 2026-12-10 removed the sector note)
`content.js:61-75`. Summary: `I lead the engineering side of the company: the team, the codebases and the way AI is used to build them.`
Duties:
1. `Lead and mentor senior engineers, run code reviews and manage engineering work in Linear.`
2. `Maintain and upgrade the company systems: faster apps, tighter security, legacy code brought up to date.`
3. `Plan secure, scalable infrastructure with the CTO and turn business needs from the CEO, COO and analysts into engineering work.`
4. `Build AI-powered internal tools, and set AI coding rules and reusable skills across the codebases with Claude Code.`
5. `Set up CI/CD with automated tests, dependency scanning and deployment automation on every repository.`

Owner rule at `content.js:5-6`: the employer is **never named**. Owner 2026-12-10: its sector is never mentioned either; the page shows only `Confidential`. `[both]`

### 5.2 `Mar 2026 - Sep 2026` — `Senior AI and ML Engineer` — `Afed Digital` — note `Joined as Senior Full Stack Developer`
`content.js:76-88`. Summary: `ERP Finance and HRMS Payroll modules, then AI chatbots inside the same systems.`
Duties:
1. `Built Finance and Payroll features end to end with PHP and Laravel, Vue.js and SQL: services, screens, reports and approval flows.`
2. `Integrated AI chatbots into internal systems for user support, guided workflows and knowledge access.`
3. `Brought in CI/CD practices to cut manual release work.`
4. `Trained colleagues on practical AI use and proposed a company-wide platform to monitor, validate and train AI agents.`

### 5.3 `May 2020 - Mar 2026` — `Associate Software Manager` — `Fiuu` — note `Formerly Razer Merchant Services`
`content.js:89-101`. Summary: `Promoted from Software Engineer to Senior Software Engineer, then Associate Software Manager.`
Duties:
1. `Led work on onboarding systems, API platforms, bank integrations, payment features, reporting and WhatsApp service integration.`
2. `Delivered 900 bug fixes and enhancements across the platform.`
3. `Supported operations in the Philippines, Singapore, Indonesia and Malaysia, and was the subject expert for the Philippines.`
4. `Managed timelines, mentored junior developers and helped resolve production issues inside SLA.`

### 5.4 `Jan 2020 - Oct 2021` — `Web Software Developer, part-time` — `MY Innovative Wellness` (no note)
`content.js:102-112`. Summary: `E-commerce and the internal systems behind it.`
Duties:
1. `Built a WooCommerce store for entrusol.com that supported online sales of up to RM10,000 a month.`
2. `Built internal systems to streamline sales operations.`
3. `Set up hosting and analytics: Hostinger, AWS EC2, Cloudflare, Facebook Pixel and Google Analytics.`

### 5.5 `Jan 2018 - Dec 2019` — `Freelance Programmer` — `Startup clients` (no note)
`content.js:113-122`. Summary: `Websites, apps and e-commerce for early-stage businesses.`
Duties:
1. `Built for clients including EzDisposal, TTDI Meatpoint Restaurant and RNR Enterprise.`
2. `Consulting, maintenance, bug fixes and new features with PHP, WordPress and Laravel.`

### 5.6 `Jan 2018 - Dec 2019` — `Raspberry Pi and Node-RED Trainer, part-time` — `Tertiary Courses` (no note)
`content.js:123-132`. Summary: `Weekend IoT training for industry professionals, lecturers and hobbyists.`
Duties:
1. `Taught Raspberry Pi, Node-RED and IoT concepts with a concept-first approach.`
2. `Ran sessions for UniKL MIIT, MSU and UUM Sintok on practical Industry 4.0.`

### 5.7 `Aug 2016 - Aug 2018` — `Junior Programmer` — `Unijaya Resource` (no note)
`content.js:133-143`. Summary: `Where it started: a large project delivered with a five-person team.`
Duties:
1. `Delivered two modules of a project valued at RM3 million.`
2. `Built and released a mobile app on Google Play and the Apple App Store.`
3. `Improved the company website, joined client meetings and ran user training.`

Note: two roles (5.5 and 5.6) share `Jan 2018 - Dec 2019`; both are part-time. Overlap with 5.3 (`May 2020 - Mar 2026`) and 5.4 (`Jan 2020 - Oct 2021`) is also present. The source does not explain it. Do not "fix" the dates.

## 6. Projects — `projects`

`src/components/ProjectsSection.vue:1-33`, data `src/content.js:150-222`. `[both]`

| Element | Exact text | Source |
|---|---|---|
| Label | `Completed quests` | `ProjectsSection.vue:6` |
| H2 | `Startups I have built and shipped.` | `ProjectsSection.vue:7` |
| Counter | `01` / `06` (scroll-driven, `aria-hidden`) | `ProjectsSection.vue:9-11` |
| Scroller label | `Projects, scroll sideways` | `ProjectsSection.vue:14` |
| Link pattern | `Visit {url}` | `ProjectsSection.vue:26` |

### 6.1 Binaqi
- Kind `My startup`, category `Islamic habit app` (`content.js:153-154`)
- Description: `The Islamic habit app that keeps you consistent in solat. Log daily prayers, finish small quests with XP, and learn from short lessons with cited sources. Runs on the web and as an Android app.`
- Tech: `Nuxt / Laravel / PostgreSQL / Redis / Expo / Docker`
- URL shown `binaqi.com`, link `https://binaqi.com/`
- Image `/images/projects/binaqi.webp` (39,418 bytes), alt `Screenshot of the Binaqi home page: the headline and a phone showing the prayer tracker`
- Source lines: `content.js:151-162`

### 6.2 Festivent
- Kind `My startup`, category `Event marketplace`
- Description: `An event marketplace for Malaysia: book trusted vendors for weddings, birthdays and corporate dinners, from caterers to photographers.`
- Tech: `Laravel / MySQL / Bootstrap / Hostinger`
- URL shown `festivent.com.my`, link `https://festivent.com.my/home` — this redirects to `https://festivent.com.my/` (verified 200)
- Image `/images/projects/festivent.webp` (74,042 bytes), alt `Screenshot of the Festivent home page with its vendor search and booking headline`
- Source lines: `content.js:163-174`

### 6.3 Bossku Superpowers
- Kind `Open source`, category `AI coding agent toolkit`
- Description: `Skills tell your AI coding agent what to do; Bossku checks that it did. It makes the agent test its code, stops risky commands and remembers your rules. For Claude Code, Codex, Cursor and OpenCode. Formerly Bossku AI.`
- Tech: `Python / CLI / Skills / Claude Code / Codex / Cursor`
- URL shown `github.com/wankimmy/Bossku-Superpowers`, link same with `https://`
- Image `/images/projects/bossku-superpowers.webp` (62,660 bytes), alt `Screenshot of the Bossku Superpowers repository on GitHub`
- Source lines: `content.js:175-186`

### 6.4 Putra AI
- Kind `My startup`, category `AI software`
- Description: `AI-powered software built for real work: products that solve practical business problems across industries.`
- Tech: `Laravel / Docker / Hostinger`
- URL shown `putra.ai`, link `https://putra.ai/`
- Image `/images/projects/putra-ai.webp` (28,748 bytes), alt `Screenshot of the Putra AI home page with the headline AI Software Built for Real Work`
- Source lines: `content.js:187-197`

### 6.5 My Fresh Storage
- Kind `Client`, category `Meat e-commerce`
- Description: `Premium frozen meat delivery for West Malaysia, rebuilt from WooCommerce into a custom Laravel and Inertia store: redesign, admin CMS, catalog, and checkout.`
- Tech: `Laravel / Vue / Inertia / MariaDB / Docker / Fiuu`
- URL shown `myfreshstorage.com.my`, link `https://www.myfreshstorage.com.my/`
- Image `/images/projects/my-fresh-storage.webp` (85,664 bytes), alt `Screenshot of the My Fresh Storage home page with cuts of beef and the delivery headline`
- Source lines: `content.js:198-209`

### 6.6 MakanBuddy
- Kind `Client`, category `Malaysian food community`
- Description: `Weekly ranking of Malaysian food voted by diners, not critics. One vote per category per week, nominations from the community, no paid crowns.`
- Tech: `Next.js / React / Laravel / Filament / Tailwind`
- URL shown `makanbuddy.com`, link `https://makanbuddy.com/`
- Image `/images/projects/makanbuddy.webp` (68,668 bytes), alt `Screenshot of the MakanBuddy home page: a plate of nasi lemak under the ranking headline`
- Source lines: `content.js:210-221`

Owner rule at `content.js:146-149`: project images must be real screenshots of each live site, never generated artwork.

## 7. Encounter band 2 — `encounter-phoenix`

| Element | Exact text | Source |
|---|---|---|
| Label | `Bestiary 02` | `EncounterPlate.vue:14`, `content.js:357` |
| Name | `Phoenix` | `content.js:358` |
| Role | `Patron of the workshop` | `content.js:359` |
| Line | `Things come here to be built, or rebuilt. It watches over both.` | `content.js:360` |

## 8. Services — `services`

`src/components/ServicesSection.vue:1-27`, data `src/content.js:224-261`. `[both]`

| Element | Exact text | Source |
|---|---|---|
| Label | `Party for hire` | `ServicesSection.vue:5` |
| H2 | `Work I take on for clients.` | `ServicesSection.vue:6` |
| Intro | `One senior engineer, or a small party from my software house when the quest is bigger.` | `ServicesSection.vue:7-9` |

| Tag | Title | Description | Points |
|---|---|---|---|
| `Web` | Web app development | `Full-stack web applications with Laravel, Vue, and Nuxt. From admin dashboards to customer portals.` | `Custom dashboards and portals` · `REST API design` · `Responsive on every device` |
| `Pay` | E-commerce and payments | `Online stores and booking systems with payment gateways done right. I spent years in the payment industry.` | `FPX, cards and e-wallets` · `WooCommerce or custom builds` · `Order and inventory flows` |
| `AI` | AI chatbots and automation | `Practical AI that helps your business: chatbots, smart workflows, and integrations that save hours.` | `Custom AI chatbots` · `Workflow automation` · `LLM API integrations` |
| `IoT` | IoT solutions and training | `Connected devices and hands-on workshops using Node-RED, Raspberry Pi, MQTT, and sensors.` | `Prototypes and dashboards` · `Sensor data pipelines` · `Team training sessions` |
| `Ops` | Hosting and DevOps | `Deployment that stays up: Docker, AWS, Nginx, and Cloudflare with monitoring and backups in place.` | `Docker and cloud setup` · `CI/CD pipelines` · `SSL, backups and monitoring` |
| `Advice` | Consulting and code review | `A second pair of senior eyes on your project: architecture advice, security checks, and code reviews.` | `Architecture planning` · `Security review` · `Developer mentoring` |

Source lines: `content.js:225-260`. The "software house" is not named on the page. `chatPrompt.js:33` names it as `Ciptawan Technology Enterprise (ciptawan.com)` — a chat-only fact, see `functionality.md`.

## 9. Pricing — `pricing`

`src/components/PricingSection.vue:1-63`, data `src/content.js:263-313`. `[both]`

| Element | Exact text | Source |
|---|---|---|
| Label | `Shop` | `PricingSection.vue:5` |
| H2 | `Honest pricing, no hidden traps.` | `PricingSection.vue:6` |
| Footnote | `Prices are starting estimates in MYR, and every project is scoped honestly after a free chat. Student or non-profit? Talk to me, I'm flexible.` | `PricingSection.vue:59-62` |

| Plan | Tagline | Price | CTA | Features |
|---|---|---|---|---|
| Starter Website | `For small businesses that need to look good online.` | from RM 1,500 | `Start a website` | `Up to 5 pages, designed for your brand`, `Looks great on phones and loads fast`, `Easy to find on Google, with visitor stats`, `WhatsApp and contact form built in`, `Ready in 1 to 2 weeks`, `1 month of free support` |
| Business Web App (badge `Most popular`) | `Online stores, bookings, and custom dashboards.` | from RM 4,500 | `Build my app` | `Built around how your business works`, `Take card, FPX and e-wallet payments`, `Your own admin panel with sales reports`, `Hosting and launch handled for you`, `Ready in 4 to 6 weeks`, `2 months of free support` |
| Custom System | `Turn your startup idea into a working product.` | from RM 8,000 | `Discuss my idea` | `A working first version with user sign-in`, `AI features that work with your tools`, `Set up on a secure, reliable cloud server`, `Security check before launch`, `A clear plan for what to build next`, `3 months of free support` |
| Care Plan | `Already have a site? I keep it healthy: hosting, updates, backups, and small tweaks handled for you.` | RM 500 / month | `Ask about care` | (none) |

Owner change 2026-12-10: every feature line is reworded in plain words for clients who are not technical (no Laravel, Vue, Docker, SaaS, API or MVP), the plan "Custom System / MVP" is now "Custom System", and the Care Plan is RM 500 / month (was RM 200). The rows above hold the new text; the old text is in git history.

Source lines: `content.js:264-313`. Prices render with an animated counter but the true value is in the markup (`data-price`), `PricingSection.vue:20-45,84-105`.

## 10. Certificates — `certificates`

`src/components/CertificatesSection.vue:1-20`, data `src/content.js:315-340`. `[both]`

| Element | Exact text | Source |
|---|---|---|
| Label | `Trophies` | `CertificatesSection.vue:5` |
| H2 | `Certifications earned along the way.` | `CertificatesSection.vue:6` |
| Link text | `View credential` + visually hidden `: {name} (PDF)` | `CertificatesSection.vue:14-16` |

| Year | Name | Issuer | PDF |
|---|---|---|---|
| 2024 | Web Application Hacking and Defense | Condition Zebra | `/assets/R001174-Safwan-Hakim-Bin-Yacob.pdf` (207,857 B) |
| 2022 | OWASP Security Foundation | OWASP Foundation | `/assets/Safwan_Hakim_owasp.pdf` (1,358,420 B) |
| 2021 | IoT Security Certification | Tertiary Courses | `/assets/E-cert_IoT_Security_Safwan_Hakim.pdf` (206,617 B) |
| 2021 | Industry 4.0 E-Certification | Tertiary Courses | `/assets/IR4.0_E-Cert_Safwan_Hakim_Bin_Yacob.pdf` (207,486 B) |

Education lives in the About sheet, not here (§2). Source: `content.js:316-339`.

## 11. Knowledge graph — `star-map`

`src/components/KnowledgeGraph.vue:1-113`, data `src/lib/knowledgeData.js`. `[both]` Full node/edge detail in `knowledge-graph.md`.

| Element | Exact text | Source |
|---|---|---|
| Label | `Star map` | `KnowledgeGraph.vue:5` |
| H2 | `Every skill, quest, and tool, mapped like a brain.` | `KnowledgeGraph.vue:6` |
| Hint | `Tap a part of the brain, or a colour above, to zoom in.` | `KnowledgeGraph.vue:24` |
| Legend | `Frontend`, `Backend`, `AI & Agents`, `IoT`, `DevOps`, `Startups` | `knowledgeData.js:4-9` |
| Region labels | `Occipital lobe`, `Parietal lobe`, `Frontal lobe`, `Cerebellum`, `Temporal lobe`, `Brain stem` | `knowledgeData.js:4-9` |
| Node panel | `Mastery` `Lv {n}`, `Years` `{n}+`, `Used in:` … | `KnowledgeGraph.vue:94-107` |

## 12. Contact and footer — `contact`

`src/components/SiteFooter.vue:1-42`. `[both]`

| Element | Exact text | Source |
|---|---|---|
| Label | `New quest` | `SiteFooter.vue:7` |
| H2 | `Got something in mind? Let's make it real.` | `SiteFooter.vue:8` |
| Copy | `Tell me what you're building, and I'll reply with honest advice, a realistic timeline, and a fair quote.` | `SiteFooter.vue:9-11` |
| Primary CTA | `WhatsApp me` → `https://wa.me/60177786836?text=Hi%20Safwan%2C%20I%20have%20a%20project%20in%20mind!` | `SiteFooter.vue:13-19` |
| Secondary CTA | `Email instead` → `mailto:putrafyp@gmail.com` | `SiteFooter.vue:21` |
| Copyright | `© 2026 Safwan Hakim · Selangor, Malaysia` (year computed at runtime) | `SiteFooter.vue:26,35` |
| Links | `LinkedIn`, `GitHub`, `Back to top` | `SiteFooter.vue:29-32` |

## 13. Chat widget (floating, all sections)

`src/components/ChatWidget.vue:1-111`. `[both]` Detail in `functionality.md`.

| Element | Exact text | Source |
|---|---|---|
| Hint bubble | `Talk with my AI` | `ChatWidget.vue:10` |
| Launcher label | `Chat with Safwan's AI assistant` | `ChatWidget.vue:21` |
| Panel title | `Safwan AI` | `ChatWidget.vue:47` |
| Panel status | `AI tech advisor · powered by MiMo` | `ChatWidget.vue:50` |
| Greeting | `Hi, I'm Safwan AI. Ask me about Safwan's experience, stack, services, pricing, AI ideas, or whether your project idea can build or not lah.` | `ChatWidget.vue:120-125` |
| Suggestions | `What is Safwan good at?`, `Can advise my AI idea?`, `How much for web app?` | `ChatWidget.vue:130-134` |
| Input placeholder | `Ask about skills, AI, pricing, project idea...` | `ChatWidget.vue:95` |
| Fallback reply | `Aiyo, I can't reach my brain right now. You can WhatsApp Safwan directly at wa.me/60177786836, easier to discuss there.` | `ChatWidget.vue:127-128` |

## 14. Global contact constants

| Constant | Value | Source |
|---|---|---|
| `WHATSAPP` | `https://wa.me/60177786836` | `content.js:9` |
| `EMAIL` | `putrafyp@gmail.com` | `content.js:10` |
| WhatsApp link builder | `https://wa.me/60177786836?text=<encoded message>` | `content.js:12` |

## 15. Section-count check

`src/content.js` exports **15** names: 2 constants (`WHATSAPP`, `EMAIL`), 1 helper function (`whatsappLink`) and **12 data sets**: `profile`, `stats`, `principles`, `skillRows`, `experience`, `projects`, `services`, `plans`, `carePlan`, `certificates`, `bestiary`, `chapters`.

| Data set | Covered in this file | Items per data set |
|---|---|---|
| `profile` | §2, §14 | 1 profile: name, role, roleLong, level, years, location, 3 languages, 2 education entries |
| `stats` | §2 | 6 |
| `principles` | §2 | 3 |
| `skillRows` | §4 | 3 groups / 31 items |
| `experience` | §5 | 7 jobs / 23 duties |
| `projects` | §6 | 6 |
| `services` | §8 | 6 |
| `plans` | §9 | 3 |
| `carePlan` | §9 | 1 |
| `certificates` | §10 | 4 |
| `bestiary` | §3, §7 | 2 |
| `chapters` | §0 | 10 |

Page sections in the inventory: **12** (`home`, `about`, `encounter-naga`, `tech`, `experience`, `projects`, `encounter-phoenix`, `services`, `pricing`, `certificates`, `star-map`, `contact`), plus the title screen, pause menu and chat widget. Every one of the 12 `content.js` data sets appears above; the extra data source `src/lib/knowledgeData.js` feeds §11.

## 16. Vault notes vs evidence

Source 3 of the brief: `Safwan-Obsidian-Vault/Projects/Portfolio/README.md` and `features.md` (read only). These are working notes, not the site. Where they disagree with the live site and the repo, the site and repo win.

| Vault statement | Evidence | Verdict |
|---|---|---|
| "Portfolio site for Safwan Hakim (Software Manager and Senior Full-Stack & AI Engineer)" | live + `content.js:16-17`: `Software Tech Lead`, `Software Tech Lead and Senior Full-Stack and AI Engineer` | **stale** title. The live site is the source. |
| "One-page Vue site: hero with a 3D crystal dragon, about, tech, experience, projects, services, pricing, certificates, a knowledge graph section and footer" | DOM: 12 sections in that order plus two creature bands | accurate, except the graph is its own section (`star-map`) and there are two extra encounter bands |
| "Vite 5" | `package.json`: `vite: ^8.4.0` | **stale** |
| "lottie-web 5.13" a dependency | `package.json` has only `gsap`, `lenis`, `three`, `vue` | **stale** |
| "`src/composables/hero dragon`", "`src/lib/tech icons, audio`" directories | `src/composables/` has `useCinematicScroll.js`, `useOllamaChat.js`; `src/lib/` has `brainShell.js`, `chatPrompt.js`, `graphForce.js`, `knowledgeData.js` | **stale** paths |
| "Floating AI chat widget … streams replies from Ollama Cloud through a server-side proxy" | `useOllamaChat.js` + `nginx.conf:69-89` | accurate |
| "Contact: WhatsApp links … footer also has an email link and a LinkedIn link. No contact form exists. The only form on the site is the chat input." | footer, nav menu, hero, pricing; one form (`ChatWidget.vue:89`) | accurate |
| "Chat default model … falls back to `gemma4:31b-cloud`" | `useOllamaChat.js:11`: `mimo-v2.6-flash` | **stale**; `seo.md`/`functionality.md` record the live value |
| "`index.html` has title, description and theme-color, but no og: or Twitter tags" | `index.html:15-23` has 5 OG tags + `twitter:card` | **stale** (already fixed in the repo) |
| "No Tailwind", "XAMPP deploy", "`src/components/HeroSection.vue` does not exist" | `HeroSection.vue` exists (`src/components/HeroSection.vue`); no Tailwind; deploy is nginx/Docker and Hostinger | **stale** — that paragraph describes an older revision |
| "Live at safwanhakim.com on Hostinger shared hosting. Current status not re-checked" | live, 200, `server: nginx` | **live now**; the server header says nginx, so either the nginx image or a proxy in front of the host |
| "Chat rate limit: prod nginx allows 15 requests per minute per IP (burst 10). The Hostinger PHP proxy has no rate limit in code." | `nginx.conf:15,73-75`; `public/api/ollama/chat.php` has no limiter | accurate |
| `features.md`: "an admin surface is unverified" | no admin route, component or API in this repo | **no admin surface exists in this repo**; leave unverified |
| `features.md` lists `src/components/KnowledgeGraph.vue`, `SiteFooter.vue`, `ChatWidget.vue`, `useOllamaChat.js` as sources | all four exist and are the files audited here | accurate |

Nothing in the vault adds a professional fact the site does not have, except the `Ciptawan Technology Enterprise` note that lives in `chatPrompt.js:33` (which the vault does not mention). No vault-only claim was imported into this inventory.

## 17. Facts that cannot be verified

| Claim / question | Status | Reason |
|---|---|---|
| Whether the live deploy is exactly this commit | **unverified** | Live bundle hashes (`index-xeuZssQ_.js`) differ from the local `dist/` build (`index-CafwoH9R.js`), and `public/models/*.glb` are newer than the last commit. Content strings all match, so only scene/asset code can differ. |
| `Associate Software Manager` vs "Software Manager" in the vault note | resolved: page says `Associate Software Manager` `[both]`; vault `README.md` line "Software Manager and Senior Full-Stack" is stale | — |
| `profile.years` = 9 vs the sum of job periods (2016→now ≈ 10) | **unverified** | Page states 9 in two places (`content.js:19`, hero `Nine`). Do not recompute; keep 9. |
| Current employer name | intentionally absent | Owner rule, `content.js:5-6`. Never name it. |
| Whether `Ciptawan Technology Enterprise` is the software house behind the services intro | from `chatPrompt.js:33` only, not on the page | Chat-only fact; see `functionality.md`. |
| Live `Care Plan` price currency wording | `RM 200 / MONTH` `[live]` | matches source `content.js:312` |

## 18. Screenshot index

`docs/revamp/audit/screenshots/`, captured 2026-12-06 by `capture.mjs` (Playwright + Edge, 1440×900 and 390×844, `?intro=0`). 28 files, 8.8 MB total.

| File | Content |
|---|---|
| `desktop-00-full.jpg` / `mobile-00-full.jpg` | whole page, one still (JPEG q80) |
| `desktop-01-hero.png` / `mobile-01-hero.png` | `#home` |
| `desktop-02-about.png` / `mobile-02-about.png` | `#about` incl. the character sheet |
| `desktop-03-encounter-naga.png` / `mobile-03-…` | `#encounter-naga` |
| `desktop-04-skills.png` / `mobile-04-skills.png` | `#tech` |
| `desktop-05-experience.png` / `mobile-05-…` | `#experience`, all rows |
| `desktop-06-projects.png` / `mobile-06-projects.png` | `#projects` — pinned section, viewport at its top (`01 / 06` counter state) |
| `desktop-07-encounter-phoenix.png` / `mobile-07-…` | `#encounter-phoenix` |
| `desktop-08-services.png` / `mobile-08-services.png` | `#services` |
| `desktop-09-pricing.png` / `mobile-09-pricing.png` | `#pricing` |
| `desktop-10-certificates.png` / `mobile-10-…` | `#certificates` |
| `desktop-11-knowledge-graph.png` / `mobile-11-…` | `#star-map` — viewport at its top |
| `desktop-12-contact.png` / `mobile-12-contact.png` | `#contact` footer |
| `desktop-13-chat.png` / `mobile-13-chat.png` | chat panel open, greeting + 3 suggestion chips |

Method notes: fixed chrome (skip link, header, chat launcher) is hidden for the section pass so it is not stitched into the middle of a tall section; the header and pause menu are documented in §0 instead. The projects row shows cards 1–2 because the scroll-driven pin moves it sideways as the visitor scrolls; the counter reads `01 / 06`. Both creature bands appear as their caption plus sky, which is what the live page shows before the WebGL creature swims in.
