# Phone intro, logos on the cast, smooth animation pass (2026-12-07/08)

Branch `fix/mobile-intro-smooth` (from origin/main). Builder: Claude Opus 5.5 (`claude-opus-5-5`), taking over from
Fable 5.2 (weekly limit), which had only left `e2e/smooth.spec.ts`. No other model answered in this task.
Not pushed, not merged, not deployed; the `portfolio-check` container was not run or swapped.

## Owner requests covered

1. Phones: the wizard waits centred, big, with "Click to begin the magic." under him and Skip top right. On the tap
   he first **casts the spell where he stands** (staff up, charge, stars and the logos burst out of the orb; owner
   follow-up in chat: "the wizard should do a spell in the wand, then baru lompat"), **then jumps** (crouch, stretched
   take-off, arc, squashed landing) down to his phone-hero place; the white layer starts to leave as he lands, so
   the hero name appears at the top; then Frosty rises and flies to the label. End state = the normal phone hero.
2. Phones and tablets get the intro on every fresh load and refresh, same rule as desktop. Back/Forward, a hash deep
   link (not #home/#main), reduced motion, Save-Data, low tier and no WebGL still skip it.
3. Owner add-on (coordinator mail): no hero logos/stars on the intro before the click, desktop and phone; they burst
   out of the staff's orb on the cast and fly to their hero places.
4. Smoothness: measured, two real causes found and fixed (both shader first-use stalls), rest reported below.

## What changed, file by file

- `src/magic/MagicHost.tsx`: `opensWithIntro()` no longer excludes `isCompact()`/`isCoarsePointer()`. The effect
  asks `opensWithIntro()` first (any screen); loads without the intro keep the old split (desktop starts the layer,
  phones wait for the first scroll/touch/key). Header comment updated. `entry-client.tsx` unchanged: it already
  follows `opensWithIntro()`, so phone refreshes now start at the top too (e2e proves it).
- `src/magic/choreography.ts`: `introJump()` (pure maths: offset, scale up to 1.35, arc height, label place) and
  `JUMP_MS` 900 / `JUMP_LAND_MS` 666.
- `src/magic/IntroOverlay.tsx`: on < 64rem the cast copy stays on the hero place (lift 0) and the wizard button gets
  `--jx/--jy/--js/--jh` (CSSOM `setProperty`, CSP-safe); the label gets `--hint-x/--hint-y`. The dialog gets
  `is-jumping` from the store. On the cast, a store subscription writes each logo's way from the orb (`--ox/--oy`)
  before React draws the cast class.
- `src/magic/MagicRig.ts`:
  - phones: the staff sequence runs where he waits; after `CastSpell` it sets `introJump`, then `introLeaving` at
    `JUMP_LAND_MS`, then Frosty's rise at `JUMP_MS`. Desktop sequence unchanged.
  - the wizard's width follows his box's aspect (squash and stretch reach the 3D model; clamped 0.7 to 1.4).
  - the orb's screen point goes to `live.wizard.orb` before the cast flag.
  - `warm()`: compiles the characters for their pass and the effects for theirs (screen, FX layer), then
    `drawOnce()`: one draw of every character mesh where nobody sees it (16 px target with the die-cut pass; one
    scissored, cleared canvas pixel without it).
- `src/store/magic.ts`: `introJump` flag (reset with the intro); `live.wizard.orb`.
- `src/styles.css`: phone layout + `magic-jump` keyframes (transform only), label under him, label hidden during
  the summoning; logos `opacity: 0` before the cast and the `magic-burst` animation on it; every `.magic-wizard`
  rule scoped to `.magic-cast .magic-wizard` (see "found" below).
- `tests/magic-logic.test.ts`: 3 unit tests for `introJump`.
- `e2e/magic.spec.ts`: old-rule tests rewritten to the new rule, no coverage removed:
  - "a phone at 390 gets no automatic intro" became phone 390 **and** touch tablet 768: intro on load and on a
    refresh down the page (at the top), none after Back, none on `/#about`.
  - the refresh-keeps-scroll loop drops the plain phone and adds "a phone at 390 with reduced motion".
  - phones: new "a fresh load: centred, no logos, label under, Skip top right; the tap: the spell there, then the
    jump to the hero place" (centre within 8 %, spell before jump, arc, landed within 4 px, no move when the layer
    leaves, live wizard in the slot).
  - phones: the old "first visit: nothing 3D until the first touch" became the deep-link test (`/#about`: no intro,
    layer starts, Replay intro centred and whole). Why: a deep link's own jump to its section fires a scroll
    event, so the layer starts there with no touch (true on main too; the old test only covered the top-of-page
    load, which now shows the intro).
  - desktop intro tests: no logos before the click; after the click every logo has a `--ox` from the orb and they
    become visible.
  - "fix round 3 / 3." (logos keep 0.85 opacity **before** the cast) reversed by the owner's add-on: now none before,
    and the 0.85 floor, brand fill and blur-only filter are checked once they have flown out.
  - "the dragon lands in the hero; Replay…": the still-image fade check now polls. It failed 3/3 **on plain main**
    too (read 0.01 mid-fade), see "found".
