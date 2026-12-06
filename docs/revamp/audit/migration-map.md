# Migration map — current site → new structure

Owner decision (2026-12-06): the **RPG voice is retired** (quests, levels, "party for hire", pause menu, save data, bestiary) and the **naga, sky whale, phoenix and kaiju creature bands are retired**. The current employer stays `Confidential` and is never named.

Rules applied in this map:

- **Keep** = text carries no RPG framing; copy it verbatim.
- **Reword** = same facts, plain professional English. The suggested string is a proposal; the facts in it are unchanged.
- **Retire** = the string only exists to serve the RPG frame or a retired creature; it carries no professional fact.
- Never invent a metric, date, company or qualification while rewording.

New target sections (from `MASTER_BRIEF.md`): Hero, About, Experience, Skills, Knowledge Universe, Projects, Services, Pricing, Certificates, Contact/footer, Chat.

## 1. Section-level map

| # | Current section | Current label / heading | New home | Action |
|---|---|---|---|---|
| 1 | `home` hero | `Safwan Hakim` / `World builder.` | Hero | Reword heading; keep name |
| 2 | Title screen | `Portfolio`, `Begin journey`, `Skip intro` | *(none)* | Retire — the brief's Scene 01 "Awakening" replaces it, and crawlers must not need it |
| 3 | Pause menu | `Pause menu`, chapter names | Persistent nav (plain section links) | Reword labels; retire the game chrome |
| 4 | `about` | `Status` | About | Reword label; keep body copy verbatim |
| 5 | Character sheet | `Level 30 · Class: Builder`, `Save data` | About → "At a glance" facts | Reword; keep the facts (name, role, location, languages, education) |
| 6 | Self-rated stats | `Backend 95 … Shipping on time 97` | Skills (or About) | Keep values; **drop the 0–100 bars** or present as plain self-assessment — the numbers are self-rated, not measured |
| 7 | `encounter-naga` | `Bestiary 01 · Gergasi` | *(none)* | **Retire** (owner) |
| 8 | `encounter-phoenix` | `Bestiary 02 · Phoenix` | *(none)* | **Retire** (owner) |
| 9 | `tech` | `Abilities` | Skills | Reword label; keep all 31 items and the 3 groups verbatim |
| 10 | `experience` | `Quest log` | Experience | Reword label and heading; keep all 7 jobs verbatim |
| 11 | `projects` | `Completed quests` | Projects | Reword label; keep all 6 projects verbatim |
| 12 | `services` | `Party for hire` | Services | Reword label and intro; keep all 6 services verbatim |
| 13 | `pricing` | `Shop` | Pricing | Reword label; keep all 4 plans and prices verbatim |
| 14 | `certificates` | `Trophies` | Certificates | Reword label; keep all 4 certificates + 4 PDFs |
| 15 | `star-map` | `Star map` | Knowledge Universe | Reword label; keep the 60 nodes / 125 edges, drop `Lv` framing |
| 16 | `contact` footer | `New quest` | Contact | Reword label; keep copy and links |
| 17 | Chat widget | `Safwan AI`, `powered by MiMo` | Chat | Keep; drop the "RPG flavour is fine" rule from the prompt |

## 2. Every RPG-voiced string, with a plain rewording

### 2.1 Hero — `src/components/HeroSection.vue`, `src/content.js`

