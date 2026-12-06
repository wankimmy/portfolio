# Phase 5 worker report: the magic layer

Task `task_b8b96d81777d`, branch `revamp/magic-of-engineering`, uncommitted (the coordinator commits). Built by
Claude Opus 5.5 alone (no subagents). 2026-12-06.

## What was built

- `src/magic/` (new): `MagicHost` (main chunk: decides fallback / intro / phones, DOM classes, the debug hook),
  `IntroOverlay` (white layer, wizard button, "Click to begin the magic.", visible "Skip intro", Enter/Space start,
  Escape/Skip/wheel skip, click-anywhere skip during the summoning, focus moves in and back), `PetButton`
  ("Pet Frosty", keyboard path to the dragon), `MagicScene` (lazy, the extra render pass and frame policy),
  `MagicRig` (scene, intro and summoning sequence, interactions, graph rules, look target),
  `ScrollDirector` (one ScrollTrigger per section on the shared Lenis/ScrollTrigger, travel plans as GSAP
  timelines, live anchors from `[data-stage]` rects, no pins), `DragonCharacter`, `WizardCharacter`,
  `CharacterAnimationController`, `StateMachine` (critical > scroll > interaction > section > idle),
  `IdleBehaviourScheduler`, `LookAt` (after the mixer; eyes fast, neck/head damped, manifest limits),
  `Sequencer`, `Prop`, `MagicEffects`, `CameraController`, `LightingRig`, `PointerTracking`, `contactShadow`,
  `choreography` (pure maths and per-section behaviour), `prefs` (MotionPreferences, first-visit flag).
- `src/store/magic.ts`, `src/three/AssetLoader.ts` (cached GLB loads with Meshopt, matte clay, timeouts).
- Wiring: `App.tsx`, `three/CanvasHost.tsx`, `three/PersistentCanvas.tsx` (lazy MagicScene in an ErrorBoundary),
  `styles.css` (intro layering z 60-62, hero image/floor hidden when live, pet button),
  `sections/Contact.tsx` ("Replay the magic" keeps its space from first paint), `scripts/prerender.ts` (model
  allowlist), `nginx.conf` (CSP), `deploy/Dockerfile.git` (copies the animation manifest for the unit test).
- Motion teardown race (coordinator add-on): `src/motion/index.ts` generation counter, pending load/idle cancelled,
  generation re-checked after the imports, `startMotion` idempotent; `tests/motion-lifecycle.test.ts` (shown red
  with the check disabled, then green).
- Tests: `tests/magic-logic.test.ts` (15), `e2e/magic.spec.ts` (26), `e2e/helpers.ts`, plus fixes in
  `e2e/{a11y,graph,graph-shots,motion,nginx}.spec.ts`, `playwright.config.ts` (returning-visitor storage state),
  `tests/foundation.test.tsx` (wording).
- Docs: `src/three/README.md`, `.bossku/DESIGN.md`, `docs/revamp/reports/magic-performance.md`, shots in
  `docs/revamp/reports/magic-shots/`.
- Dependencies added: none (`npm audit`: 0 vulnerabilities).

Not mine (the parallel dragon v3 worker): `art/**`, `public/models/dragon*.glb`,
`public/images/fallback/dragon-hero.webp`, `tools/*.py`. Untouched by me.

## Owner decision taken during the task

Phones and touch screens (< 64rem or a coarse pointer) get no automatic intro; the 3D layer (and the WebGL probe)
waits for the first scroll, touch or key; the dragon lands in the hero; "Replay the magic" plays the summoning.
Desktop keeps the automatic intro. Asked as `msg_aee2b3ea833c`, confirmed by the coordinator as option A.

## Commands (final run, all on the final tree)

| Command | Exit | Summary |
|---|---|---|
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | clean |
| `npx vitest run` | 0 | 8 files, 111 tests passed |
| `npm run build` | 0 | prerendered 62 pages, sitemap 61 urls |
| `npx playwright test` | 0 | 71 passed, 16 skipped (nginx and shot specs), 0 failed |
| `npx playwright test e2e/magic.spec.ts --repeat-each=3` | 0 | 78 passed |
| `npx playwright test e2e/motion.spec.ts e2e/site.spec.ts e2e/graph.spec.ts --repeat-each=3` | 0 | 123 passed |
| `docker build -f deploy/Dockerfile.git -t portfolio-magic-check:v2 .` | 0 | in-image gate: 109 passed, 2 skipped |
| `NGINX_BASE_URL=http://127.0.0.1:18097 npx playwright test e2e/nginx.spec.ts` | 0 | 9 passed (incl. the intro under the CSP) |
| Lighthouse mobile `/` x3 (prod image) | 0 | Perf 100 / 100 / 96, CLS <= 0.017, LCP 0.90-2.14 s, TBT 49-66 ms |
| `layout-check.mjs http://127.0.0.1:4173/?debug=magic --wait 0` | 1 | only the `sr-only` skip link (clipped text, overlap at 390/768), the same false positive as the foundation baseline; default wait adds the known GSAP start-transform `element_overflow` entries |

## Flaky tests made deterministic (root causes found by instrumenting)

1. Graph search (`graph.spec` back/forward, no-WebGL search, `graph-shots`): Enter was pressed before the
   listbox rendered its match. The tests now wait for the option first.
2. Motion "keyboard scrolling" (End landed 33 px short): "Replay the magic" mounted late and grew the footer.
   Fixed in the product: the button keeps its space, invisible and disabled until ready.