- `e2e/site.spec.ts`: the 390 tab-order test uses reduced motion like the 1440 one (phones now have the intro).
- `e2e/smooth.spec.ts` (from Fable, kept as is): headed-only frame recorder (rAF gaps + Long Animation Frames).
- `e2e/mobile-intro-shots.spec.ts` (new, `SHOTS=1`, headed): the screenshots and box numbers below, with asserts.

## Commands and results (final code)

| Command | Result |
|---|---|
| `npm run lint` | exit 0, no output |
| `npm run typecheck` | exit 0 |
| `npx vitest run` | 10 files, **152 passed** |
| `npx playwright test e2e/magic.spec.ts e2e/motion.spec.ts e2e/potions.spec.ts e2e/sound.spec.ts e2e/a11y.spec.ts e2e/site.spec.ts` | final run: **224 passed (3.4m)**, exit 0. The run before it (same code but the viewport restore in `drawOnce`) had 1 failure: "round 6 / at 2 frames a second a tap on him… calm within 5 s" (last frame 7401 ms after the tap); alone with `--repeat-each=3` it went fail, pass, pass, and it passed in the three full runs before. A desktop timing test at a throttled 2 fps: **flaky under load**, cause not proven. |
| `npx playwright test e2e/csp.spec.ts` (local preview, not the container) | 3 passed |
| `SHOTS=1 npx playwright test e2e/mobile-intro-shots.spec.ts --workers=1` (headed Edge) | 7 passed |
| `SMOOTH=after npx playwright test e2e/smooth.spec.ts --workers=1` (headed Edge) | 2 passed, tables below |
| `docker build -f deploy/Dockerfile.git -t portfolio-check:latest .` | exit 0; inside: lint, typecheck, vitest 150 passed + 2 skipped, build, "prerendered 62 pages" |

Not run by me (coordinator): `e2e/nginx.spec.ts` and `e2e/csp.spec.ts` against the container.

## Done-when

1. **Phone intro centred: proven** (headed Edge, `mobile-intro-shots`, also asserted headless in `magic.spec`).
   Wizard box centre offset from the viewport centre: 390x844 x 0 % / y -3.0 %; 360x780 x 0.1 % / y -3.3 %;
   430x932 x 0 % / y -2.8 % (limit 8 %). Wizard 230x421 at 390 (hero size 170x312). Label under him, inside the
   screen (390: x 103-287, y 616-663); Skip at x 260-374, y 18. Shots: `phone-390-intro.png`, `phone-360-intro.png`,
   `phone-430-intro.png`, dark `phone-390-intro-dark.png` (checked by eye: white rim, light label, readable).
2. **Spell, then jump, ends on the hero place: proven.** Frames: `phone-390-spell.png` (staff glowing, stars and logos
   out of the orb, still centred), then `phone-390-jump-1..8.png` at 30, 117, 230, 391, 569, 713, 867, 1160 ms after
   the jump starts. Box path (top px): 186 start, 228 crouch, 136 top of the arc (50 px above the start), 473 squashed
   landing at 666 ms, 432 settled by ~900 ms. End-of-jump box 16,432 170x312 = hero slot 16,432 170x312 (0 px);
   after the layer left the slot is still 16,432 (no layout jump); live 3D wizard box 16,432 170x312; hero title at
   y 99. End state `phone-390-end.png` (normal phone hero, Frosty on the label).
3. **Phone rule: proven by e2e**: phone 390 and tablet 768 show the intro on load and refresh (at the top), none on
   Back and on `/#about`; phone with reduced motion and desktop no-WebGL / reduced motion keep no intro and the
   browser's scroll restoration.
