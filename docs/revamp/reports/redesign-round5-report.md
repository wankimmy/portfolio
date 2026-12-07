# Redesign round 5: review fixes, the Docker build fix, magic sounds and Frosty's icy breath

Date: 2026-12-07. Branch `revamp/magic-of-engineering`, base f79ad03a, nothing committed or pushed.
Model: Claude Fable 5.2 only (one worker, no helpers, no model switch).
Scope: part A (A0 to A5) first, then part B (owner decisions of 2026-12-07). Part B has its own report with the
weakest part: `redesign-sound-breath-report.md`.

## Outcome

Part A: A0, A1, A2, A3 and A5 are fixed and tested. A4 is changed as asked, but **I could not make it fail on the
old code in Edge**, so there is no red run for it (details under A4). Part B: all six items are built and tested.

Pass signal, all after the last source edit:

| Command | Result |
|---|---|
| `npm run lint` | exit 0 |
| `npm run typecheck` | exit 0 |
| `npm test` | 9 files, 130 tests passed, exit 0 |
| `npm run build` | exit 0, "prerendered 62 pages, sitemap with 61 urls" |
| `git diff --check -- . ':!dist'` | exit 0 (only git's line-ending notes) |
| `npx playwright test` (run 1) | 214 passed, 29 skipped, exit 0 (3.6m) |
| `npx playwright test` (run 2) | 214 passed, 29 skipped, exit 0 (3.5m) |
| `STAGE2A=1 npx playwright test e2e/stage2a-shots.spec.ts --workers=1` | 12 passed, 1 skipped (Lighthouse, needs `STAGE2A_LH=1`), exit 0 (3.5m) |

Order: last source edit (`src/magic/ScrollDirector.ts`), then lint and typecheck, build, Playwright run 1, run 2,
the shots run, then lint, typecheck, `npm test` and the diff check once more. The 29 skipped are the shots spec
(13, skipped without `STAGE2A=1`) and the skips that were there before this round. After the runs only documents
changed: the two reports and a new section in `art/manifest/provenance.md` (the speaker icon and the sounds);
`tests/content.test.tsx`, which reads that file, was run again: 33 passed.

Shots opened and looked at (`docs/revamp/redesign/stage2a/`): `round5-header-1440.png` and
`round5-header-1440-off.png` (the speaker right of the seal, on and off, nothing else moved),
`desktop-06-header-1024.png` (seal, speaker, nine links on one line, the button: all clear of each other),
`round5-header-390-menu.png` (the "Sound on" pill under "Start a project"), `round5-header-390.png`,
`round5-breath-1440.png` with `round5-breath-1440-close.png`, and `round5-breath-390.png` with
`round5-breath-390-close.png` (a blue and pale frost flame with sparkles and flakes leaving his muzzle).

Not run by me, by the brief: the image build (`deploy/Dockerfile.git`). No container and no preview server of my
own was started; Playwright's own `webServer` on port 4173 served every run (the port was free).

## Part A

### A0. The production image build (`deploy/Dockerfile.git`)

Added at `deploy/Dockerfile.git:14-15`:

```
# tests/content.test.tsx checks every logo's brand colour against its row in the provenance file.
COPY art/manifest/provenance.md ./art/manifest/provenance.md
```

Proof by listing: every file outside `src/`, `scripts/` and `tests/` that a unit test reads, and the line that
copies it. Found with `grep -rn "readFileSync\|existsSync\|import .* from '\.\./\(art\|docs\|public\|scripts\|deploy\)" tests/`.

| Read by | File | Copied by |
|---|---|---|
| `tests/content.test.tsx:23` | `docs/revamp/audit/content-inventory.md` | `Dockerfile.git:17` (was there) |
| `tests/content.test.tsx:223` | `art/manifest/provenance.md` | `Dockerfile.git:15` (**new**) |
| `tests/magic-logic.test.ts:10` (import) | `art/manifest/animations.json` | `Dockerfile.git:13` (was there) |
| `tests/graph-ui.test.ts` (import) | `src/knowledge/graph.layout.json` | `Dockerfile.git:9` `COPY src` |
| `tests/foundation.test.tsx:6`, `tests/import-obsidian.test.ts:5` (imports) | `scripts/prerender.ts`, `scripts/import-obsidian.ts` | `Dockerfile.git:10` `COPY scripts` |
| `tests/graph-ui.test.ts:341-367` | `dist/index.html`, `dist/assets/*` | not copied on purpose: guarded by `existsSync` and `it.skipIf(!built)`, `dist` is in `.dockerignore`, the test skips in the image |
| `tests/import-obsidian.test.ts` | a temp folder it makes itself | nothing to copy |
| `vite.config.ts` (the build step) | `public/images/fallback/wizard-cutout.webp` | `Dockerfile.git:18` `COPY public` |
| `tests/motion-budget.test.ts` (new) | `src/motion/budget.ts` only | `COPY src` |

`.dockerignore` has `*.md`, which matches the build context's top folder only (the `content-inventory.md` line
two rows below has always copied a nested `.md` the same way), and `provenance.md` is tracked in git, so the
checkout has it. **Checked by reading only: the image was not built** (the coordinator builds it).

