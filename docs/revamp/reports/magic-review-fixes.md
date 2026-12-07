# Magic layer: fixes for the Kimi K3.1 Pro review (2026-12-06)

Task `task_c1759f95d5cc`, dispatch `ctx_a4f7c30d085b`. Same tree as Phase 5. Nothing under `art/**` or `public/models/**`
was touched. Nothing was committed, pushed or deployed.

## How "failed before" was proven

`src/magic/` is untracked (no committed baseline), so red-before was proven in two ways:

1. **Old build.** The new tests ran against the dist built before these edits: 6 failed, 1 passed.
2. **Mutation build.** One build reverted each fix (1-5) to its old behaviour; finding 6 had its own mutation build. Each
   test was run against it and failed on its own point. All mutations were then restored (`grep -rc MUTATION src` is
   empty) and the fixed source was rebuilt.

## Per finding

| # | Finding | Fix | Proven by (e2e/magic.spec.ts) | Red before | Green after |
|---|---|---|---|---|---|
| 1 | Mobile hero clipping | `MagicRig.update`: the dragon's rendered box (posed bones projected each frame) must fit inside the viewport and below the header, or the dragon is not drawn; it fades back in once it fits. `insideStage()` now uses the rendered box, the viewport, the header, the stage feet, and every visible text run on the page. | `phones > the hero dragon is never cut...`; `phones > a smaller dragon pops between the section boxes...` (all 9 sections, Skills and Contact included) | Old build: 10 bad samples, box below the fold. Mutation (edge rule off): 10 bad samples. | ✓ (×3 in the magic run) |
| 1b | Regression found while fixing 1: a hidden dragon got no frames, so the hero `Land` clip never ended and the phone Replay summoning stuck in `summoning` | `busy` also counts a running dragon activity (`dragon.machine.current !== null`), so finite activities finish while hidden | `phones > first visit: ... Replay plays the intro, which fits` | 3/3 failed (`summoning`, expected `live`) | ✓ ×3 |
| 2 | Intro focus trap | `IntroOverlay`: Tab and Shift+Tab cycle between the enabled dialog buttons (Skip, wizard); `aria-modal="true"`; focus return kept | `first visit > keyboard focus stays in the intro` (6 Tab, 4 Shift+Tab, Escape returns focus to `#main`). The empty-focus assertion was removed. | Old build: focus left the dialog. Mutation: sequence differs by 4 | ✓ |
| 3 | Runtime reduced motion | `MagicScene` subscribes to the `prefers-reduced-motion` media query; `rig.setReduced()` updates effects density, the dragon, the wizard and the director (an in-flight travel is placed at its target), and skips an open intro | `review fixes > reduced motion turned on after load...` (both directions) | Old build and mutation: TakeOff 1, expected 0 | ✓ |
| 4 | Replay dead under reduced motion | `Contact`: Replay is offered only when the layer is ready and motion is allowed (`useReducedMotion()`, live); otherwise it is disabled, hidden from assistive tech and invisible, and keeps its space | `review fixes > Replay is withdrawn under reduced motion...` | Old build and mutation: count 1, expected 0 | ✓ |
| 5 | Replay enabled after context loss | `MagicHost`: `setMagicReady(false)` when the canvas is unavailable or errored or the phase is fallback; `rig.dispose()` also withdraws it | `review fixes > a lost WebGL context: static fallback, Replay withdrawn...` | Old build and mutation (both guards off): count 1 | ✓ |
| 6 | Disposal | `MagicRig.dispose`: kills the summoning timeline and the graph-hide, effects and portal tweens; clears the tracked landing, breath and sneeze timeouts; releases the wizard (its book clone shares resources), then the dragon, then the dragon and spellbook models (geometry, materials, textures via `release()`). `DragonCharacter.dispose` clears the smile timer. `skip()` clears timers and the independent effect tweens. | Same lost-context test: buffers and textures freed **by the layer's own `dispose()` calls**. `e2e/helpers.ts` counts only frees that pass through `EventDispatcher.dispatchEvent`, so the renderer's own teardown is excluded. Also `review fixes > Skip clears the summoning's timers...` | Mutation (no model release): 4 buffers freed, needs ≥26 of 29 live | ✓ ×3; measured 32 of 33 buffers and 6-7 textures (2 under mutation) |

Test gaps from the review:
- `insideStage()` now uses the rendered dragon box and its intersection with text and the viewport.
- The focus assertion no longer accepts an empty element.

**Not red-before (reported as regression guards):**
- `Skip clears the summoning's timers` passed on the old build, because the old timers were harmless after Skip.
- The phone sections test passed under the mutation build. Its old-build failure at Skills was a false positive of the
  new text check: text inside the closed Unijaya `<details>` still reports layout rects. The check now uses
  `checkVisibility()`.

## Commands (final source, 2026-12-06)

