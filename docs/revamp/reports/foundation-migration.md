# Foundation migration report (Phase 4)

Vue 3 site (branch `revamp/magic-of-engineering`, commit eaa2eaa1) to React 19 + TypeScript, rebuilt in place.
Written 2026-12-06. Sources: `docs/revamp/audit/content-inventory.md`, `migration-map.md`, `knowledge-graph.md`,
`links-and-contact.md`.

## Facts: what moved, what changed, what was dropped

Every job, duty, project, service, plan, price and certificate moved **verbatim**. `tests/content.test.tsx` reads
the expected values from `content-inventory.md` itself and checks them against both `src/content/*.ts` and the
server-rendered page (7 jobs, 23 duties, 6 projects, 6 services, 3 plans plus the Care Plan, 4 certificates,
31 skills, the About copy, education and languages).

| Item | Before | Now | Why |
|---|---|---|---|
| Self-rated stats (Backend 95, Frontend 92, Architecture 90, Code review 93, Team leading 88, Shipping on time 97) | "Character sheet" bars | **Not rendered.** Kept as `selfAssessment` in `src/content/profile.ts` | Brief section 14: no proficiency percentages without a source. The numbers are the owner's own ratings, so they are kept, not deleted. |
| "Level 30", "Class: Builder", "Play time", "Realms", Bestiary names (Gergasi, Phoenix) | RPG framing | Dropped | RPG voice retired (owner). "9 years" stays as "Experience: 9 years". |
| Knowledge graph "Mastery Lv n", "Years n+" | Node panel | Dropped | Owner: drop the "Lv" framing. Years were per-node estimates with no source. |
| Hero lede | "Nine years of quests across fintech, ERP, e-commerce and property. Still taking new party members for client work." | "Nine years across fintech, ERP, e-commerce and property. Available for client work." | Migration map rewording; facts identical. |
| Hero primary CTA | "Start a quest", WhatsApp text "Hi Safwan, I have a quest for you!" | "Start a project", WhatsApp text "Hi Safwan, I have a project in mind!" | The old text is RPG voice; it now uses the footer's existing project message. `e2e/site.spec.ts` allows exactly the messages in `links-and-contact.md`. |
| Hero stats | Level / Class / Play time / Realms | Role / Experience (9 years) / Industries (Fintech / ERP / E-commerce / AI) | Same facts, plain labels. |
| Section headings and labels | "Quest log", "Abilities", "Party for hire", "Shop", "Trophies", "Star map", "New quest"... | Experience, Skills, Services, Pricing, Certifications, Knowledge Universe, Contact | Migration map. Anchors kept: `#tech`, `#star-map` and the rest still work. |
| Services intro | "...a small party from my software house when the quest is bigger." | "...a small team from my software house when the project is bigger." | Migration map 2.8. |
| Knowledge category blurbs | Brain-region metaphors (Occipital lobe...) | Plain one-liners (e.g. Backend: "Systems, payments and data.") | The brain metaphor belonged to the old 3D brain. Labels unchanged; "Startups" kept. |
| Knowledge `usedIn` | "Client quests"; Vue: "This portfolio" | "Client work"; Vue: "Previous version of this portfolio" | RPG wording; the new site is React, so "this portfolio" would be false. |
| Chat assistant | "game-themed portfolio", "RPG flavour" rule | Removed | Owner. Facts are now built from `src/content`, so the chat cannot drift from the page. |
| Chat fallback text | "Aiyo, I can't reach my brain right now..." | "Sorry, the assistant is unavailable right now. You can WhatsApp Safwan directly at wa.me/60177786836." plus a WhatsApp button | Plain voice; same number. |
| Ciptawan Technology Enterprise | chat prompt only | chat prompt only (`SOFTWARE_HOUSE` in `src/lib/chatPrompt.ts`) | Not shown on the page without the owner's OK (migration map open item). |
| Current employer | "Confidential (property)" | "Confidential", note "Property company"; chat says "a property company (the name is confidential)" | Owner rule, tested. |
| OG image | dragon render | New typographic card `public/images/og-cover.jpg` (1200x630, Poppins, white) | The old card showed the retired RPG theme. |
| Title screen, intro film, creature bands, claw cursor, nebula backgrounds | present | Removed | Retired by the owner. |