### A1. Keyboard focus during a potion burst (confirmed)

Fix, `src/motion/potions.ts:203-210`: `onFocus` now also takes a tile in a `bursting` group (before: `corked`
only) and calls `open(group)`, which kills the timeline and puts every tile in its place (`:102-116`). Only a
tile's own focus does this, not the potion button's.

Test: `e2e/potions.spec.ts:634` (Tab from the last stop before the group until a tile has focus, mid-burst).

Red, old build:
```
x  A1. Tab onto a tile while its potion is bursting: the burst ends at once, the tile stands in its layout box with its focus ring
   Error: its group is open: the burst was ended
   Expected: "open"
   Received: "bursting"
```
Green: in the potion run below.

### A2. Background and exit guard, one 5 s budget, tweens killed on unmount (confirmed)

Fix:
- `src/motion/budget.ts` (new): the ledger. What is counted is the time during which at least one automatic
  burst runs; a burst that is cut short gives the rest back. Unit tests: `tests/motion-budget.test.ts` (6).
- `src/motion/potions.ts:132`: a burst is not started in a hidden tab, and an automatic one only when
  `claim(budget, ...)` says it fits; otherwise the group opens in place.
- `:186-188` `gone`: an IntersectionObserver that ends a burst when its group leaves the view.
- `:211-213` `onHide`: `visibilitychange` ends every burst that runs.
- `:225-236` the undo (the layer is rebuilt on a breakpoint): observers disconnected, listeners removed, every
  running timeline killed through `open()`, corked groups un-corked.
- The budget is one module-level object, so a rebuilt layer keeps what was spent.

**A choice that changes what the owner sees, please check it.** The existing test "six bursts, one a group" and the
new budget cannot both hold with the old paces on phones: six groups one after the other took 6 x 1.4 s. I kept
"every group gets its burst" and shortened the **automatic** paces so that all six fit, also one at a time:

| Width | Automatic burst, at most | Was | Worst case for six groups |
|---|---|---|---|
| from 64rem (rows of three) | 1.9 s | 1.9 s | 2 x 2.14 s = 4.28 s |
| 48rem to 64rem (rows of two) | 1.45 s | 1.9 s | 3 x 1.57 s = 4.71 s |
| phones (one at a time) | 0.76 s | 1.15 s | 6 x 0.76 s = 4.56 s |

The budget guard is still in the code: a group whose burst would not fit opens in place. A click replay (part B)
uses the old, longer paces. The coordinator's mail "potion budget vs click replay" is followed: replays are not
counted.

Tests: `e2e/potions.spec.ts:685` (hidden tab), `:715` (leaves the view), `:738` (budget at 1440, 1024, 768,
390), `:771` (layer taken down mid-burst).