| Command | Exit | Result |
|---|---|---|
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | clean |
| `npx vitest run` | 0 | 8 files, 111 tests passed |
| `npm run build` | 0 | 62 pages prerendered |
| `npx playwright test` (Edge) | 0 | 77 passed, 16 skipped (env-gated: dev, shots, nginx) |
| `npx playwright test e2e/magic.spec.ts --repeat-each=3` | 0 | 96 passed, 0 flaky |
| `docker build -f deploy/Dockerfile.git -t portfolio-magic-check:v3 .` | 0 | built (one existing warning: `ENV OLLAMA_API_KEY=""`, line 26, not from this task) |
| `NGINX_BASE_URL=http://127.0.0.1:18098 npx playwright test e2e/nginx.spec.ts` | 0 | 9 passed (container `magic-check4`) |
| Lighthouse 13.7.0 mobile ×3 (Edge, headless) on the container | 0 ×3 | Perf 100 / 100 / 100; A11y, BP, SEO 100; LCP 0.9 s; TBT 70 / 30 / 70 ms; CLS 0.017 |

Mobile shots were refreshed in `magic-shots/mobile-04..14-*.jpg` (390x844 at DPR 2). Checked by eye: on Skills and
Contact the dragon sits whole in the top padding, below the header and clear of all text.

## Self-review fixes (after worker_done)

My own rigorous review of the diff found two more gaps. Both are fixed, and each test failed before its fix:

- **Late wizard.** If the intro closed while the wizard model was still loading (Skip, the slow-network timeout,
  reduced motion), the wizard arrived visible and was drawn on the live page. Now `loadWizard` keeps it hidden until
  `showIntro`, and releases it when the intro is no longer open. `MagicScene` no longer plays a second landing after
  such a Skip.
  - Test: `review fixes > Skip while the wizard still loads...` (wizard visible: true → false).
- **Reduced motion during the intro's loading state.** It left the intro open. `setReduced` now skips whenever the
  intro is open.
  - Test: `review fixes > reduced motion turned on while the intro loads...` (dialog count 1 → 0).

Rerun on the final source:

| Check | Exit | Result |
|---|---|---|
| lint, typecheck | 0 | clean |
| vitest | 0 | 111 passed |
| build | 0 | OK |
| Playwright full | 0 | 79 passed, 16 skipped |
| magic ×3 | 0 | 102 passed |
| `docker build ... -t portfolio-magic-check:v4` | 0 | built, not started |

Not rerun after these fixes: the nginx spec and Lighthouse. They ran on the image from before them. The fixes touch
only the lazy `MagicScene` chunk, not the server config or the first-paint path.

## Weakest part

- **Phone hero landing.** On a 390x844 phone the hero stage starts below the fold. After the first touch, the dragon
  lands there hidden and appears only once the visitor scrolls the whole box into view. That is what "never cut" asks
  for, but nobody sees the landing at the top of the page. If the owner wants it seen, the compact hero stage has to
  move up (a layout change, not done here).
- **Disposal is proven by counting GL calls** under `dispatchEvent`. This relies on three.js routing
  `geometry.dispose()` and `texture.dispose()` through its event dispatcher, which is true for r187. A three.js upgrade
  that changed this would make the test fail loudly, not pass silently.

## Containers left running