| Current string | File:line | New string | Note |
|---|---|---|---|
| `World builder.` | `HeroSection.vue:21` | `Software Tech Lead and AI Engineer` — or delete the line and let `roleLong` carry it | The claim "world builder" is a metaphor, not a fact; `content.js:17` already has `Software Tech Lead and Senior Full-Stack and AI Engineer` |
| `Nine years of quests across fintech, ERP, e-commerce and property.` | `HeroSection.vue:26-27` | `Nine years across fintech, ERP, e-commerce and property.` | Fact unchanged: 9 years, four domains |
| `Still taking new party members for client work.` | `HeroSection.vue:27` | `Available for client work.` | Same meaning, already used in the meta description (`index.html:10`) |
| `Start a quest` (button) | `HeroSection.vue:36` | `Start a project` | WhatsApp message text also changes: `Hi Safwan, I have a project in mind!` (already used in the footer, `SiteFooter.vue:15`) |
| `View completed quests` (button) | `HeroSection.vue:38` | `View projects` | Anchor `#projects` unchanged |
| `Level` / `30` | `HeroSection.vue:44-45` | *(retire the stat block)* or `Experience` / `9 years` | `level: 30` has no meaning outside the game frame |
| `Class` / `Tech lead` | `HeroSection.vue:48-49` | `Role` / `Software Tech Lead` | |
| `Play time` / `9 years` | `HeroSection.vue:52-53` | `Experience` / `9 years` | |
| `Realms` / `Fintech / ERP / AI` | `HeroSection.vue:56-57` | `Industries` / `Fintech / ERP / E-commerce / AI` | "E-commerce" is in the same sentence above and in the meta description; adding it adds no new claim |

### 2.2 Title screen — `src/components/TitleScreen.vue` (whole component retires)

| Current string | Line | Disposition |
|---|---|---|
| `Begin journey` | 25 | Retire with the title screen |
| `Skip intro` | 26 | Retire |
| `Summoning dragon {n}%` | 73 | Retire (load progress belongs to the new loader, worded plainly, e.g. `Loading…`) |
| `Dragon summoned` | 71 | Retire |
| `Dragon is resting: showing a still instead` | 72 | Retire — replace with a plain "3D unavailable, showing an image" only if the new build keeps a 3D fallback notice |
| `Begin plays a short intro film with sound.` | 30 | Retire |
| `Skip` (during film) | 43 | Retire |
| `Portfolio` label | 22 | Keep as plain `Portfolio` if a brand lockup is wanted; otherwise retire |

The intro film `/videos/intro-journey.mp4` (1.86 MB) has no professional content. Retire the file or keep it only if the owner wants a new intro; it is not required for content preservation.

### 2.3 Pause menu / nav — `src/components/SiteNav.vue`, `src/content.js:365-376`

Current menu labels are pairs of `menu` (RPG) + `plain`. The `plain` column is already the migration answer.

| `id` | `menu` (retire) | `plain` (keep) | New nav label |
|---|---|---|---|
| `home` | `Title screen` | `Intro` | `Home` |
| `about` | `Status` | `About` | `About` |
| `tech` | `Abilities` | `Skills` | `Skills` |
| `experience` | `Quest log` | `Experience` | `Experience` |
| `projects` | `Completed quests` | `Projects` | `Projects` |
| `services` | `Party for hire` | `Services` | `Services` |
| `pricing` | `Shop` | `Pricing` | `Pricing` |
| `certificates` | `Trophies` | `Certifications` | `Certifications` |
| `star-map` | `Star map` | `Skill graph` | `Knowledge Universe` |
| `contact` | `New quest` | `Contact` | `Contact` |

| Current string | Line | New string |
|---|---|---|
| `Pause menu` (`aria-label`) | `SiteNav.vue:35` | `Site menu` |
| `Save data` (`aria-label`) | `SiteNav.vue:54` | *(retire the block)* or `Quick facts` |
| `Name` / `Class` / `Level` / `Region` / `Play time` | `SiteNav.vue:57-61` | `Name` / `Role` / *(drop Level)* / `Location` / `Experience` |
| `Chapters` (`aria-label` on the nav) | `SiteNav.vue:38` | `Sections` |
| `Menu` / `Close` | `SiteNav.vue:24` | Keep (plain already) |

### 2.4 About — `src/components/AboutSection.vue`