Red, old build:
```
x  A2. the tab goes to the background in the middle of a burst ...
   Error: no burst runs in a hidden tab          (the bursting groups were listed)
x  A2. the tiles leave the view in the middle of a burst: it ends at once
   Error: no burst runs out of view
x  A2. one budget at 390px: the automatic bursts of a page load move for 5 s at most, all six groups together
   Error: the bursts moved for 5384 ms in all
   Expected: <= 5000
   Received:    5384.199999809265
x  A2. the layer is taken down in the middle of a burst ...
   - Expected  -  1
   + Received  + 74                               (74 inline leftovers, listed under A3)
```
The budget test at 1440, 1024 and 768 was green on the old build already (its bursts fitted); only 390 was red.

### A3. Runtime style attributes and SVG leftovers (confirmed)

Fix:
- The cork and the stars are no longer moved by GSAP. They are CSS animations that play while the group is
  marked `bursting` (`src/styles.css:838-915`: `transform-box: fill-box; transform-origin: center`, `@keyframes
  potion-cork`, `potion-puff`, the row delay through `data-potion-row`). So no script writes on an SVG part and
  there is no `transform-origin` or `data-svg-origin` to leave behind.
- The tiles: `gsap.set(tiles, { clearProps: 'all' })` and then `removeAttribute('style')`
  (`src/motion/potions.ts:108-110`), in the one `open()` that every ending goes through.

Test: `e2e/potions.spec.ts:784`, and the same check inside A1, A2 and the part B replay tests.

Red, old build (74 leftovers, six groups):
```
+   "g.potion-cork style=\"transform-origin: 0px 0px;\"",
+   "g.potion-cork data-svg-origin",
+   "path.potion-puff style=\"transform-origin: 0px 0px;\"",
+   "path.potion-puff data-svg-origin",
```

Green for A1, A2 and A3 together:
```
ok potions.spec.ts:634  A1. Tab onto a tile while its potion is bursting: the burst ends at once, the tile stands in ... (3.0s)
ok potions.spec.ts:685  A2. the tab goes to the background in the middle of a burst: every burst ends at once, and a ... (1.6s)
ok potions.spec.ts:715  A2. the tiles leave the view in the middle of a burst: it ends at once (1.6s)
ok potions.spec.ts:738  A2. one budget at 1024px: the automatic bursts of a page load move for 5 s at most, all six g... (10.1s)
ok potions.spec.ts:738  A2. one budget at 1440px: the automatic bursts of a page load move for 5 s at most, all six g... (7.3s)
ok potions.spec.ts:738  A2. one budget at 390px: the automatic bursts of a page load move for 5 s at most, all six gr... (19.3s)
ok potions.spec.ts:738  A2. one budget at 768px: the automatic bursts of a page load move for 5 s at most, all six gr... (10.1s)
ok potions.spec.ts:771  A2. the layer is taken down in the middle of a burst (the window crosses a breakpoint): nothi... (2.3s)
ok potions.spec.ts:784  A3. after a burst nothing inline is left: no style attribute and no SVG origin or transform o... (6.4s)
```

### A4. The chat hint on short windows (confirmed by the reviewer; not reproduced by me)

Fix as asked, `src/components/ChatWidget.tsx:56-72`: "past the hero" is now measured on the hero's own box on
scroll and resize: `window.scrollY > 4 && hero.getBoundingClientRect().bottom < window.innerHeight / 2`. No
observer, no percentage margin, and never folded at the very top of the page.

Tests: `e2e/site.spec.ts:783` at 1440x700, 1440x900 and 768x1024. Each records every state the hint is rendered
in from its first paint and expects only "shown" at the top, then folded past the hero, then back.

