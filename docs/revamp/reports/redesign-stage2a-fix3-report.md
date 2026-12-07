# Stage 2a fix round 3: report

Worker: Claude Fable 5.2 (one model, no helpers, no subagents). Branch `revamp/magic-of-engineering`, base
f79ad03a. Nothing committed, nothing pushed, no new dependency, no GLB touched (`git status --short public/models`
is empty). Date: 2026-12-07.

Scope: the ten findings of the review of round 2, plus one pin test for the Knowledge case that is not a defect.
Stage 2b was not started.

## Pass signal

All of these ran after the last source edit.

| Command | Exit | Summary line |
|---|---|---|
| `npm run lint` | 0 | `eslint .` (no output) |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json --noEmit` (no output) |
| `npm test` | 0 | `Test Files 8 passed (8)`, `Tests 120 passed (120)` |
| `npm run build` | 0 | `prerendered 62 pages, sitemap with 61 urls` |
| `git diff --check -- . ':!dist'` | 0 | no output besides the LF/CRLF notices |
| `npx playwright test` (run 1) | 0 | `145 passed`, `27 skipped` (2.4m) |
| `npx playwright test` (run 2) | 0 | `145 passed`, `27 skipped` (2.4m) |
| `STAGE2A=1 npx playwright test e2e/stage2a-shots.spec.ts --workers=1` | 0 | `10 passed`, `1 skipped` (Lighthouse, needs STAGE2A_LH) (2.7m) |

The 27 skipped are the env-gated specs (nginx, dev, the shot specs). 145 is 11 more than round 2 (134): the new
tests of this round.

Order of events, stated plainly:

1. First full Playwright run of this round: 143 passed, 2 failed. One was the links audit (the new
   `/third-party-notices.txt` link was not in the audit doc yet). The other was an existing phone test that lost a
   race against the page's own smooth scroll (see "Tests changed").
2. After those two fixes: one run with 144 passed and 1 flaky (the sibling phone test, same race), then 145.
3. After the last edit (the same stillness wait in the sibling test) every command in the table ran again. Both
   full runs were 145 passed with no retry.
4. The gated shot spec ran last, on the final build. I opened `owner-390-knowledge.png`, `owner-390-topics.png`,
   `owner-1440-topics.png`, `owner-1440-footer.png`, `owner-390-footer.png` and `desktop-01-intro.png`.

Port 4173 was free before and after every run (Playwright's own `webServer` only). I started no preview server,
no dev server and no container. `docker ps -a` at the end is in "Cleanup" below.

`npm run build` rewrites `dist/`, which is tracked, so `git status` shows 97 `dist/` entries. Stage 2a and fix
rounds 1 and 2 are still uncommitted, so `git diff` cannot separate this round from them. The files of this round
are listed at the end.

## Findings

Red evidence is from a build with the new tests but without the fixes (11 failed, 4 passed at that point). Green
is the final build.

### 1. (P2) An open graph panel keeps the canvas awake

What changed: `src/magic/MagicRig.ts:655` the graph poll remembers which topic it last looked at (`looked`) and
opens one 3 s burst when the open topic changes. Before, it asked for a new burst on every 600 ms poll while a
panel was open.

Proof: `e2e/magic.spec.ts:1814` "1. the graph panel open at 1440: 5 s after the topic opened no frame is asked
for". Green on the final build.

Stated plainly: this test was red on the pre-fix build for the wrong reason (it asserted on `data-settle`, which
stayed `wait`). I corrected the test and it is green, but I did **not** run the corrected test against a build
without the fix. The cause was read in the code (the unconditional `stir` in the poll). Count this as: fix read in
code, green test, no red run of the final test.

### 2. (P2) Graph touch and wheel

What changed:

- `src/graph/GraphScene.tsx:316` `controls.enableZoom = false` (always), `:318` `touch-action: pan-y pinch-zoom`
  (always, no longer switched by explore mode), `:334` a touch pointer never drives OrbitControls.
- `src/graph/GraphScene.tsx:397` `bridge.turn(dx)`: turns the camera about the graph's upright axis.
  `src/graph/bridge.ts:43` the new `turn` entry. `src/graph/GraphView.tsx:126` a moving finger calls
  `bridge.turn` with its sideways travel; a mouse drag is as before.
- `src/graph/KnowledgeGraph.tsx`: `data-lenis-prevent` removed, so the wheel always reaches the page.
- `.bossku/DESIGN.md`: the wheel and touch line updated.
- Keyboard + and - still zoom (not touched).

Proof:

- `e2e/graph.spec.ts:514` "the wheel scrolls the page while a drag on empty space is held, and it never zooms".
  Red before: the stage carried `data-lenis-prevent="true"` during the drag. Note: before the fix the wheel did
  not actually zoom during a held drag (OrbitControls ignores the wheel while a drag is active); the confirmed
  defect was that the page could not scroll.
- `e2e/graph.spec.ts:851` "a finger moving sideways turns the graph; a finger moving up scrolls the page" (CDP
  touch at 390). Red before: azimuth 0.126 before and 0.126 after the swipe.

### 3. (P2) Intro hero marks at 0.5 opacity

What changed: `src/styles.css:1448` the marks waiting around the wizard are smaller (`scale: 0.78`) and no longer
faded; `opacity: 0.5` is gone. `:1461` the cast state brings them to `scale: 1`.

Proof: `e2e/magic.spec.ts:1838` "3. before the cast every logo gathered around the wizard keeps its colour: 0.85
opacity or more, no colour filter". Red before: opacity 0.5. Shot: `desktop-01-intro.png` (logos in full brand
colour).

### 4. (P2) Chat button over a topic tile at rest on phones

What changed: `src/styles.css:723` under 48rem the topic lists keep `padding-inline-end: 4rem`, so no tile sits in
the button's column; `:728` the same for the lists on the right (even sections) from 48rem to 64rem.
`src/sections/Knowledge.tsx:89` the lists carry `topic-list`. Chat behaviour is not changed.

Proof: `e2e/site.spec.ts:505` the chat test now also runs at 390 and 768: tiles hit-tested at the pictured
position, then a scroll sweep of every tile against the round button's box. Red before: 3 tiles under the chat at
390, 8 tiles meet the button in the sweep at 768. Shots: `owner-390-topics.png`, `owner-1440-topics.png`.

Limit, stated plainly: from 640px the widget also shows its hint pill ("Talk with my AI") beside the button until
the chat is opened. The tile checks target the round button, not the pill. At 768 the pill can still pass over a
tile while scrolling. Keeping a lane free for the pill would take about two thirds of the right column at 768, and
hiding or moving the pill is chat behaviour, which the brief says not to change. Not fixed; needs an owner
decision.

### 5. (P2, suspected) Graph physics past 5 s after a node drag on slow frame rates

What changed: `src/graph/GraphScene.tsx:729` `cooldownTime` is 4000 ms for the shipped (precomputed) layout, so the
engine stops by the clock and not by a tick count. The non-precomputed path (perf mode only) keeps 30000.

Proof: `e2e/graph.spec.ts:548` "a node drag at a few frames a second: 5 s after the release the graph asks for no
more frames" (frames held back 110 ms each by a test-only hook). Red before: 10 frames between 5 s and 6.5 s.
So the suspected finding was confirmed.

### 6. (P2) Licence notices

What changed: new `public/third-party-notices.txt` (67 lines: the Lucide 1.88.0 licence text in full, ISC with the
Feather MIT part, and the Simple Icons CC0 note with a trademark line). Referenced from
`art/manifest/provenance.md:196` and `src/content/topicMarks.ts:12`. Footer link "Credits" at
`src/sections/Contact.tsx:84`. The link is documented in `docs/revamp/audit/links-and-contact.md:44`.

Proof: `e2e/site.spec.ts:623` "third-party notices: one served file with the full Lucide (ISC) and Feather (MIT)
notices, linked from the footer as Credits". Red before: 404. Shots: `owner-1440-footer.png`,
`owner-390-footer.png` (the link is clear of the chat button and of "Back to top").

Assumption: the licence text was copied from the Lucide package's own LICENSE file at the version in
`node_modules`. I am not a lawyer; the wording of the Simple Icons trademark line is mine.

### 7. (P2) Codex mark and Fintech / Fiuu

What changed: `src/content/topicMarks.ts:90` Codex shows the Lucide `code` icon; `:85` Fintech / Fiuu shows the
Lucide `credit-card` icon in place of a monogram; icon paths at `:21` and `:23`. `src/content/logos.ts`: the
`openai` mark and its hex are removed (nothing uses it). `art/manifest/provenance.md:134`, `:192`, `:205`, `:209`,
`:227` updated.

Counts now: 35 brand marks + 21 line icons + 4 monograms (Fe, Bo, Bi, Pu) = 60 topics. `logos.ts` holds 38 marks
(shared by the topics, the hero and the contact row; I did not count how many each one uses).

Proof: `tests/content.test.tsx:248` to `:255` (Codex is the `code` icon, payments is `creditCard`, no `openai` in
`LOGOS`). Shot: `owner-1440-topics.png`.

### 8. (P2, suspected) Stale rest ledge, and hidden over the chat

What changed:

- `src/magic/ScrollDirector.ts:167` a ScrollTrigger refresh now emits a `'layout'` event; `src/magic/MagicRig.ts:319`
  wakes the loop on it. Resize, orientation change and hash change wake it too.
- `src/magic/ScrollDirector.ts:489` new `misfit()`: when he has landed but ends under fixed page UI, the spot is
  marked unfit (`:286` `landable()` refuses it) and he looks for another, once. If the second spot fails too he
  stays as he is until the page moves.
- `src/magic/MagicRig.ts:851` calls `misfit()` when he rests but does not fit; `:881` frames keep coming while the
  dragon is still settling (`dragon.settling`). Without this the loop stopped mid-settle out of sight and the
  recheck never ran.

Proof:

- `e2e/magic.spec.ts:1906` "8. a rest that ends under fixed page UI ...: he is not left hidden, he moves clear of
  it". Red before: `false||rest|about hidden`.
- `e2e/magic.spec.ts:1867` "8. the layout changes under his rest ...". This test **passed before the fix too**. I
  could not reproduce the stale ledge. The wake on refresh was added anyway, and the test stays as a guard. Count
  this half as: suspected, not reproduced.

### 9. (P3) Phone graph framing

What changed: new `src/graph/framing.ts` (`fitView` `:31`, `framePortrait` `:87`): for a tall stage it tries a
small set of view directions and keeps the one where the cloud fills the most of the stage, centred on the cloud.
`src/graph/GraphScene.tsx:213` `computeOverview` uses it when the stage is taller than wide (`:223`); wide stages
are framed as before (`:230`). The stage height is unchanged.

Proof: `tests/graph-ui.test.ts:250` (3 unit tests with a real `PerspectiveCamera`) and `e2e/graph.spec.ts:898`
"the cloud is framed for the tall stage: centred, and it fills most of the height". Red before: drawn from 0.30 to
0.74 of the stage height, 0.03 to 0.98 of its width. Shot: `owner-390-knowledge.png`.

### 10. (P3) Decoded model left cached after a resize cancels a pending rig

What changed:

- `src/three/AssetLoader.ts:24` a claim count per URL: every `loadModel()` is one claim (`:64`), every
  `release()` hands one back and the model is freed on the last (`:105`). `heldModels()` (`:95`) lists the holders
  for the debug probe.
- `src/magic/MagicRig.ts:195` `claim()`: loads a set of models and, when the rig was disposed meanwhile or the
  required one failed, releases what arrived. `loadDragon` and `loadWizardOnce` use it.
- Debug probe (only with `?debug=magic`): `src/magic/MagicRig.ts:136`, `src/store/magic.ts:115`,
  `src/magic/MagicHost.tsx:48` expose `memory: { geometries, textures, models }`.

Proof: `e2e/magic.spec.ts:1942` "10. the layer rebuilt in the middle of a load, a flight and the intro: no model
is left behind, and the renderer holds no more than before". Red before: both dragon files stayed cached.

One number needs explaining: after a rebuild during the intro, geometries may be base + 1. That one is three.js's
own geometry shared by every `Sprite` (module level, page lifetime, not ours to dispose). The test allows that one
step and then requires a second Replay + rebuild to add nothing.

## Not a defect: pin test

`e2e/magic.spec.ts:2017` "Knowledge at 1440, the graph filling the screen: no free spot, so he waits at the section
box out of sight, calm, and is back with the next scroll". Passes; behaviour not changed.

## Found on the way

1. **Environment render target leak** (`src/magic/LightingRig.ts:16`, `:33`, `:48`). While proving finding 10,
   textures grew by 2 per narrow to wide cycle: base 17, then 19, 21, 23. A GL trace (temporary spec, deleted)
   showed the survivor was the PMREM render target: only its texture was disposed, which frees nothing. The rig
   now keeps the target and disposes it. After: base 17, narrow 16, wide 17. This is outside the literal words of
   finding 10 but on the path its test measures.
2. **Frames stopped mid-settle out of sight** (`src/magic/MagicRig.ts:881`), described under finding 8.

## Tests changed, and why

No existing assertion was weakened, skipped or deleted.

| File | Change | Why |
|---|---|---|
| `e2e/magic.spec.ts` | `glide`, `middleOf`, `restsInView`, `framesOver` (`:1457` to `:1493`) moved to module scope | Pure move, so the new round 3 tests can use them |
| `e2e/magic.spec.ts` | New `describe('fix round 3')` (`:1810`): 6 tests | Findings 1, 3, 8 (two), 10 and the pin test |
| `e2e/graph.spec.ts` | Helpers `freeNode`, `nodePoint`, `slowFrames`, `cameraProbe`, `cameraPose` (`:88` to `:180`); two existing tests use them | Pure refactor, assertions unchanged |
| `e2e/graph.spec.ts` | 4 new tests (`:514`, `:548`, `:851`, `:898`) | Findings 2 (two), 5, 9 |
| `e2e/graph.spec.ts` | `:757` and `:810` wait for the page to stand still before the wheel input | The phone selection eases with native smooth scroll; the topic lists are taller now (finding 4), the ease is longer, and a wheel event sent during it is dropped. No assertion changed |
| `e2e/site.spec.ts` | Chat test (`:505`) also runs at 390 and 768, with the tile checks | Finding 4 |
| `e2e/site.spec.ts` | New test `:623`; links audit regex (`:172`) also accepts `/third-party-notices.txt` | Finding 6; the audit requires every link to be documented, and it now is |
| `tests/content.test.tsx` | `:248` to `:255`: Codex and payments are icons, no `openai` mark; Codex is the one technology that is not a brand mark | Finding 7 (coordinator decision). The rule "technology means brand mark" still holds for every other topic |
| `tests/graph-ui.test.ts` | New describe `:250`, 3 tests | Finding 9 |

## Not done, and limits

- Finding 4: the hint pill can pass over a tile from 640px (see above). Needs an owner decision.
- Finding 1: the final test has no red run against a pre-fix build.
- Finding 8, stale ledge half: not reproduced; guard only.
- Finding 9: the fit is for the chosen view direction. After a far sideways turn on a phone the cloud's long axis
  can pass the stage edges. Not checked by a test.
- Finding 5: the perf-only path (no precomputed layout) keeps the 30000 ms cap.
- Finding 8: `misfit()` retries once. After a second failure he stays hidden until the page moves.
- Not checked on a real phone or in Safari; all browser checks ran in Edge (desktop, phone viewport, CDP touch).

## Problems seen outside the task (listed, not fixed)

- On phones a wheel or scroll input sent during the selection's smooth scroll is dropped (native smooth scroll
  wins over Lenis). Only tests send input that fast; a visitor is unlikely to notice.
- `live.probe` is not reset when the rig is disposed. It is debug only (`?debug=magic`) and only reads counters.
- `dist/` is tracked, so every build shows up as about 97 changed files.

## Weakest part

Finding 8. The recheck depends on the loop still running when he ends up hidden; I found one way it stopped
(mid-settle) and fixed that, but another early stop would bring the defect back, and the stale-ledge half was
never seen red. What would break it: a new state that sets him invisible without keeping `busy` true. Second
weakest: finding 1, for the missing red run.

## Files of this round

Source: `src/magic/MagicRig.ts`, `src/magic/ScrollDirector.ts`, `src/magic/LightingRig.ts`,
`src/magic/MagicHost.tsx`, `src/store/magic.ts`, `src/three/AssetLoader.ts`, `src/graph/GraphScene.tsx`,
`src/graph/GraphView.tsx`, `src/graph/KnowledgeGraph.tsx`, `src/graph/bridge.ts`, `src/graph/framing.ts` (new),
`src/sections/Knowledge.tsx`, `src/sections/Contact.tsx`, `src/content/topicMarks.ts`, `src/content/logos.ts`,
`src/styles.css`, `public/third-party-notices.txt` (new).

Tests: `e2e/magic.spec.ts`, `e2e/graph.spec.ts`, `e2e/site.spec.ts`, `tests/content.test.tsx`,
`tests/graph-ui.test.ts`.

Docs: `.bossku/DESIGN.md`, `art/manifest/provenance.md`, `docs/revamp/audit/links-and-contact.md`, this report,
and the screenshots in `docs/revamp/redesign/stage2a/` (rewritten by the shot spec).

Build output: `dist/` (rewritten by `npm run build`).

## Cleanup

- Scratch files removed from the session temp folder: the patch scripts, the trace helpers, the run logs and one
  download folder (all small). The temporary GL trace spec (`e2e/tmp-debug.spec.ts`) was deleted before the final
  runs; no `tmp` file is left in `e2e/`.
- Kept: `test-results/.last-run.json` (Playwright's own, git-ignored).
- Port 4173 is free.
- `docker ps -a` at the end: `portfolio-check Up 3 hours (healthy)`, untouched, plus the makanbuddy (6) and binaqi
  (4) containers that were already up. Nothing extra.

Security gate: PASS. Client-side rendering code and tests, one static text file and one same-origin footer link.
No auth, secrets, user input, network call or dependency touched. The two new icon paths are plain SVG path data,
checked by the content unit test. CSP unchanged (no inline style attribute added; `touch-action` is set through
the CSSOM).

Review: FIXED 4 (found in my own review and fixed before the final runs: the framing centred on the wrong depth,
frames stopping mid-settle, the wide-stage `tight` value restored, the render target leak). Not reviewed by
another model family; that is the coordinator's step.

Status: VERIFIED_COMPLETE for findings 2 to 7, 9 and 10 (red then green). Findings 1 and 8 are green with the
limits named above.