The Bossku guard blocks `docker stop`, so these are for the owner to stop:
- this task: `magic-check4` (`portfolio-magic-check:v3`, port 18098);
- the Phase 5 task: `magic-check`, `magic-check2`, `magic-check3`;
- the vite preview that Playwright reuses: PID 3736 on 127.0.0.1:4173 (end it in Task Manager, or with the Windows
  process-kill command for that PID, in the owner's own terminal).

```
docker stop magic-check4 magic-check3 magic-check2 magic-check
docker image rm portfolio-magic-check:v4 portfolio-magic-check:v3 portfolio-magic-check:v2 portfolio-magic-check:local
```

`magic-check4` was started with `--rm`, so stopping it also removes it. Check the older three with `docker ps -a` after stopping.

---

# Round 2: GPT-6.2 Sol re-review fixes (task_26fae9dbb568, 2026-12-06)

Fallback reviewer: Kimi was down on the Ollama limit. Same tree. Nothing under `art/**` or `public/models/**` was
touched. Playwright ran against my own preview (`vite preview --port 4199 --bypass-lock`, `PREVIEW_URL`); it still runs (PID 24440, see the end of this section).

**Red before.** The tests were written first, with test-only counters (`window.__magic` particles,
`wizard.instances`, `dragon.meshBox`). They ran against a build without the fixes, and each failed on the reviewer's
symptom. The fade half of A was also run against a mutation (`modal` forced on).

| # | Finding | Fix | Test (e2e/magic.spec.ts) | Red before | Green after |
|---|---|---|---|---|---|
| A | Intro modal teardown | `IntroOverlay`: while modal, every other child of the app root is inert (a MutationObserver covers late mounts). New store flag `introLeaving`: at the start of the fade the dialog drops `aria-modal`, becomes inert, stops trapping Tab and returns focus to the page, all in one commit. The inert effect is declared before the focus effects, so on close the page is released before focus goes back to it. | `review round 2 > A. the intro is modal exactly while it is open...`: Edge AX tree over CDP plus DOM state in the fade's first frame; `first visit > keyboard focus stays in the intro` (focus back on `#main`) | AX tree exposed "View projects" while modal; mutation: at the fade `aria-modal` was "true", the dialog not inert, `main` inert; full run: focus went to the body | ✓ ×3 |
| B | Particle pools when motion starts reduced | `MagicEffects` pools always allocate at the tier budget; `enabled` gates emission (reduced motion sets it off and on) | `B. motion that starts reduced: particles come back...` | 0 particles after reduced motion was turned off | ✓ ×3 |
| C | Bone texture leak on Replay and Skip | `disposeObject` also disposes each skeleton once (`disposeSkeletons`); `releaseWizard` disposes the wizard's own book clone's skeleton (its geometry and materials are shared and stay) | `C. Replay then Skip, three times: every wizard bone texture is freed` (counts RGBA32F bone textures) | 9 made, 0 freed | ✓ ×3 |
| D | Gate used a padded bone estimate; tests sampled only settled stages | `DragonCharacter.bounds` projects precomputed hull vertices: per bone region, the extreme vertex along 26 directions, a few hundred of ~20k, with a 2% margin. During the fade the smaller pose is measured again and a frame that does not fit is not drawn. Fixed UI marked `[data-magic-avoid]` (the chat widget) is a no-draw zone like the header. | `D. every frame of every move, with the exact mesh box` at 390x844 and 1440x900: every rAF during smooth scrolls through all sections, checked against the exact mesh box (every skinned vertex, debug only) | Exact sampler on the old estimate: mesh outside the estimate in 2938/3169 desktop frames (up to 94 px), header frames at rest; with the hull but no fade re-measure: 24 edge frames; full run: one resting frame over the chat label | ✓ (D ×4 at 4 workers, magic ×3) |
| E | Skip, then Replay during the wizard load | `loadWizard` is single-flight: a call while a load is in flight shares it, so only one load adopts the cached scene | `E. Skip, then Replay while the first wizard load is still in flight: exactly one wizard` | 2 wizard instances | ✓ ×3 |

**Owner rule for finding D (2026-12-06, option 1):** keep the approved flights. "Never over text" applies at rest. In
motion the dragon must still never cross the viewport edge or the header. The D test asserts exactly that: edge,
header and placement box in every frame, and text only at rest. At rest means not travelling and the page not
scrolling since the last frame. Frames over text while moving are recorded as an annotation, not asserted. On desktop
the walk from home to About crosses body text for about 270 of ~1970 moving frames; phones show none.

## Commands (final source)

| Command | Exit | Result |
|---|---|---|
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | clean |
| `npx vitest run` | 0 | 111 passed |
| `npm run build` | 0 | 62 pages prerendered |
| `PREVIEW_URL=http://127.0.0.1:4199 npx playwright test` (Edge) | 0 | 85 passed, 16 skipped (env-gated) |
| `PREVIEW_URL=... npx playwright test e2e/magic.spec.ts --repeat-each=3` | 0 | 120 passed |
| `docker build -f deploy/Dockerfile.git -t portfolio-magic-check:v5 .` | 0 | built |
| `NGINX_BASE_URL=http://127.0.0.1:18099 npx playwright test e2e/nginx.spec.ts` | 0 | 9 passed (container `magic-check5`) |
| Lighthouse 13.7.0 mobile ×3 on `magic-check5` | 0 ×3 | Perf 100 / 100 / 100; A11y, BP, SEO 100; LCP 0.9 s; TBT 50 / 50 / 40 ms; CLS 0.017 |

## Weakest part (round 2)

- **One-frame scroll lag.** The canvas places the dragon in its own requestAnimationFrame, and Lenis scrolls in the
  GSAP ticker's frame. When Lenis runs second, the painted dragon is one frame of scroll behind the page. Under heavy
  load this showed as a resting dragon brushing a heading for a frame mid-scroll; that is why the D test counts text
  only when the page is still. Driving the canvas from the GSAP ticker after Lenis would remove the lag, but it
  changes the shared persistent canvas, so it was not done here.
- **The hull is an approximation.** The exact-mesh test bounds it, and the 2% margin covers the residue at both
  sizes. A new pose that stretches a region non-rigidly could exceed it; the D test would catch that.

## Still running (for the owner to stop)

`magic-check5` (`portfolio-magic-check:v5`, port 18099, started with `--rm`) joins the list above. Also remove the
image `portfolio-magic-check:v5`. My vite preview's shell was stopped, but its node process (PID 24440) still
listens on 127.0.0.1:4199; end it in Task Manager.