**No red run.** These three tests pass on the old build too. In Edge the old observer (`rootMargin: '-50% 0px 0px
0px'`) takes the percentage from the window's height, the hero is taller than half the window at all three
sizes, and the label was shown from the start. I also tried a wrapper that resolves the percentage against the
width (as another engine might): still green on the old build, so I removed that test, it proved nothing. What I
can say: the new code cannot have the reported failure (it has no root margin), and the three sizes are pinned.
What I cannot say: why the reviewer saw it hidden. If the reviewer has the steps, the test should get them.

```
ok site.spec.ts:783  the chat hint at 1440x700: up at the top of the page from the start, folded past the hero (5.2s)
ok site.spec.ts:783  the chat hint at 1440x900: up at the top of the page from the start, folded past the hero (5.0s)
ok site.spec.ts:783  the chat hint at 768x1024: up at the top of the page from the start, folded past the hero (4.0s)
```

### A5. A calm Frosty and layout changes (confirmed)

Fix, `src/magic/ScrollDirector.ts`:
- `:187-194` `ask()`: the one debounced look (200 ms after the last change), shared by every watch below.
- `:218-260` `watchPlace()`: an IntersectionObserver whose root is cut down to the rectangle of the box he sits
  at. It reports the first time that box is no longer exactly there, so a perch that moves without changing size
  is seen. It is set up only after no frame was drawn for 250 ms (`armPlace`, `:209-217`) and dropped at the next
  frame: it runs only while he sits calm. Its first report is a baseline and can never ask for a look.
- `:262-279` `onGrown`: a MutationObserver on the body for elements added or removed and the `hidden` and `open`
  attributes (a panel, a menu, a card). His own boxes, the canvas and the Pet button do not count. Fixed page UI
  that arrives (`[data-magic-avoid]`) is added to the size watch.
- `:314-315` a `toggle` listener (capture) and the fonts' `loadingdone`.
- No polling: nothing here runs per frame. `frame()` only drops the place watch and arms one timer.
- All disconnected in `dispose()` (`:1093-1104`).

Tests: `e2e/magic.spec.ts:2190` (an Experience card opens above him), `:2222` (his perch moves, nothing changes
size), `:2259` (fixed page UI appears over him, then goes).

Red, old build:
```
x  A5. his perch moves and nothing changes size ...
   Error: his feet went with the perch
   Received: "feet {"dx":158,"dy":30,"top":415,"left":821} against {"dx":98,"dy":-10,"top":455,"left":881}"
x  A5. fixed page UI that was not on the page appears over him while he sits calm: he moves clear of it
   Error: looked at again and clear of the panel
   Received: "|rest|home box 905,479 163x144 viewport 1440x900 header 86 inView true feet true over []|over the panel true|frames 0"
ok A5. an Experience card opens above him while he rests ...
```
**The Experience card test was green on the old build**: the page grows when a card opens, and the round 4 size
watch on the body already saw that. It is kept as the pin the brief asks for; the two red ones are the cases the
old code missed.

Green:
```
ok magic.spec.ts:2190  A5. an Experience card opens above him while he rests: he is looked at again and rests in vie... (11.9s)
ok magic.spec.ts:2222  A5. his perch moves and nothing changes size (the page reflows around it): he is drawn on it ... (8.4s)
ok magic.spec.ts:2259  A5. fixed page UI that was not on the page appears over him while he sits calm: he moves clea... (20.0s)
```

## Part B (short; the full account is in `redesign-sound-breath-report.md`)

1. Sounds are synthesised with the Web Audio API: no file, no dependency.
2. `src/magic/sound.ts`: lazy context on the first gesture, master gain 0.2, `magic:sound` in `localStorage`,
   `play(name)` does nothing when muted, hidden or before a gesture. **Reduced motion does not mute** (my choice:
   the sounds answer a click and the speaker button is their control).
3. Speaker button: round sticker beside the seal from 64rem, a pill in the phone menu, `aria-pressed`, "Sound on"
   or "Sound off", 44 px, no layout shift at 1024 and 1440.
