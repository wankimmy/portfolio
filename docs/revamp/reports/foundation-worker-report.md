# Phase 4 foundation: worker report

Task `task_fa44c272028c`, dispatch `ctx_6f953eb5fb9e`, branch `revamp/magic-of-engineering`, 2026-12-06.
Model that did all the work: Claude Opus 5.5 (`claude-opus-5-5`), alone, no subagents. Nothing committed, staged
or pushed (`git diff --cached` is empty).

## Outcome

The Vue 3 site is rebuilt in place as React 19 + TypeScript (strict), prerendered to static HTML and served by
nginx. All checks below pass. The scope addition (Lenis + per-section scrubbed ScrollTrigger motion) is done and
tested. Details: `foundation-migration.md` (facts, graph, files), `foundation-lighthouse.md` (Lighthouse, FPS,
layout check), `.bossku/DESIGN.md`, `docs/revamp/knowledge-publishing.md`.

## Files by folder

Working tree: 16 modified, 77 deleted, 66 untracked entries (some are folders). `git diff --stat` on tracked files:
93 files, +5,272 / -19,660.

- **Root config (modified)**: `package.json`, `package-lock.json`, `index.html` (SSR head/app markers, icons,
  manifest), `nginx.conf` (prerendered pages, real 404, CSP, Permissions-Policy, nosniff; chat proxy block, both
  rate limits and the Origin check unchanged, only a CSP comment line added), `Dockerfile` and `Dockerfile.dev`
  (node 20 to 24), `docker-compose.yml` (ts config mounts), `README.md`, `.gitignore` (Playwright output; the
  `art/ref/` and `art/renders/_preview/` lines are the character worker's, not mine).
- **Root config (new)**: `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `playwright.config.ts`.
- **deploy/**: `Dockerfile.git` modified (copies `vite.config.ts`, `tsconfig.json`, `scripts/prerender.ts`).
  Needed: CI (`.github/workflows/ci-deploy.yml`) only runs `docker build -f deploy/Dockerfile.git`, so the old
  `vite.config.js` copy would break the build. The workflow itself is untouched.
- **src/** (new): `App.tsx`, `entry-client.tsx`, `entry-server.tsx`, `routes.ts`, `styles.css`, `vite-env.d.ts`;
  `components/` (ChatWidget, Icon, SectionHeader, SiteHeader, Stage); `content/` (every fact); `knowledge/`
  (`graph.json`, `schema.ts`, `validate.ts`, `graph.ts`); `sections/`; `pages/` (home, knowledge node, 404);
  `seo/head.ts`; `store/`; `lib/chatPrompt.ts`, `lib/ollamaChat.ts`; `motion/index.ts`, `motion/scroll.ts`,
  `motion/sections.ts`.
- **src/** (deleted): `App.vue`, `main.js`, `content.js`, `style.css`, `styles/`, 14 `components/*.vue`,
  `composables/` (2), `lib/*.js` (4), `motion/reveals.js`, `world/` (11), `vite.config.js`.
- **scripts/** (new): `prerender.ts`, `import-obsidian.ts`.
- **tests/** (new): `graph.test.ts`, `content.test.tsx`, `chatPrompt.test.ts`, `import-obsidian.test.ts`.
- **e2e/** (new): `site.spec.ts`, `nginx.spec.ts`, `motion.spec.ts`, `screenshots.spec.ts`, `motion-shots.spec.ts`.
- **public/**: new `favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`,
  `robots.txt`, `site.webmanifest`; `images/og-cover.jpg` replaced (typographic card); `.htaccess` (no SPA
  fallback, real 404); deleted `images/bg/`, `images/cursor/`, `images/dragon-exact*.png`,
  `images/hero-dragon-poster.*`, `videos/intro-journey.mp4`. Kept: models, textures, draco, project screenshots,
  PDFs, `api/`.
- **docs/revamp/**: `knowledge-publishing.md`, `reports/foundation-migration.md`,
  `reports/foundation-lighthouse.md`, this report, `reports/foundation-shots/` (27 PNGs + `motion/` 3 strips and
  `fps.json`). `.bossku/DESIGN.md` rewritten.
- **dist/**: rebuilt and tracked (62 pages), newer than every source edit.

Not mine, untracked, from the character workers (the coordinator decides): `art/`, `public/models/*.glb` (7),
`public/textures/`, `public/images/fallback/` (`dragon-hero.webp`, `wizard-hero.webp`). **The hero uses
`public/images/fallback/dragon-hero.webp` at build time (`__HERO_FALLBACK__`): commit it with this work or the
CI-built hero stage is an empty box.**

## Exact versions

Dependencies: react 19.3.1, react-dom 19.3.1, zustand 5.1.0, gsap 3.15.1 (ScrollTrigger and SplitText), lenis
1.3.30 (exact). Dev: typescript 6.0.3, vite 8.4.1, @vitejs/plugin-react 6.3.1, tailwindcss 4.3.5,
@tailwindcss/vite 4.3.5, @types/react 19.3.3, @types/react-dom 19.3.0, @types/node 24.19.4, vitest 5.1.2,
@playwright/test 1.65.2, eslint 9.39.5, @eslint/js 9.39.5, typescript-eslint 8.74.0, eslint-plugin-react-hooks
7.1.1, eslint-plugin-jsx-a11y 6.10.2, globals 17.15.0, yaml 2.9.1. Removed: vue, @vitejs/plugin-vue, three.
Runtime: Node 24.16.0, nginx stable-alpine (pinned digest, unchanged), Edge 158 for Playwright and Lighthouse.
Lighthouse 13.7.0 via `npx -y` (not installed).

## Commands (final run, all after the last source edit)

| Command | Exit | Summary |
|---|---|---|
| `npm run lint` | 0 | no errors |
| `npm run typecheck` | 0 | no errors |
| `npx vitest run` | 0 | 4 files, 49 tests passed |
| `npm run build` | 0 | main chunk 324.6 KB (94.3 KB gz); "prerendered 62 pages, sitemap with 61 urls" |
| `docker build -f deploy/Dockerfile.git -t portfolio-revamp-check .` | 0 | same prerender line inside the image; old warning SecretsUsedInArgOrEnv for the empty `OLLAMA_API_KEY` ENV, unchanged from before |
| `NGINX_BASE_URL=… PREVIEW_URL=http://127.0.0.1:8091 npx playwright test` | 0 | 33 passed, 4 skipped (screenshot specs, need SHOTS=1) |
| `PREVIEW_URL=… SHOTS=1 npx playwright test e2e/screenshots.spec.ts e2e/motion-shots.spec.ts` | 1, then 0 | first run: the nginx CSP blocked the test's injected style tag (the CSP works); fixed with `bypassCSP: true` in the screenshot context only; rerun 2 passed (motion-shots 2 passed in the first run) |
| Lighthouse mobile, `/` x3 and `/knowledge/laravel/` | 0 | Perf 97/100/96 and 100, A11y 100, BP 100, SEO 100, CLS ≤ 0.017 |
| `layout-check.mjs http://127.0.0.1:8091/ --wait 0` | 0 | only the `sr-only` skip link flagged (false positive) |
| `npm audit` and `npm audit --omit=dev` | 0 | 0 vulnerabilities |
| OSV query for lenis 1.3.30, gsap 3.15.1, zustand 5.1.0, react and react-dom 19.3.1 | - | no advisories (`{}`) |

## Acceptance criteria

| Criterion | Status | Evidence |
|---|---|---|
| Design system + DESIGN.md | proven by build, read | `src/styles.css` `@theme`, `.bossku/DESIGN.md` |
| Scaffold, React + TS strict, Vite, Tailwind, Zustand, GSAP, Vitest, Playwright Edge, ESLint | proven | lint, typecheck, tests, build above |
| Content module, facts verbatim, Confidential employer, no RPG voice | proven | `tests/content.test.tsx` checks content and server HTML against `content-inventory.md` |
| Knowledge `graph.json` + validator | proven | `tests/graph.test.ts`, build `buildStart` validation |
| Obsidian importer + doc, no real notes imported | proven | `tests/import-obsidian.test.ts` (fixture vault), `knowledge-publishing.md` |
| Semantic pages, `data-stage` box per section | proven | `e2e/site.spec.ts` server HTML test; screenshots |
| Prerender, SEO, robots, sitemap, favicons, manifest | proven | build output, `site.spec.ts` sitemap/robots/JSON-LD/canonical tests |
| nginx 404, CSP, headers, chat proxy unchanged | proven | `e2e/nginx.spec.ts` (404 incl. `/.env`, headers, proxy 403 for foreign Origin and GET, no CSP violations); `git diff main -- nginx.conf` shows no proxy/limit/Origin line changes |
| Docker build, `dist` tracked | proven | docker build exit 0; `dist/` rebuilt |
| Lighthouse mobile Perf ≥ 90, A11y ≥ 95, SEO 100, CLS ≤ 0.1 | proven | `foundation-lighthouse.md` |
| Screenshots 390x844 and 1440x900, reviewed | proven, read | `foundation-shots/`; I looked at hero, experience, projects, knowledge, node and motion strips |
| layout-check run | proven | `foundation-lighthouse.md` |

Scope addition (msg_0b0eb19fa88e):

| Item | Status | Evidence |
|---|---|---|
| 1. Lenis in `src/motion/scroll.ts`, one ticker (`lenis.on('scroll', ScrollTrigger.update)`, `gsap.ticker` drives `lenis.raf`, `lagSmoothing(0)`), exports `getLenis()` + `scrollTo` | proven | code; `motion.spec.ts` waits for `html.lenis` |
| Anchors, skip link, keyboard keep working | proven | `motion.spec.ts`: nav anchors land 60-110 px under the top and move focus; skip link; PageDown/End/Home |
| Off under reduced motion; `data-lenis-prevent` on chat log and mobile menu | proven / read | reduced-motion test (no `html.lenis`, no motion chunk loaded); attributes read in code |
| 2. Scrubbed choreography per section, scrub 0.9 s (0.6 s phones), reversible, no pins, transforms/opacity (+ clip-path on the graph stage), `will-change` only while active | proven / read | `src/motion/sections.ts`; strips in `foundation-shots/motion/` (experience, star-map, projects) |
| 3. Content never depends on animation; start states JS only; reduced motion = final state | proven | fast-scroll test: every heading ends visible and untransformed at desktop and mobile; reduced-motion test: no opacity < 1, transform or clip-path anywhere in `main`/`footer`; no-JS server HTML test |
| 4. `gsap.matchMedia` with revert; refresh after fonts, images, accordion toggle; ScrollTrigger handles resize; simpler on phones < 768 px | read | `src/motion/index.ts`, `sections.ts` (small/large/wide conditions) |
| 5. Proof: the three Playwright tests, strips, FPS in the Lighthouse report | proven | `motion.spec.ts` (6 tests + 6 overflow tests), strips, `fps.json` and `foundation-lighthouse.md` |

## Dropped facts

None lost. Dropped on purpose: the RPG-only values (Level 30, Class: Builder, Play time, Realms, Bestiary names),
the graph's "Mastery Lv" and per-node "Years" estimates. The self-rated stats are not rendered but kept in code as
`selfAssessment` (`src/content/profile.ts`). Reworded RPG text is listed with before/after in
`foundation-migration.md`.

## Ungrounded edges

124 edges (the legacy 125 had one duplicate `hostinger`-`nginx` pair). 24 are ungrounded and say so in their
description ("not stated anywhere in the site content"), no reason invented: react-typescript, figma-tailwind,
figma-vue, wordpress-javascript, python-llm, fpx-rest, architecture-laravel, architecture-rest, react-nodejs,
aicoach-llm, aicoach-agentic, arduino-sensors, iotdash-vue, redis-mysql, mongodb-nodejs, sqlite-python,
git-docker, security-laravel, security-cloudflare, festivent-payments, putraai-architecture, scoping-marketplace,
festivent-leadership, bosskuai-leadership. Five `graph-data` edges conflict with the page facts (owner check):
bosskuai-php, bosskuai-vue, bosskuai-typescript, bosskuai-docker, binaqi-aicoach.

## Screenshots

`docs/revamp/reports/foundation-shots/`:
- Hero: `desktop-00-first-view.png`, `mobile-00-first-view.png`
- Experience: `desktop-03-experience.png`, `mobile-03-experience.png`
- Projects: `desktop-06-projects.png`, `mobile-06-projects.png`
- Knowledge shell: `desktop-05-star-map.png`, `mobile-05-star-map.png`, node page `*-11-knowledge-node.png`
- Also chat open (`*-12`), mobile menu (`mobile-13`), and every other section.
- Motion: `motion/experience-strip.jpg`, `motion/star-map-strip.jpg`, `motion/projects-strip.jpg`, `motion/fps.json`.

Known artifact: in `mobile-11-knowledge-node.png` the fixed chat button is stitched over a connection line,
because the helper that hides fixed chrome is lost when the test navigates to the node page. That comes from the
screenshot method, not the layout.

## Open items

1. Commit `public/images/fallback/dragon-hero.webp` (see above) with this work.
2. Owner: the 24 ungrounded and 5 conflicting edges; LinkedIn URL unverified (auth wall); whether to show Ciptawan.
3. Leftovers the Bossku guard would not let me stop (run in your own terminal):
   `docker stop portfolio-revamp-check portfolio-revamp-check-2 portfolio-revamp-check-3` (ports 8089, 8090,
   8091; started with `--rm`, so stopping removes them), then `docker rmi portfolio-revamp-check`. A stray
   `vite preview` on port 4174 (PID 26396 at the time): `taskkill /PID 26396 /F` after checking it is still that
   process (`netstat -ano | findstr :4174`).
4. Problems seen outside the task, not fixed: the Dockerfile warning SecretsUsedInArgOrEnv (empty
   `OLLAMA_API_KEY` ENV) predates this work.

## Weakest part

Motion is verified only in headless Edge on a fast desktop: the FPS numbers (168-179 average, p95 5.7 ms) have no
vsync or CPU throttling, so 60 fps on a low-end phone is not proven, and no real touch device was tested (Lenis
leaves touch scrolling native, which lowers the risk). The home LCP is a simulated 0.9-2.2 s depending on the run.
The 24 ungrounded graph edges are honest but still unsourced. What would break it: a later 3D ScrollDirector that
starts its own rAF loop or a second Lenis instead of reusing `getLenis()` and the shared ticker.

Security gate: PASS (npm audit 0, OSV clean for new runtime deps, CSP enforced and tested, chat proxy unchanged,
no secrets in source or dist, `.env` ignored and untouched).
Review: FIXED 1 (the screenshot spec was blocked by the CSP; fixed in the test only).
