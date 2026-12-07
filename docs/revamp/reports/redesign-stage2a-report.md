# Redesign stage 2a: worker report

Task `task_14748550b3a8`, dispatch `ctx_aedece20164a`. Branch `revamp/magic-of-engineering`, base `f79ad03a`.
Builder: Claude Fable 5.2 (the only model that answered; no subagents, no helper workers).
Nothing committed, staged, pushed or deployed. `package.json`, `package-lock.json`, `nginx.conf`, the Docker
files and CI are untouched. No new dependency.

Outcome: **PARTIALLY_COMPLETE**. Everything in scope is built and every check that could run on the preview
build is green, with two honest gaps:

1. `layout-check.mjs` still exits 1 at both widths. Every finding left is a state that is meant (listed below),
   none is in the header, hero or About. It is not "all green" as the brief asks.
2. The production check on the `portfolio-check` container was not run. The container serves an older build and I
   may not recreate it. `e2e/nginx.spec.ts` (9 tests) is skipped for the same reason.

## What was built

Scope 2a plus the owner update (item 1 for header, hero and About; item 2 for hero to About both ways).

- **Foundation:** palette, type, spacing, radii, sticker shadow and an ease and duration ladder as tokens; three
  self-hosted fonts; the sticker, pill, seal, star and chapter label components.
- **Header and phone menu:** seal, pill nav with all nine sections, "Start a project". Phones get a solid white
  bar and a menu sheet with a focus trap.
- **Intro:** desktop first visit only. It stands on the hero's own boxes, so nothing jumps when it leaves. The
  wizard stays in the hero after the summoning.
- **Hero and About:** built to `concept-a2.html`.
- **Other sections:** keep working on the new tokens; all nine chapter labels I to IX are in.
- **Item 1 (scroll):** Lenis is heavier (lerp 0.085), anchors glide on expo-out for 0.9 to 1.5 s and land under
  the header, entrances use expo-out. No snap, no pin, no hijack. Off under reduced motion.
- **Item 2 (Frosty):** he flies hero label to About motto and back, faces and banks into the travel, lands on the
  sticker edge. Fast scrolls and anchor jumps go straight to the target. Reduced motion and no WebGL: one still at
  each perch.

## Files changed

55 source, test and doc files (`git diff --stat`: +3064, -1152), plus the rebuilt `dist/` (76 files).

**Tokens, fonts, shell**
- `src/styles.css`: all tokens and component classes; `@font-face` with metric-matched fallbacks; header, hero,
  About, intro and perch CSS; `.tok-1` to `.tok-12` and `.hero-star-1` to `-3` positions (see CSP below); the old
  clay tokens are gone.
- `index.html`: preloads Young Serif and Geist only (the first screen needs both).
- `public/fonts/`: three WOFF2 files, the three OFL licence texts and `README.md` (source, version, copyright).
  The five Poppins files are deleted.
- `public/images/fallback/wizard-cutout.webp`, `frosty-cutout.webp`: the two stills, copied from the approved
  mock's assets.
- `vite.config.ts`, `src/vite-env.d.ts`: the hero fallback check points at `wizard-cutout.webp`.

**Components and content**
- New: `src/components/Sticker.tsx` (`sticker()`, `Seal`), `src/components/ChapterLabel.tsx`.
- `SiteHeader.tsx`: rebuilt, with the phone menu trap; the seal link is now named "SH, Safwan Hakim, home".
- `SectionHeader.tsx`, `Stage.tsx` (adds `PerchStill` and `data-perch`), `ChatWidget.tsx` (look only, behaviour
  unchanged).
- `src/content/sections.ts`: chapter numerals and names. Ids and URLs are unchanged.
- `src/sections/Hero.tsx`, `About.tsx`: rebuilt.
- `Experience`, `Skills`, `Knowledge`, `Projects`, `Services`, `Pricing`, `Certificates`, `Contact`: token class
  renames and chapter labels. `Pricing.tsx` also gets a fixed price size so "RM 8,000" stays on one line.