4. Potions are buttons ("Shake the Frontend potion"); click, tap, Enter or Space replays the pop-out with its
   sound, at most 1.9 s.
5. A tap on Frosty or the Pet button: the `IceBreath` clip with a blue and pale frost flame from his muzzle for
   1.2 s, its sound, calm inside 5 s. Measured peaks: desktop 4 extra draw calls and 90 particles (budget 8 and
   700), phone 3 and 32 (budget 3 and 120).
6. The intro's cast chimes on the click that begins it.

```
ok sound.spec.ts:132  header at 1440: "Sound on", pressed; a press mutes (no sound reaches the audio graph), the ch... (7.1s)
ok sound.spec.ts:190  the header at 1024px with the speaker button: every part on one row, none overlapping, nothin... (1.9s)
ok sound.spec.ts:190  the header at 1440px with the speaker button: every part on one row, none overlapping, nothin... (2.0s)
ok sound.spec.ts:252  phone, 390px: not in the header bar; in the menu as a pill with its words, inside the focus l... (4.5s)
ok sound.spec.ts:312  the server sends it as "Sound on", with no inline style (34ms)
ok sound.spec.ts:32  nothing before the first gesture: no AudioContext while the page loads, is hovered and scroll... (8.2s)
ok sound.spec.ts:65  the intro: the click that begins the magic chimes, and nothing sounded before it (3.8s)
ok sound.spec.ts:90  reduced motion: a potion does not burst, its cork is off at once (a still), and its pop is st... (2.6s)
ok potions.spec.ts:796  B4. each potion is a button named after its group, a 44 px target, with a colour change only ... (4.5s)
ok potions.spec.ts:830  B4. a click on a potion at 1440px, after every group has had its own burst: its tiles fly out... (12.2s)
ok potions.spec.ts:830  B4. a tap on a potion at 390px, after every group has had its own burst: its tiles fly out ag... (22.8s)
ok potions.spec.ts:884  B4. keyboard: Tab reaches a potion, it shows its focus ring, and Enter and Space each play it... (9.3s)
ok potions.spec.ts:909  B4. one group at a time: a click on another potion ends the first replay at once, a second cl... (10.4s)
ok magic.spec.ts:2353  desktop, a click on him: the IceBreath clip, a frost flame for about a second, its sound once... (17.6s)
ok magic.spec.ts:2391  keyboard: Enter on "Pet Frosty" makes him breathe too, with its sound, and the canvas goes ca... (19.4s)
ok magic.spec.ts:2419  phone, a tap on him: the same breath, smaller, inside the phone budget (3 extra calls, 120 pa... (19.4s)
ok magic.spec.ts:2455  muted: he still breathes, in silence (12.5s)
```

## Every test changed or added

Added:
- `e2e/potions.spec.ts`: the describe "round 5" (A1, A2 x 7, A3, and B4 x 5).
- `e2e/site.spec.ts`: the chat hint at 1440x700, 1440x900, 768x1024 (A4).
- `e2e/magic.spec.ts`: "round 5: a calm Frosty and layout changes" (A5 x 3) and "round 5: Frosty breathes icy
  fire when he is tapped" (4).
- `e2e/sound.spec.ts` (new file, 8 tests), `e2e/helpers.ts` (`spyAudio`, `readAudio`, `readSound`).
- `e2e/stage2a-shots.spec.ts`: the round 5 shots test.
- `tests/motion-budget.test.ts` (new, 6 unit tests).

Changed, with the reason (owner decisions of this round; none weakened, skipped or deleted):
- `e2e/potions.spec.ts:251-258` "the links, and only the links, are what Tab can reach in the tiles": each potion
  is a button now. The expected order gained one potion stop before each group's links; it is still the full,
  exact order.
- `e2e/potions.spec.ts:271-290` "Tab walks the links of a group": one more Tab, and the expected walk gained
  "Shake the Backend potion" between the last Frontend link and the first Backend link.