4. **Desktop intro unchanged in layout: proven by screenshot + boxes**: `desktop-before.png` (main) vs
   `desktop-after.png`: wizard and label in the same places (wizard button 595,426 250x458; label 857,610). The one
   visible difference is the owner's add-on: no logos before the click.
5. **Smoothness: measured, partly met** (tables below).
6. **Pass signal: green** (table above).
7. **Deliverables**: screenshots in `docs/revamp/redesign/mobile-intro/`; this report.
8. **Owner add-on, no logos before the click: proven**. Headless e2e: every `[data-hero-word]` in the intro layer has
   opacity 0 before the click (desktop and phone 390). Headed: `desktop-after.png` and `phone-390-intro.png` show
   none. Frame strip `desktop-burst-1..6.png` at 50, 227, 393, 621, 917, 1518 ms after the cast (5, then 15 visible,
   flying out of the orb and growing to full size); phone `phone-390-burst.png`. The burst ease is gentler than
   expo (with expo they had landed before the eye found them).

## Smoothness: before / after

Headed Edge on this PC (180 Hz monitor, so 5.6 ms is one frame). Frames from the second second of each scenario
(first-second rows include it). Phone = 390x844, touch, DPR 3, CPU x4 (emulated, no real phone checked).
"before" = main (on main the phone has no intro, so its summoning row is the Replay intro).

Desktop 1440x900:

| Scenario | p50 before / after | p95 before / after | max before / after | frames > 50 ms before / after |
|---|---|---|---|---|
| intro at rest | 5.6 / 5.6 | 5.6 / 5.6 | 6.0 / 5.7 | 0 / 0 |
| summoning | 5.6 / 5.6 | 5.6 / 5.6 | **105.6 / 16.6** | **1 / 0** |
| graph settling | 5.6 / 5.6 | 5.6 / 5.6 | 11.2 / 11.2 | 0 / 0 |
| scroll top to end | 5.6 / 5.6 | 11.1 / 5.7 | 77.9 / 72.3 | 2 / 1 |
| two potions | 5.6 / 5.6 | 5.6 / 5.6 | 11.2 / 5.7 | 0 / 0 |

Phone (CPU x4):

| Scenario | p50 before / after | p95 before / after | max before / after | frames > 50 ms before / after |
|---|---|---|---|---|
| intro at rest | 5.6 / 5.6 | 5.6 / 5.6 | 16.7 / 11.2 | 0 / 0 |
| summoning (after: spell + jump) | 11.1 / 5.6 | 16.7 / 11.2 | 111.1 / 88.9 | 2 / 2 |
| graph settling | 11.1 / 11.1 | 16.7 / 16.7 | 44.4 / 33.3 | 0 / 0 |
| scroll top to end | 11.1 / 11.1 | 16.6 / 16.6 | 38.9 / 33.4 | 0 / 0 |
| two potions | 11.1 / 11.1 | 22.2 / 22.2 | 50.1 / 61.1 | 1 / 2 |

Targets: desktop p95 <= 20 ms **met** everywhere; desktop "no frame > 50 ms" **met except one frame in the scroll**;
phone p95 <= 34 ms **met** everywhere. Phone potions max moved 50.1 to 61.1 (55.6 in another after-run): the potion
code was not touched and the long frame is script in the main chunk (`_h`, 24 ms of it); I read it as run-to-run
noise at x4 but did **not verify** that.

What was found and fixed (traces with `GetProgramiv` waiting on the GPU process):
- `warm()` compiled the effects for the wrong target, and some drivers (ANGLE on Direct3D) only finish a program at
  its first real draw. Frosty's first draw at the summoning's rise stalled 60-110 ms on desktop and 65 ms on the
  phone. Now compiled per pass, then drawn once unseen (`drawOnce`). Desktop summoning max 105.6 to 16.6 ms.

What is left, with the cause:
- Desktop scroll: one frame of 56-72 ms around y 7886 (Projects) per run. Trace: no long main-thread task; one
  GPU raster flush of 95 ms (`RasterDecoderImpl::DoEndRaster`), i.e. rasterizing page content, not WebGL, not
  script. The images there are small (1280x800 WebP, <= 86 KB). Cause **not found**.
- The knowledge graph's first draw makes 3 new programs (~70 ms frame) when it first nears the screen in a real
  scroll (y ~4300; the smooth spec hides it because its graph scenario runs first). Not fixed: the graph's
  programs are built by r3f-forcegraph on mount; warming them is a separate change.