- `src/pages/KnowledgeNodePage.tsx`, `NotFoundPage.tsx`: token renames.

**Graph (colours and font only, no behaviour)**
- `src/graph/palette.ts`, `GraphScene.tsx`, `GraphView.tsx`, `KnowledgeGraph.tsx`, `DetailPanel.tsx`,
  `SearchBox.tsx`.

**Magic layer**
- New: `src/magic/DieCut.ts` (one pass draws the 2px ink edge and hard shadow round the characters),
  `src/magic/palette.ts`. Deleted: `src/magic/contactShadow.ts`.
- `MagicHost.tsx`, `IntroOverlay.tsx`, `MagicScene.tsx`, `MagicRig.ts`, `ScrollDirector.ts`,
  `DragonCharacter.ts`, `WizardCharacter.ts`, `MagicEffects.ts`, `choreography.ts`, `LightingRig.ts`,
  `PetButton.tsx`, `src/store/magic.ts`.

**Motion**
- `src/motion/scroll.ts`: lerp, anchor glide, and a glide now gives way to keys and outside scrolls (see below).
- `src/motion/sections.ts`: expo-out, new `hero()` and `about()`, SplitText removed.

**Docs**
- `.bossku/DESIGN.md`: the top (down to "Writing") is rewritten for the new system. History below is kept.

## Bugs found and fixed on the way

1. **CSP would have broken the hero in production.** The floating words were placed with inline `style`
   attributes. `nginx.conf` sends `style-src 'self'`, so the browser would have ignored them. The preview server
   sends no CSP, so it looked fine there. Positions now live in the stylesheet. Two guards added: a unit test
   (no `style=` in the server HTML) and `e2e/csp.spec.ts` (injects the real CSP header from `nginx.conf`).
2. **A scroll glide pulled the page back.** Lenis ignores native scrolling while it animates. A key press,
   Tab, find-in-page or `scrollIntoView` during the tail of a wheel glide was undone. This was there before; the
   heavier lerp made the window longer and it made `graph.spec.ts:76` fail in two full runs. Fixed in
   `scroll.ts`, not in the test. New test in `motion.spec.ts`, shown red with the fix off and green with it on.
3. **Two chapter labels were missing** (IV Knowledge, IX Contact): those two sections had their own headers.
4. **Tablet (768):** the three rules ran into the page gutter and wrapped one word per line. The motto and rules
   now share the row evenly below 64rem.
5. **Lighthouse accessibility 97:** the decorative hero words failed contrast and the seal link's name did not
   contain its visible letters. The words are now drawn by the stylesheet (not page text). Now 100.

## Commands and results

Final run, all on the same build (`dist/` checksums match the build that was tested).

| Command | Exit | Summary line |
|---|---|---|
| `npm run lint` | 0 | no output |
| `npm run typecheck` | 0 | no output |
| `npm test` | 0 | `Test Files 8 passed (8)`, `Tests 113 passed (113)` |
| `npm run build` | 0 | `prerendered 62 pages, sitemap with 61 urls` |
| `npx playwright test` | 0 | `99 passed`, `24 skipped` (1.4m) |
| `STAGE2A=1 STAGE2A_LH=1 npx playwright test e2e/stage2a-shots.spec.ts --workers=1` | 0 | `8 passed` (2.3m) |
| `layout-check.mjs <url> --widths 1440 --height 900` | **1** | 10 findings, all on the meant list |
| `layout-check.mjs <url> --widths 390 --height 844` | **1** | 3 findings, all on the meant list |
| `shot.mjs <url>` | 0 | `shot/desktop-1440.png`, `shot/phone-390.png` |

The 24 skipped tests are all gated by an environment variable: `stage2a-shots` 8 (run separately above),
`nginx` 9, `graph-shots` 2, `motion-shots` 2, `screenshots` 2, `dev` 1.

Earlier full runs, for the record: run 2 passed (95), runs 3 and 4 each failed one test (`graph.spec.ts:76`,
bug 2 above), run 5 passed (99). That test also passed 4 of 4 alone before the fix, so it was a timing fault.