- `e2e/stage2a-shots.spec.ts` keyboard order: 11 header stops became 12 (the speaker button), plus a new line
  that it follows the seal.
- `e2e/magic.spec.ts:19`: the import line only.

Written and then removed by me in this round: one A4 test that simulated a width-based root margin. It passed on
the old build, so it proved nothing.

## Acceptance criteria

| Criterion | Status |
|---|---|
| A0 COPY lines for every file a unit test reads | read only (table above); image not built |
| A1 focused tile in its layout box with a ring, mid-burst | proven, red then green |
| A2 hidden tab and out of view end the burst | proven, red then green |
| A2 one 5 s budget across the groups | proven, red (390) then green at four widths; unit tests |
| A2 tweens killed on unmount | proven, red then green |
| A3 no style attribute on a tile or potion part after a burst | proven, red then green |
| A4 label visible at the top at 1440x700, 1440x900, 768x1024 | green; **no red on the old code** |
| A5 perch moves without resizing | proven, red then green |
| A5 obstacle appears and goes | proven, red then green |
| A5 Experience card opens above him | green; was green before too |
| B no AudioContext before the first gesture | proven |
| B toggle mutes, persists, name and `aria-pressed` | proven |
| B potion click and Enter replay, tiles end in layout boxes | proven |
| B Frosty tap: breath, calm within 5 s | proven |
| B draw calls and particles inside budget, desktop and phone | proven |
| B no sideways scroll, header fits at 1024 | proven |
| B reduced motion: no breath particles, a still | by construction (no 3D layer under reduced motion); the potion still is proven |
| How the sounds sound | **not checked** (nobody has heard them) |

## Assumptions and guesses

- The shorter automatic potion paces on tablet and phone (A2 table) are my reading of "one 5 s budget" together
  with the existing "six bursts" assertion. The other reading (old paces, later groups get no burst) is one
  constant away.
- The part B choices are listed in the sound and breath report (reduced motion does not mute; the nose sneeze
  stays; no confirmation sound).
- `.dockerignore`'s `*.md` does not match nested files: read from the existing working COPY, not from a build.

## Problems seen outside the task (listed, not fixed)

- At the start of the round `docker ps -a` showed a container I did not start: `optimistic_keldysh` (image
  b2f62da8d40f). At the end it is gone (not by me). `portfolio-check` is up and was not touched; nothing extra
  is listed.
- `dist/` is tracked in git, so every build shows up as changed files; `git diff --check` is run without it.
- `PetButton.tsx` runs a `requestAnimationFrame` loop for as long as it is mounted, also on a calm page. It is
  cheap, but it is the one per-frame loop left on a still page.
- The speaker button is in the header of every page, also the topic pages and the 404, where nothing makes a
  sound. It is one header for the whole site; say if it should show on the home page only.
- The root `portfolio/CLAUDE.md` names models (Opus 4.6, Sonnet 4.6) and a memory folder that do not match this
  workflow's routing file.

## Weakest part of the round

Part A: A4, because the reported failure was never seen by me, so the fix is unproven against the real cause. Then
A5's place watch: it is the newest mechanism, it trusts IntersectionObserver's rounding (a move under 1 px is not
seen), and a perch that keeps moving on a calm page would ask for a look about four times a second until it
stops. Part B: the sounds have not been heard by anyone (see the other report).

Security gate: PASS (no dependency added, no network call, no new input path; one fixed word in `localStorage`,
guarded; no style attribute in markup; CSP untouched; the Dockerfile change copies one tracked text file).
Review: FIXED 3, OPEN 1. Fixed in my own review before the last run: a potion state was written twice at the start
of a burst (caught by the round 4 burst tests); the place watch could have asked for a look on its own first
report, a wake loop for a perch that a parent clips (caught by reading, `ScrollDirector.ts:245-253`); the flame
started at his eye, not his muzzle (caught by opening the shot). Open: A4 has no red run.