| Current string | Line | New string | Note |
|---|---|---|---|
| `Status` (label) | 5 | `About` | |
| `Level 30 · Class: Builder` | 35 | *(retire)* | No fact beyond the level number |
| `Software Tech Lead · Confidential (property)` | 34 | Keep — but prefer `Software Tech Lead · Confidential` with "property company" in the body | Owner rule: never name it; "Confidential (property)" already leaks only the sector, which the owner allows (`content.js:65`) |
| `Character sheet` (`aria-label`) | 29 | `Profile at a glance` | |
| Everything else in the section (H2, 2 paragraphs, motto, 3 principles) | 6, 11-19, 22-25 | **Keep verbatim** | No RPG framing |

The motto `Cheap cheap no good, good good no cheap.` is colloquial, not RPG. Keep — it is the owner's voice.

### 2.5 Skills — `src/components/TechSection.vue`

| Current string | Line | New string |
|---|---|---|
| `Abilities` (label) | 5 | `Skills` |
| `Nine years of weapons forged.` (H2) | 6 | `Nine years of building with these tools.` — or `Tools I use day to day.` The 9-year fact is already in the hero and the About sheet |

All 31 skill items and the 3 group labels stay verbatim (`content.js:45-58`).

### 2.6 Experience — `src/components/ExperienceSection.vue`

| Current string | Line | New string |
|---|---|---|
| `Quest log` (label) | 5 | `Experience` |
| `Years of coding, stressing, and feeding my tummy.` (H2) | 6 | `Where I have worked.` — or `Career history.` The self-deprecating joke carries no fact |

All 7 job records (period, title, company, note, summary, duties) stay **verbatim** (`content.js:60-144`), including `Confidential` + `Property company` for the current role.

### 2.7 Projects — `src/components/ProjectsSection.vue`

| Current string | Line | New string |
|---|---|---|
| `Completed quests` (label) | 6 | `Projects` |
| `Startups I have built and shipped.` (H2) | 7 | `Products and projects I have built.` — the list contains client work, not only startups, so "startups" is slightly narrow; the heading is a claim, not a fact, and this rewording is more accurate without adding one |
| `Projects, scroll sideways` (`aria-label`) | 14 | `Projects` — and prefer a grid/vertical list so the label is unnecessary |
| `Visit {url}` | 26 | Keep |

All 6 project records stay **verbatim**. Note `Binaqi`'s description legitimately contains `finish small quests with XP` — that is a **product feature of Binaqi**, not site voice. **Keep it.**

### 2.8 Services — `src/components/ServicesSection.vue`

| Current string | Line | New string |
|---|---|---|
| `Party for hire` (label) | 5 | `Services` |
| `Work I take on for clients.` (H2) | 6 | Keep — already plain |
| `One senior engineer, or a small party from my software house when the quest is bigger.` | 7-9 | `One senior engineer, or a small team from my software house when the project is bigger.` Same fact (he works solo or with his software house) |

All 6 services (tag, title, description, 3 points each) stay **verbatim** (`content.js:224-261`).

### 2.9 Pricing — `src/components/PricingSection.vue`

| Current string | Line | New string |
|---|---|---|
| `Shop` (label) | 5 | `Pricing` |
| `Honest pricing, no hidden traps.` (H2) | 6 | Keep — plain |
| `Most popular` (badge) | 12 | Keep |
| Plan names, taglines, prices, features, CTAs | 10-56 | Keep **verbatim**, including `Start a website`, `Build my app`, `Discuss my idea`, `Ask about care` (`content.js:263-313`) |
| WhatsApp message template | 27, 49 | Keep the wording (`…package from your portfolio`); it contains no RPG term |
| Footnote | 59-62 | Keep |

### 2.10 Certificates — `src/components/CertificatesSection.vue`

| Current string | Line | New string |
|---|---|---|
| `Trophies` (label) | 5 | `Certifications` |
| `Certifications earned along the way.` (H2) | 6 | Keep, or `Certifications and training.` — education lives in About, so if education moves here the heading should say so |
| `View credential` + hidden `: {name} (PDF)` | 14-16 | Keep |