3. Motion "keyboard scrolling" (End ignored): instrumented `scrollTo`/`scrollTop`/`keydown`; nothing on the page
   moved the scroll or prevented the key; Edge drops an End that starts right after a PageDown smooth scroll
   under 8 workers. The test waits for scrolling to settle and presses End again if the page did not move.
4. Graph mobile sheet: passed in every repeat after the above; no change needed.

## Brief criteria

| Criterion | Status | Evidence |
|---|---|---|
| Architecture modules (loader, characters, controller, state machine with priorities, idle scheduler, LookAt after mixer, director, camera, lights, effects, pointer, prefs, fallback) | proven (unit) + read | `tests/magic-logic.test.ts`, files above |
| Lazy after first paint, demand frameloop, pause hidden, DPR/shadows by tier, no canvas edge | proven (Lighthouse, e2e) + read | `magic-performance.md`, `MagicScene.tsx` |
| Scene 01: first visit, white overlay, wizard idle life, "Click to begin the magic.", focusable Skip, Enter/Space, Escape, focus return, loading state then auto-skip, silent skip on failure | proven | `magic.spec` first-visit and fallbacks groups |
| Scene 02: summoning ~5 s (book, staff, charge, cast, portal, emerge flying, land, wizard disappears, overlay fades), click/Skip to end state | proven + shots | `magic.spec`, `magic-shots/desktop-02-*` |
| Returning visitors: no intro; Replay | proven | `magic.spec` returning visitor |
| Section choreography (hero, about yawn, experience look, skills read, knowledge ice breath, projects peek/look, services/pricing/certificates gestures, contact stretch-sleep, hover wakes, scroll-up wakes) | proven for home, about (yawn), contact (sleep, wake on hover and scroll up), star-map, projects; others by screenshot | `magic.spec`, `magic-shots/*` |
| Travel: walk/run/fly, root speed matched, fast/reverse scroll, nav jumps, resize/orientation, no teleport, no text overlap | proven (frame step < 140 px, stays in its box at 5 viewports) | `magic.spec` desktop group, `tests/magic-logic.test.ts` |
| Never covers the graph controls/panel; hidden in explore, fullscreen, phone sheet | proven (bbox, explore, fullscreen) | `magic.spec` graph test |
| Interactions: head/nose/body reactions, sneeze cooldown, Pet Frosty | proven (reaction counters) | `magic.spec` keyboard and click tests |
| Mobile simplified | proven | `magic.spec` phones group |
| Reduced motion | proven | `magic.spec` reduced motion, `motion.spec` |
| Fallbacks: no WebGL, GLB 404, slow network, low tier/Save-Data | proven for no WebGL, 404, slow network; low tier and Save-Data by reading (`canUse3D`, tier check) | `magic.spec` fallbacks |
| Contact links act immediately | proven (click not prevented) | `magic.spec` contact test |
| No overflow 320-1920 | proven | `magic.spec` overflow group |
| Lighthouse mobile Perf >= 90, CLS <= 0.1, LCP <= 2.5 s | proven | `magic-performance.md` |
| Desktop FPS, draw calls, heap | measured | `magic-performance.md` |
| Audio | not done (skipped as the brief allowed) | |
| Test hook only in dev or `?debug=magic` | read | `prefs.ts` `debugMagic` |

## Shots

`docs/revamp/reports/magic-shots/`: `desktop-01-intro-idle`, `desktop-02-summoning-01..10` (every 0.5 s),
`desktop-03-landed-hero`, `desktop-04..13-<section>` and `desktop-14-contact-asleep` at 1440x900,
`mobile-04..13-<section>` and `mobile-14-contact-asleep` at 390x844 (34 JPEGs, 1.7 MB). Individual frames, no
composited strip (no image library in the project).

## Deviations

- Phones: no automatic intro (owner decision above); phones pop between sections instead of flying, so a flight
  never crosses the text column.
- Reduced motion: no intro at all (the dragon is already in the hero); moves are crossfades.
- Desktop cross-screen flights pass over text for under 1.6 s while travelling (they never rest over it).
- Leftover summoning sparkles can drift over the hero subtitle for a moment after landing (`desktop-03`).
- Audio not implemented.
- Desktop Lighthouse (no target): 89, from loading the intro models at first visit.

## Seen outside the task (not fixed)

- Leaving graph fullscreen keeps explore mode on and leaves the page scrolled about 640 px further down
  (`src/graph/store.ts` comment says explore stays on by design; the scroll jump was not investigated).
- `dist/` is tracked in git, so every build shows a large diff there.

## Weakest part

The choreography timing under real phones: mobile numbers come from desktop Edge with 4x CPU throttling, not a
device, and the first travel has a single 78-89 ms frame whose cause was not profiled. The dragon models are the
in-progress v3 remodel; clip names and root speeds are checked against `art/manifest/animations.json`, so a v3
export that renames a clip or changes a root speed fails `tests/magic-logic.test.ts`, but a changed pose or
socket (book, sit height) would only show in the shots.

## Cleanup

Scratch specs and scripts deleted. Still running because the Bossku guard blocks `docker stop` for agents (the
user must run these): `docker stop magic-check magic-check2 magic-check3` (all started with `--rm`, so stopping
removes them), then `docker rmi portfolio-magic-check:local portfolio-magic-check:v2`. The local `vite preview`
on 127.0.0.1:4173 (PID 3736 at the time of writing) also still runs: `taskkill /PID 3736 /T /F`. Nothing else
depends on any of them.