`npm test` and Playwright ran on the host, as the brief's pass signal names them. No container was started.

## Pass signal, item by item

| Item | Status | Evidence |
|---|---|---|
| lint, typecheck, unit tests, build | proven | table above |
| `npx playwright test` green | proven | 99 passed, exit 0 |
| layout-check at 1440 and 390 | **not green** | exit 1; `stage2a/layout-check.txt` |
| shot.mjs at both widths | proven | exit 0; both images opened |
| Screenshots: intro, summoning, hero, About, phone hero, phone after touch, phone menu, reduced hero | proven | `docs/revamp/redesign/stage2a/`, every image opened |
| Hero and About beside the mock | proven | `compare-hero-1440.png`, `compare-hero-390.png`, `compare-about-1440.png`, `compare-about-390.png` |
| Colour grep | proven | 14 hex values in `styles.css`, all in the brief's palette; exceptions below |
| Contrast numbers | proven (computed from the tokens) | below |
| Reduced motion stills | proven | `reduced-01` to `-04`; magic.spec reduced-motion tests |
| Keyboard: intro skippable | proven | magic.spec (Escape, Enter, Space, Tab cycle) |
| Keyboard: focus order | proven | `numbers.json` `keyboardOrder`: skip link, seal, 9 nav links, CTA, hero's 2 actions, Pet Frosty, then Experience. About has no focusable element |
| Phone menu traps focus, Escape closes | proven | 14 Tabs all inside; Escape closes and focus returns to the button |
| Draw calls and particles | proven | below |
| Mobile Lighthouse when flights run | proven on the preview server only | below |
| Production check on `portfolio-check` | **not checked** | container needs rebuilding |
| Real phone | **not checked** | Edge at 390x844 with touch only |

### Layout check: what is left and why

The spec fails on any finding that is not on this list (`MEANT` in `e2e/stage2a-shots.spec.ts`).

- `h2#experience-title`, `h2#star-map-title`, `p.mt-5.text-lead` (48 or 72px; 16 or 20px on phone): the
  Experience and Knowledge headers slide in from the left as you scroll. This is their start state. Existing
  code in sections that stage 2b rebuilds; I did not touch it.
- `img.size-full.object-cover` x6 (37.2px): the project screenshots sit 12% larger inside their clipped frames
  for the parallax. Existing code.
- `a.stk.stk-blue / button.stk.magic-skip` overlap (desktop only): the intro's "Skip intro" stands where the
  header's "Start a project" is. The intro is an opaque modal layer and the header under it is inert.
- No page sideways scroll at either width.

Fixed rather than listed: the skip link (now a 1px box until focus) and two tilted stickers that poked 1.1 and
1.7px past their column (2px margin). The earlier reports recorded the same script at exit 1 for the first two
groups (`magic-worker-report.md`).

### Draw calls and particles (`stage2a/numbers.json`)

"Extra" is everything beyond the characters' own meshes: effects plus the die-cut quad.

| Moment | Total calls | Extra calls | Particles | Budget (extra, particles) |
|---|---|---|---|---|
| Desktop intro, waiting | 15 | 2 | 0 | 8, 700 |
| Desktop summoning peak | 21 | 4 | 75 (73 to 76 over runs) | 8, 700 |
| Desktop steady | 18 | 1 | 0, and 0 frames drawn | 3, 150 |
| Desktop flight down | 18 | 1 | 0 | 3, 150 |
| Desktop flight up | 19 | 2 | 4 (1 to 5 over runs) | 3, 150 |
| Phone before first touch | nothing 3D loaded | | | |
| Phone first touch | 18 | 1 | 0 | 3, 120 |
| Phone steady | 18 | 1 | 0, and 0 frames drawn | 3, 120 |
| Phone flight | 18 | 1 | 0 | 3, 120 |

No post-processing and no bloom anywhere. The die-cut pass is one render target and one quad; I name it as the
one exception to "no extra passes on phones" (it is inside the 3 draw call budget).