Facts that could not be migrated: none. Facts dropped on purpose: the RPG-only values above (Level 30, Class:
Builder, Bestiary lines), and the self-rated stats from the page (kept in code).

## Knowledge graph

- 60 nodes migrated with stable ids (the old ids). **124 edges, not 125**: legacy edges 74 and 90 were the same
  `hostinger`-`nginx` pair, kept once. The validator rejects duplicate pairs in either direction.
- Every edge has a plain `description` and a `grounding`: content 53, graph-data 30, public-fact 11, repo 6,
  **ungrounded 24**.
- Ungrounded edges carry the description "Carried over from the previous graph. The reason for this link is not
  stated anywhere in the site content." No reason was invented. The 24:
  react-typescript, figma-tailwind, figma-vue, wordpress-javascript, python-llm, fpx-rest, architecture-laravel,
  architecture-rest, react-nodejs, aicoach-llm, aicoach-agentic, arduino-sensors, iotdash-vue, redis-mysql,
  mongodb-nodejs, sqlite-python, git-docker, security-laravel, security-cloudflare, festivent-payments,
  putraai-architecture, scoping-marketplace, festivent-leadership, bosskuai-leadership.
- `graph-data` edges cite the previous graph's own `usedIn` lists. Five of them conflict with the project facts on
  the page and should be checked by the owner: bosskuai-php, bosskuai-vue, bosskuai-typescript, bosskuai-docker
  (the Bossku Superpowers stack on the page is Python / CLI / Skills / Claude Code / Codex / Cursor) and
  binaqi-aicoach (the Binaqi description does not mention AI).

## Files

Removed (Vue era): `src/App.vue`, `src/main.js`, `src/content.js`, `src/style.css`, `src/styles/`, all
`src/components/*.vue` (14), `src/composables/` (2), `src/lib/*.js` (4), `src/motion/reveals.js`, `src/world/`
(11), `vite.config.js`. Public: `images/bg/` (2), `images/cursor/` (3), `images/dragon-exact*.png` (2),
`images/hero-dragon-poster.*` (2), `videos/intro-journey.mp4`.

Kept: `public/models/*`, `public/textures/*`, `public/draco/`, `public/images/projects/*` (real screenshots),
`public/assets/*.pdf`, `public/logo.svg`, `public/assets/profile.png`, `public/images/safwan-potrait.png` (both
unused by the new pages, kept for the owner), `public/api/` (the
shared-hosting PHP chat proxy), `tools/`, `art/`. The 3D folders (`models`, `textures`, `draco`) are removed from
`dist/` after the build because nothing loads them in this phase (`scripts/prerender.ts`, `NOT_SHIPPED_YET`).

Added: see the worker report; in short `src/` (React app, content, knowledge, motion, SEO), `tests/`, `e2e/`,
`scripts/prerender.ts`, `scripts/import-obsidian.ts`, config (`tsconfig.json`, `vite.config.ts`,
`eslint.config.js`, `playwright.config.ts`), icons and `robots.txt`, `site.webmanifest`.

Server: `nginx.conf` now serves prerendered pages with a real 404 (`/404.html`), a CSP, Permissions-Policy and
nosniff. The chat proxy block, its two rate limits and its Origin check are copied unchanged. `public/.htaccess`
no longer rewrites unknown paths to the home page.

## Open items for the owner

1. Check the five conflicting graph-data edges and the 24 ungrounded edges (keep, reword with a source, or drop).
2. LinkedIn URL is unverified (auth wall), as in the audit.
3. `festivent.com.my/home` redirects to `/`; the href is kept as the audit recorded it.
4. Whether to show Ciptawan on the page.