All 4 records and all 4 PDF links stay.

### 2.11 Knowledge graph → Knowledge Universe — `src/components/KnowledgeGraph.vue`

| Current string | Line | New string |
|---|---|---|
| `Star map` (label) | 5 | `Knowledge Universe` |
| `Every skill, quest, and tool, mapped like a brain.` (H2) | 6 | `Every skill, project and tool, mapped.` — the brief's Knowledge Universe is a graph, not necessarily a brain; "mapped like a brain" is a visual metaphor, safe to drop |
| `Tap a part of the brain, or a colour above, to zoom in.` | 24 | `Select a group to explore.` |
| `Mastery` / `Lv {n}` | 94-98 | *(retire the level)* or `Self-rated {n}/100` — the number is self-assessed (`knowledgeData.js:12-15`) |
| `Lv {n}` in the tooltip | 65 | same |
| `Years` `{n}+` | 100-102 | `Years using it: {n}` |
| `Used in:` | 104-107 | Keep |
| Region names `Occipital lobe` … `Brain stem` | `knowledgeData.js:4-9` | Retire the brain-anatomy labels with the brain metaphor, **or** keep if the new graph keeps a brain silhouette. If retired, the six group names (`Frontend`, `Backend`, `AI & Agents`, `IoT`, `DevOps`, `Startups`) are the facts |
| Domain blurbs (`Vision. Everything people see and touch.` etc.) | `knowledgeData.js:4-9` | Keep as plain group descriptions if the region labels go |

`usedIn: ['Client quests']` (`knowledgeData.js:87`) — `scoping` node. Reword to `Client work`.

### 2.12 Contact / footer — `src/components/SiteFooter.vue`

| Current string | Line | New string |
|---|---|---|
| `New quest` (label) | 7 | `Contact` |
| `Got something in mind? Let's make it real.` (H2) | 8 | Keep — plain |
| Body copy | 9-11 | Keep |
| `WhatsApp me` / `Email instead` | 18, 21 | Keep |
| `© {year} Safwan Hakim · Selangor, Malaysia` | 26 | Keep |
| `LinkedIn` / `GitHub` / `Back to top` | 29-32 | Keep |

### 2.13 Chat — `src/components/ChatWidget.vue`, `src/lib/chatPrompt.js`

| Current string | File:line | New string |
|---|---|---|
| `Talk with my AI` (hint) | `ChatWidget.vue:10` | Keep |
| `AI tech advisor · powered by MiMo` | 50 | Keep |
| Greeting: `…or whether your project idea can build or not lah.` | 124 | Keep — Malaysian English, not RPG. If the owner wants stricter professional tone: `…or whether your project idea is feasible.` |
| Fallback: `Aiyo, I can't reach my brain right now. …` | 128 | `Sorry, the assistant is unavailable right now. You can WhatsApp Safwan directly at wa.me/60177786836.` |
| Prompt rule `A little RPG flavour (quest, party, build) now and then is fine.` | `chatPrompt.js:58` | **Delete this line.** It instructs the model to use the retired voice |
| Prompt line `on Safwan Hakim's game-themed portfolio` | `chatPrompt.js:47` | `on Safwan Hakim's portfolio` |
| Prompt fact `usedIn` / job lines | `chatPrompt.js:13-45` | Unchanged facts; no RPG term inside them |

### 2.14 Metadata — `index.html`

| Current string | Line | New string |
|---|---|---|
| `og:description` = `Nine years of quests across fintech, ERP, e-commerce and property. …` | 18-21 | `Nine years across fintech, ERP, e-commerce and property. Web apps, payments, AI chatbots and DevOps for clients.` |
| Title, `description`, canonical, `og:title`, `og:url`, `og:image` | 7-22 | Keep verbatim |
| `theme-color` `#070a12` | 12 | Replace with the new palette (`MASTER_BRIEF.md` §5) |