### Lighthouse, mobile, three runs (preview server, Lighthouse 13.7.0)

| Run | Performance | Accessibility | Best practices | SEO | CLS | LCP | TBT |
|---|---|---|---|---|---|---|---|
| 1 | 99 | 100 | 100 | 100 | 0 | 1729 ms | 73 ms |
| 2 | 95 | 100 | 100 | 100 | 0 | 2392 ms | 70 ms |
| 3 | 100 | 100 | 100 | 100 | 0 | 1730 ms | 33 ms |

Transfer 340 KiB. Flights cannot move this score: on phones nothing 3D downloads before the first touch (an
existing e2e test proves no GLB or chunk request), and Lighthouse does not touch the page. These numbers are
from `vite preview`, so they do not compare with the earlier nginx numbers.

### Contrast (WCAG ratio, computed from the token values)

| Pair | Ratio |
|---|---|
| ink on white, mist, panel | 18.10, 16.74, 15.58 |
| soft on white, mist, panel | 8.05, 7.45, 6.93 |
| blue on white, mist, panel | 9.00, 8.33, 7.75 |
| white on blue, white on ink | 9.00, 18.10 |
| on-blue, on-blue-2 on blue | 7.46, 6.02 |
| tone on white, mist | 4.04, 3.74 (large type only: the hero's second line and the letter's role line from 44rem, both 36px and up) |
| decoration words on white | 2.59, 1.94, 1.53 (decoration, not page text) |

`line` is used for borders and one shadow only, never for text (read in the stylesheet).

### Colours outside `src/styles.css`

- `src/graph/palette.ts`: the six category colours the brief allows, plus blue, ink and white.
- `src/graph/GraphScene.tsx`: `#ffffff`, `#dcdfe6`, `#f5f6f8` (light colours, all palette values).
- `src/magic/LightingRig.ts`: `#ffffff`, `#efe4d6`, `#fffaf2`, `#e6f1ff`, `#fff1dc`. These tint the 3D lights,
  they are not page paint. **Assumption:** light tints are outside the palette rule. Say if not.
- Zero em or en dashes in `src`, `e2e`, `tests`, `index.html`, the fonts README, `dist/index.html` and the
  rewritten top of `DESIGN.md` (119 files scanned).

## Tests changed, and why

No test was deleted or skipped.

| Test | Change | Why |
|---|---|---|
| `tests/graph-ui.test.ts` | title and import: "against the white graph ground" | the graph tile is white now |
| `tests/content.test.tsx` | text extraction drops the space before punctuation after an inline tag | "community" is a sticker span followed by a full stop |
| `tests/content.test.tsx` | **new**: no inline `style` or `<style>` in the server HTML | CSP guard; shown red, then green |
| `e2e/graph.spec.ts:224` | held image is `wizard-cutout.webp` | the hero image changed |
| `e2e/nginx.spec.ts` | SplitText check replaced by "GSAP wrote the letter its styles" | the headline is no longer split. **Not run** |
| `e2e/a11y.spec.ts:87` | link name "SH, Safwan Hakim, home" | the seal link was renamed |
| `e2e/magic.spec.ts` (14 tests) | see below | intended behaviour changes |
| `e2e/motion.spec.ts` | **new**: "a glide gives way" | bug 2; shown red, then green |
| `e2e/csp.spec.ts` | **new**, 3 tests | bug 1; shown red, then green |
| `e2e/stage2a-shots.spec.ts` | **new**, 8 tests, gated by `STAGE2A=1` | the review shots and numbers |

`e2e/magic.spec.ts`, by behaviour:
- The wizard stays after the summoning (was: he leaves): tests 1, 9, 10, 13, 14.
- Frosty waits until his perch is fully on screen: tests 2, 3, 4, 6 scroll to the perch first.
- Phones: he now flies to the About perch (was: pops everywhere): test 6.
- Reduced motion is stills with nothing 3D downloaded, also when turned on mid-visit: tests 7, 8, 11, 12.
- "Pet Frosty" comes after the hero's actions in the tab order: test 5.

