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