### 2.15 Creature bands and bestiary (retired wholesale)

| Current string | File:line | Disposition |
|---|---|---|
| `Gergasi` / `Keeper of the forge` / `It guards the weapons in the next room. Nine years of them.` | `content.js:349-354` | **Retire** |
| `Phoenix` / `Patron of the workshop` / `Things come here to be built, or rebuilt. It watches over both.` | `content.js:356-362` | **Retire** |
| `bestiary` export, `EncounterPlate.vue`, `encounter-naga` / `encounter-phoenix` ids, `src/world/creatures/naga.js`, `phoenix.js`, `creature-kaiju*.glb`, `creature-phoenix*.glb` | — | **Retire** with the bands |
| `Bestiary {no}` label, `Bestiary: {name}` aria-label | `EncounterPlate.vue:3,14` | **Retire** |
| Sky whale | no string exists in this repo or the live bundle (`whale` = 0 occurrences) | Already gone; nothing to migrate. The owner's list names it, so confirm no external asset depends on it. |

### 2.16 3D and game chrome that carries no content

Retire, but only after the replacement exists: `src/world/*` scenes keyed to `encounter-*`, `PATCH`/`PARK` entry positions, the `?mask=` dev view, the claw cursor (`style.css:128-136`), the "Level" stat machinery, the `sh-entered` gate.

## 3. What must survive untouched (content-preservation checklist)

| Fact | Where it lives today | Must appear in the new site |
|---|---|---|
| Name, role, `roleLong`, level(=retired), years, location | `content.js:14-26` | name, role, 9 years, Selangor |
| 3 languages, 2 education entries (institution + years) | `content.js:21-25` | yes |
| 6 self-rated stats | `content.js:29-36` | as self-assessments only |
| 3 principles + motto | `content.js:38-42`, `AboutSection.vue:19` | yes |
| 3 skill groups / 31 items | `content.js:45-58` | yes, verbatim |
| 7 jobs, 23 duties, 3 company notes | `content.js:60-144` | yes, verbatim; employer stays `Confidential` |
| 6 projects (desc, stack, URL, image, alt) | `content.js:150-222` | yes, verbatim |
| 6 services (desc + 3 points each) | `content.js:224-261` | yes, verbatim |
| 3 plans + care plan, prices, features, CTA text | `content.js:263-313` | yes, verbatim |
| 4 certificates + 4 PDFs | `content.js:315-340` | yes |
| WhatsApp / email / LinkedIn / GitHub | `content.js:9-12`, footer, nav | yes |
| 60 nodes / 125 edges | `knowledgeData.js` | yes, with `Lv` retired and `usedIn` verified |
| Chat facts incl. `Ciptawan Technology Enterprise` | `chatPrompt.js:33` | keep in the prompt; not on the page today, so do not add it to the page without the owner's OK |
| SEO: title, description, canonical, 5 OG tags, OG image | `index.html` | yes; reword `og:description` only |

## 4. Open items the rebuild must resolve with the owner

1. **Education placement.** It is inside the About "character sheet" today. The new structure has a Certificates section; education is not a certificate. Decide: About facts block, or a new "Education" sub-block under Certificates.
2. **Self-rated stats.** Six numbers with no external source. Either keep them labelled as self-assessment or drop them. Do not present them as measured.
3. **Graph `level` / `years` per node.** Same issue at 60× scale. Either publish them as self-assessments or drop the numeric grade and keep `usedIn`.
4. **`Ciptawan Technology Enterprise`.** Named only in the chat prompt. The services intro says "my software house" without naming it. If the new site names it on the page, that is a new public fact — needs the owner's explicit OK.
5. **The 9-year figure.** The page says 9 in two places; `profile.years` is 9. The job history starts in Aug 2016 (≈10 years by 2026). Keep 9 everywhere; do not recompute.
6. **Intro film.** 1.86 MB, no professional content. Keep or delete is a creative call, not a content-preservation one.