## Differences from the mock, and other choices

Each of these is my choice inside the brief. Say if any should go the other way.

- The nav lists all nine sections (the mock shows five). The brief asks for every section.
- Hero: the "TypeScript" word moved off Frosty and "React" was added; the chat launcher shows.
- Phone hero: the wizard stands left and the label sits below his hat brim (the coordinator's overlap note).
- About: a "glance" block (languages, education) under the rules. It is real content from `src/content/` that
  the old About had and the mock left out.
- The hero's contact links row is gone (the mock has none; the links are in Contact).
- Reduced motion means stills, also mid-visit. The rig's reduced-motion code paths are now mostly unused.
- Frosty has live perches in the hero and About only. Other sections keep the older stage behaviour until 2b.
- The About headline is no longer split per character.
- Phones use 2x MSAA on the die-cut target.

## Not done, not checked

- Production check on nginx: `portfolio-check` is up but serves an older build. **It needs rebuilding** before
  `e2e/nginx.spec.ts` and a real CSP check can run. `e2e/csp.spec.ts` is the stand-in until then.
- Lighthouse on nginx.
- A real phone. Draw-call numbers are from Edge desktop with a phone viewport.
- Safari and Firefox.
- GLBs are unchanged (2c). Items 3 and 4 of the owner update wait for 2c.
- `shot/phone-390.png` from the Bossku script repeats the top of the page below 16384px. That is Edge's image
  height limit, not the page (it is 19392px tall). My own phone full page is saved in two parts for that reason.
- Both Bossku full-page shots show sections blank below the fold: they are the scroll reveals' start states in
  a page that was never scrolled. `full-desktop.png` and `full-phone-1/2.png` (motion reduced) show the content.

## Seen outside the task (listed, not fixed)

- `public/favicon.svg` (`#4275c5`) and `public/logo.svg` (`#ff4a3f`) still use old brand colours.
- `public/images/fallback/dragon-hero.webp` and `wizard-hero.webp` are no longer used.
- `art/harness/harness.js:165,250` and `art/harness/index.html:8` still name Poppins.
- `dist/favicon.svg` and `dist/robots.txt` show as modified from line endings only.
- Sections for 2b: section headings do not use the two-voice headline yet; the project list still has the old
  eyebrow style.
- `portfolio-check` is the only portfolio container; I started none.

## Weakest part, and what would break it

**The flight and perch logic.** It is proven in headless Edge at 1440 and 390 (plus a look at 768 and 1024),
with ANGLE and a steady frame rate. What would break it:

- A slow real phone: the flight is frame-driven and the numbers come from a desktop GPU.
- Odd viewport heights where the motto perch is never fully on screen (a very short landscape phone). Frosty
  then stays where he is, by design, but I did not test that he never looks stuck.
- A layout change in 2b that moves the hero label or the motto: the perches are tied to those two boxes, and
  the wizard's fit (`WIZARD_FIT`) is tuned by eye to the cutout.

Second weakest: the new glide rule in `scroll.ts` settles Lenis when the page is more than 2px from where
Lenis put it. Browser zoom or a fractional device pixel ratio could, in theory, trip that during a normal
glide and cut it short. Not seen in any run; not tested at zoom.

## Lessons worth saving (for the coordinator)

- The preview server sends no CSP. Inline `style` in prerendered HTML looks fine there and breaks under
  `style-src 'self'`. `e2e/csp.spec.ts` now covers it.
- Edge full-page screenshots repeat the top of the page past 16384px. Capture long pages in clipped parts.
- Lenis undoes native scrolling while it glides. `scroll.ts` now settles the glide first.

Security gate: PASS (front end only; no auth, data, secrets or new dependency; CSP unchanged and now tested;
fonts self-hosted, no new third-party request; new links keep `rel="noopener noreferrer"`).
Review: FIXED 5 (the five bugs above, found in self-review and checks) / OPEN 0 in scope.
Reviewed by the builder only. A cross-family review is still owed, per the routing rules.