- Phone summoning: two ~90 ms frames (x4), both whole-page style recalcs (~1300-1550 elements): one when the modal
  releases the page (`inert` off + `magic-intro-leaving`, forced by `focusPage()`'s `focus()`), one when the
  overlay closes (`magic-intro` off, forced by the rig's `wizardRect()` read). Deferring them only moves the same
  work into the next frame. About 10 ms each without throttling. Not fixed.

## Found outside the task

- **Fixed (the change needed it):** `.magic-wizard { cursor: pointer; display: block; ... }` also matched `<html>`,
  which carries the class `magic-wizard` (MagicHost) while the 3D wizard is shown; `cursor` is inherited, so on main
  the page most likely shows a pointer everywhere that sets no cursor of its own (read from the matched-rule
  listing for `<html>`; not checked by hovering). My new `.magic-wizard { transform }` hit `<html>` the same way: identity
  transform on the root made it the containing block for fixed elements, so the "fixed" canvas became the page's
  height (390x20623) and the page scrolled 93 px at the end of the jump. All `.magic-wizard` rules are now scoped
  to `.magic-cast .magic-wizard`. Evidence: the computed-rule listing for `<html>` (cursor rule matched) before the
  fix; the canvas wrapper back to the viewport height and slot y 432 before and after the layer leaves.
- **Test only:** the "Replay the magic" test read the still image's opacity once; it failed 3/3 on main as well
  (0.01-0.02, mid-fade). Now polls. Side note from tracing it: right after the page goes live in headless there is a
  ~250 ms main-thread stall before the fade starts, on main and on this branch alike. Not investigated.
- Phones that open with the intro now probe WebGL, download three.js and the models at load (the intro needs the
  wizard). The 2026-12-06 note said this cost Lighthouse mobile (69-74 with 3D at load). Owner decision, not measured
  here; worth a Lighthouse run after deploy.
- `dist/` is tracked in git (earlier rounds committed it). Rebuilt and committed separately.

## Assumptions

- "Tablets too": a touch tablet below 64rem (768 tested) gets the phone layout and jump; a touch screen of 64rem
  or wider gets the desktop layout (the layout follows width, as the hero does).
- Phone loads **without** the intro (deep link, Back/Forward) keep waiting for the first scroll/touch/key before
  3D (the old phone rule for those loads). In practice a deep link scrolls by itself, so the layer starts there.
- The label disappears as the spell starts on phones; the hero's own label is revealed underneath when the white
  layer leaves (Frosty lands on it).

## Weakest part

The jump depends on `introJump()`'s measured boxes matching the hero at the moment of the click. If the hero's
layout changes after the intro has measured it (late font swap after `document.fonts.ready`, a resize, a visual
viewport change from the browser bar), the landing box and the hero slot can disagree for a moment and the wizard
would snap by that amount when the layer closes. The e2e and shots cover 360, 390, 430 and 768 widths in emulation
only; no real phone, real iOS Safari or real Android Chrome was checked, and the frame numbers on a phone come
from CPU emulation, not a phone GPU.

Security gate: PASS (front-end only: no new inputs, endpoints, dependencies or secrets; CSP kept: styles via
CSSOM only, `e2e/csp.spec.ts` 3 passed locally).

## Fix round 1 (2026-12-08): the GPT-6.2 Sol review

Builder: Claude Opus 5.5 (`claude-opus-5-5`). No other model answered in this round. Not pushed, merged or deployed;
the `portfolio-check` container was not run or swapped (image rebuilt only).

### What changed, file by file

- `src/styles.css`: as the layer leaves, only its white goes (`background-color` to transparent, not the layer's
  `opacity`), so the copy of the logos keeps flying and stays where it lands. The hero's own logos and stars are
  `visibility: hidden` while `html.magic-intro` is set, and appear in the same boxes in the frame the layer closes.
- `src/magic/MagicHost.tsx`: the page-class effect (`magic-intro`, `magic-intro-leaving`) is a layout effect, so the
  class goes in the same commit as the layer (no frame with neither copy). New `pageshow` listener.
- `src/magic/IntroOverlay.tsx`: `closeIntroOnRestore()`: on `pageshow` with `persisted` and the intro open, the same
  path as Skip (releases inert, scroll lock and focus). `measure()` passes the label's drawn height (tilt included)
  to `introJump`.
- `src/magic/choreography.ts`: `introJump` no longer floors the scale at 1. It still prefers 1 to 1.35 where there
  is room, but the group (wizard, 14 px gap, label) is capped to fit inside 16 px margins (`room`), floor 0.2.
  Optional `hintH` argument (default 38).
- `tests/magic-logic.test.ts`: 4 cases (844x360, 667x375, 390x844, 360x780, hero boxes measured in Edge) and a unit
  test for `closeIntroOnRestore`.
- `e2e/helpers.ts`: `watchGhosts` / `readGhosts`: every frame from the tap until 20 frames after the layer closes,
  pairs the layer's copy of each `[data-hero-word]` with the hero's own (same list, same order). Seen = opacity
  over every ancestor, display and visibility; the hero's own also times what the white layer still covers. Both
  > 0.05 and > 3 px apart = a ghost. After the burst, a key seen in neither copy = "gone".
- `e2e/magic.spec.ts`, new "fix round 1" tests: (1) desktop 1440x900 and phone 390x844, no ghost, no gone, the
  leave and the close sampled; (2) phone turned to 844x390 before the tap: wizard and label inside 16 px margins,
  the 3D wizard follows, ends clean; (2) turned to 844x390 mid-jump: ends clean, live wizard on the new hero slot;
  (3) a **real** back/forward cache restore (its own Edge without Playwright's `--disable-back-forward-cache`):
  left mid-summoning, put back (`pageshow` persisted = `[false, true]`): closed, nothing inert, no scroll lock,
  focus on the page, the page scrolls. "Ends clean" = no dialog, no `magic-intro*` class, no `[inert]`, `<html>`
  not `overflow: hidden`, focus outside the layer.
- `e2e/mobile-intro-shots.spec.ts`: desktop strip 8 frames (to 2.2 s, through the leave), phone strip 7 frames
  `phone-390-burst-1..7.png` (spell, jump, leave; replaces `phone-390-burst.png`), both with the ghost check;
  new `phone-844x390-intro.png`.
- `e2e/smooth.spec.ts`: a second test per screen: cold load to the intro at rest, then Skip and the first untouched
  scroll (graph not visited). Shared `scrollToEnd` and `report` (prints every frame over 50 ms with its scroll y).

### Items

1. **Ghost logos: fixed, proven.** Red on the old CSS (rebuilt, same test): desktop 538 ghost samples (e.g.
   "+1487ms laravel (0.93 / 0.07, 63 px)"); phone 0 (there the burst is over before the layer leaves). Green:
   headless desktop 582 frames (311 leaving, 21 closed) and phone 896 frames (430 leaving), 0 ghosts, 0 gone, 15 / 3
   hero logos up after the close. Headed (GPU) shots run: desktop 590 frames, phone 879 frames, 0 / 0. Frames
   `desktop-burst-1..8.png` at 51, 214, 392, 615, 916, 1216, 1514, 2219 ms after the cast (from 615 ms the layer is
   leaving; 15 logos seen, each once, checked by eye on 4 and 6) and `phone-390-burst-1..7.png` at 68, 267, 612,
   1009, 1506, 2110, 2810 ms (jump from 1009, leaving from 2110).
2. **Phone landscape: fixed, proven.** Unit tests red on the old code (844x360 and 667x375 failed), green now. Edge
   844x390: wizard 341,16 162x297, label 330,322 184x47 (bottom 369 <= 374). The first e2e run caught that the
   label is ~47 px tall as drawn (tilted), not 38: `measure()` now passes the real height. Rotation mid-jump: ends
   clean, live wizard within 6 px of the new slot. How: the layer already re-measured on `resize`; with the scale
   cap that is enough (no skip needed). Note: sideways, the hero slot is below the fold (y 410 of 390), so the jump
   lands him off screen and the page shows the hero's name; that is the hero's own landscape layout, not changed.
3. **BFCache: fixed, proven on a real restore in Edge.** Red (same restore, the page's `pageshow` listener blocked):
   `introOpen: true`, `<html class="magic-intro ...">` (scroll lock left on). Green: closed, clean. Not checked on
   Safari or Firefox.
4. **Smoothness evidence: added.** Headed Edge, `SMOOTH=round1`, same machine and method as the table above.

Same scenarios, this code (p50 / p95 / max / frames > 50 ms):

| Scenario | desktop | phone (CPU x4) |
|---|---|---|
| intro at rest | 5.6 / 5.6 / 5.7 / 0 | 5.6 / 5.6 / 11.1 / 0 |
| summoning | 5.6 / 5.6 / 16.5 / 0 | 5.6 / 11.2 / 61.2 / 2 |
| graph settling | 5.6 / 5.6 / 11.1 / 0 | 11.1 / 16.7 / 33.3 / 0 |
| scroll top to end (after the graph) | 5.6 / 5.7 / **83.4 / 2** | 11.1 / 16.6 / 33.3 / 0 |
| two potions | 5.6 / 5.6 / 11.1 / 0 | 11.1 / 22.2 / **50.1 / 1** |

New, nothing warmed (first second included):

| Scenario | desktop | phone (CPU x4) |
|---|---|---|
| cold load to the intro at rest (3 s after it is ready) | 5.6 / 5.7 / 150.1 / 3, ready at 1373 ms | 5.6 / 11.1 / 311.2 / 16, ready at 2576 ms |
| first untouched scroll, top to end | 5.6 / 5.7 / 16.7 / 0 | 11.1 / 11.2 / 33.4 / 0 |

What the numbers say:
- Cold load: every long frame comes **before** the wizard is ready to tap (desktop last at +712 ms, ready 1373;
  phone last at +2263 ms, ready 2576). They are the load itself: first paint (330 ms style/layout/paint on the
  phone), the main chunk, the 3D chunk's `import.then` (224 ms, 83 ms layout), `PersistentCanvas`, the model
  decode (`registry` `Response.arrayBuffer.then`). The visitor sees the static "Preparing the magic…" layer then.
  Once he waits, 0 frames over 50 ms. Not fixed: it is the cost of loading 3D at load on a phone (the owner's
  phone-intro decision); cutting it means a smaller model or deferring work, a separate change.
- First untouched scroll: no frame over 16.7 ms on desktop, 33.4 ms on the phone. The "graph first draw ~70 ms"
  from the first report did **not** show up in this run; whether the graph's 3D actually mounted during the fast
  scroll was **not verified**.
- Desktop frame at Projects (y 7883): 83 ms this run (72 last time), plus 56 ms at y 5610. It appears only in the
  scroll that follows the graph scenario, never in the first untouched scroll (one run each). Long Animation Frame:
  "no script (style, layout or paint)"; the earlier trace showed a GPU raster flush. Lead: something left by the
  visited graph (its canvas or textures) makes that raster heavy. Cause **not found**, not fixed: not cheap.
- Phone potions max: 50.1 ms (before 50.1, last after-runs 61.1 and 55.6). Same code; read as run-to-run noise at
  x4, still **not proven**.
- Phone summoning max 88.9 -> 61.2 ms: one run, not attributed to a change.

### Commands (this round, final code)

| Command | Result |
|---|---|
| `npm run lint` | exit 0 |
| `npm run typecheck` | exit 0 |
| `npx vitest run` | exit 0, 10 files, **157 passed** |
| `npx playwright test e2e/magic.spec.ts e2e/motion.spec.ts e2e/potions.spec.ts e2e/sound.spec.ts e2e/a11y.spec.ts e2e/site.spec.ts e2e/csp.spec.ts` | exit 0, **232 passed (3.7m)** (csp against the local preview, not the container) |
| `SHOTS=1 npx playwright test e2e/mobile-intro-shots.spec.ts --workers=1` (headed Edge) | exit 0, 8 passed |
| `SMOOTH=round1 npx playwright test e2e/smooth.spec.ts --workers=1` (headed Edge) | exit 0, 4 passed |
| `docker build -f deploy/Dockerfile.git -t portfolio-check:latest .` | exit 0, image afcf13bcdacd; inside: lint, typecheck, vitest 155 passed + 2 skipped, build, "prerendered 62 pages". Container not run or swapped (the running `portfolio-check` is still the old image) |

### Assumptions

- The hero's own logos are hidden for the whole time the layer is up (also behind the opaque white before the
  cast, where it changes nothing seen). Skip mid-burst: the copy goes and the hero's own appear at their places in
  the same frame (one copy, no flight).
- Sideways phones keep the jump (re-measured on resize) rather than skipping the intro.

### Weakest part

The swap at the close relies on the overlay unmount and the `magic-intro` class removal landing in the same frame
(the layout effect in MagicHost). It is sampled every frame in Edge only; a browser that paints between React's
commit and its layout effects would show one frame with no logos (not with two). The landscape jump lands below
the fold by design of the hero layout. Phone numbers are CPU emulation, not a phone GPU.
