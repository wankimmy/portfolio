# Round 6: round 5 review fixes, dark mode, and the owner's changes of 2026-12-07

Date: 2026-12-07. Branch `revamp/magic-of-engineering`, base f79ad03a. Nothing committed, nothing pushed.
Model: Claude Fable 5.2 only (one worker, no helpers, no other model answered).
Task `task_19188f2e9214`, dispatch `ctx_a5dfdc8f10d3`.

Parts: **A** round 5 review fixes and the louder sound, **B** dark mode (its own report:
`redesign-dark-mode-report.md`), **C** the intro on every load, **D** the bigger icy breath, **E** the hero logos
1.3x, **F** the section menu removed. The sound and breath report (`redesign-sound-breath-report.md`) has a new
"Round 6" section.

## Pass signal (after the last edit)

The last source edit was the two comment lines in `src/motion/scroll.ts`. Everything below ran after it. After
that only documents changed: one number in `.bossku/DESIGN.md` (2.07 to 2.06, while run 1 was going) and the
three reports. `git diff --check` was run once more after those, exit 0.

| Command | Exit | Summary line |
|---|---|---|
| `npm run lint` | 0 | `eslint .`, no output |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json --noEmit`, no output |
| `npm test` | 0 | `Test Files 10 passed (10)`, `Tests 148 passed (148)` |
| `npm run build` | 0 | `prerendered 62 pages, sitemap with 61 urls` |
| `git diff --check -- . ':!dist'` | 0 | no output |
| `npx playwright test` (run 1) | 0 | `268 passed (4.2m)`, `47 skipped`, 0 failed, 0 flaky |
| `npx playwright test` (run 2) | 0 | `268 passed (4.2m)`, `47 skipped`, 0 failed, 0 flaky |

The 47 skipped tests skip by their own switch, as before this round: the shot specs (`dark-shots` 5,
`round6-shots` 13, `stage2a-shots` 13, `graph-shots` 2, `motion-shots` 2, `screenshots` 2), `dev.spec` 1 (needs
`DEV_URL`) and **`nginx.spec` 9 (needs `NGINX_BASE_URL`, the running container)**. None was skipped by this
round.

**Not run by me: `e2e/nginx.spec.ts`.** I changed two of its tests for the intro on every load (the suite's
`enter()` and `WITH_INTRO`), and they only run against the nginx container, which is the coordinator's step.
They pass lint and typecheck; whether they pass is not verified. Please run
`NGINX_BASE_URL=<container url> npx playwright test e2e/nginx.spec.ts` after the image build.

Shot runs (their own switches, each after a build):
`ROUND6=1 npx playwright test e2e/round6-shots.spec.ts --workers=1` and
`DARK=1 npx playwright test e2e/dark-shots.spec.ts --workers=1`, both exit 0. They were taken before the last
three source edits (`opensAtTop()`, the two comments), which change nothing that is drawn.

Not run, by the brief: Docker, the image build, a deploy. No dependency was added (`package.json` and
`package-lock.json` have no diff).

## Part A: round 5 review fixes

Red on the old build, then green, for A1 to A4 (and the limiter). The red run was against the build of the
source as it stood before the fix, with the new tests in place.

| Item | Fix (file:line) | Test | Red (before) | Green (after) |
|---|---|---|---|---|
| A1. Audio unlock took scripted input | `src/magic/sound.ts:124` (the unlock events: `pointerup`, `touchend`, `click`, `keydown`; `pointerdown` is gone), `:131-136` (`event.isTrusted`, and `navigator.userActivation.isActive` where the browser has it) | `e2e/sound.spec.ts:328`; `tests/sound.test.ts:203-235` | `Error: no context, nothing started`, received `contexts: 1, starts: 16` | ok |
| Louder, with a limiter | `sound.ts:30` (`MASTER = 0.36`), `:35` (`LIMITER`), `:141-150` (master, compressor, destination), `:41-42` (each voice turned down by the compressor's own make-up gain) | `e2e/sound.spec.ts:373`; `tests/sound.test.ts:236-268` | chain `"GainNode>AudioDestinationNode"`, expected `"GainNode>DynamicsCompressorNode>AudioDestinationNode"` | ok |
| A2. Tails kept playing when muted or hidden; replays stacked | `sound.ts:65` (the set of live voices), `:178-200` (`stop`: a 30 ms ramp to 0, then stop; `stopAll`), `:91` (`setMuted`), `:213` (`visibilitychange`), `:228-243` (`play` stops the same sound first) | `e2e/sound.spec.ts:386` (mute, hidden tab), `:433` (ten clicks); `tests/sound.test.ts:269-329` | `silence from 100 ms on`: received 0.0198 (mute) and 0.0208 (hidden), limit 0.0008; ten clicks: `one voice of the potion after each click` failed | ok |
| A3. Voice nodes never disconnected | `sound.ts:164-176`, `:264-270` (each source takes its chain out on `ended`; the last one takes the voice's bus out) | `e2e/sound.spec.ts:456`; `tests/sound.test.ts:330-365` | `the graph never grows with the number of plays`: 850 connected, limit 60 | ok |
| A4. Breath and clip at low frame rates | `src/magic/MagicRig.ts:70-76` (the rule), `:755-758` (the deadline: the longer of 4.2 s and the planned answer + 0.3 s), `:773-775` (`endAnswer`: he rests, the particles are cleared), `:827-829` (a tap's answer is stepped by the wall clock); `src/magic/DragonCharacter.ts:162`, `:322`, `:335` | `e2e/magic.spec.ts:2603` (8 and 2 frames a second) | `the last frame was drawn 7561 ms after the tap` (8 fps) and `7425 ms` (2 fps), limit 5000 | ok, both |
| A5. Nose tap keeps the sneeze, and it is heard | `sound.ts:347` (the "achoo": a short rising breath in, the puff 0.2 s later, a sparkle); `MagicRig.ts:65-66`, `:992-1000` (sound and snow puff on the Sneeze clip's own clock: sound at 0.7 s, puff at 0.9 s); `DragonCharacter.ts:347-357` (the rule), `:563` (the nose zone) | `e2e/magic.spec.ts:2728`; `tests/sound.test.ts:366` (every sound is over in 1.5 s) | first try: `the Sneeze clip plays`, expected 1, received 0 (the tap missed the nose zone; the zone and the test's aim were fixed) | ok |
| A6. Grey snow tint (P3) | `src/magic/MagicEffects.ts:339-342`: the breath's flakes are the pale tint or the blue, no `tone` grey | none; **read only** | | |

Notes on part A:

- **A1.** `click` was added because a keyboard press on a button and some assistive tools arrive as a click
  alone. A trusted Escape key is no activation in the browser, so it does not unlock (unit test `:219`).
- **Level.** The brief asked for louder with a limiter. Master went from 0.2 to 0.36 (+5.1 dB). The limiter is a
  `DynamicsCompressorNode`: threshold -6 dB, knee 0, ratio 20, attack 3 ms, release 100 ms. A compressor adds its
  own make-up gain; each voice is turned down by exactly that (measured in Edge: 1.4825), so the level is the
  master's alone and the limiter only catches peaks.
- **A4.** The deadline is on the wall clock. A device too slow to play the clip in time sees him rest early; the
  canvas is calm inside 5 s at any frame rate.
- **A5 rule** (also in the sound report and DESIGN.md): a nose tap sneezes 65 % of the time and at most once in
  8 s; every other tap, and the Pet button, breathe.
- **A6 is not proven by a test.** I read the code. The older snow puff (`MagicEffects.burst`, line 276: the
  landing and the sneeze puff) still mixes the `tone` grey with the pale tint. The review item named the breath's
  lines only, so I left it. Say if it should go too: it is one word.

Green output of the part A run (20 tests, before the later parts): `20 passed (1.0m)` after the nose fix. All of
them are in the two full runs above.

## Part C: the intro on every load (owner, 2026-12-07)

- `src/magic/prefs.ts:11-18`: the old `magic:intro-seen` key is deleted on load (one line of migration); nothing
  reads or writes it any more.
- `src/magic/MagicHost.tsx:76`: the decision is on `<html>` as `data-intro="shown"` or `"none"`; `:147` a deep
  link gets no intro.
- `src/entry-client.tsx:13-14`: on the home route `history.scrollRestoration = 'manual'`, and the page is put at
  0 before the intro.
- `src/magic/prefs.ts:29`: `opensAtTop()`: no hash, `#`, `#home` and `#main` are the top (intro); any other hash
  is a deep link (no intro).
- Exceptions kept: phones, reduced motion, Save-Data, no WebGL, a hash deep link, `/knowledge/<slug>/`; Skip,
  Escape and scrolling leave it. The chime still needs the click.

Tests (`e2e/magic.spec.ts`, describe "the intro on every load", line 329):

| Asked | Test |
|---|---|
| A second load shows the intro again | `:338` (a second load and a refresh; nothing stored) |
| Old flag | `:359` (a context that has `magic:intro-seen` stored: the intro shows and the key is gone) |
| Refresh after scrolling to Contact starts at the top with the intro | `:375` |
| `/#about` skips the intro and lands | the four `/#<id> skips the intro and lands on that section` tests (`about`, `star-map`, `skills`, `contact`) |
| Phone at 390: no automatic intro | `:435` (first and second load) |
| Mine: a refresh on `/#home` | `:394` |

**How the suite bypasses the intro, honestly.** No stored flag any more. `e2e/helpers.ts:25` (`enter`) waits for
the page's own decision (`data-intro`) and, when the intro is shown, turns the mouse wheel, which is one of the
visitor's ways out. Not a click and not Escape: under Playwright both count as a gesture that starts the audio
context, and the sound tests count contexts. Tests about the intro itself open with `storageState: WITH_INTRO`
and are left alone. `e2e/nginx.spec.ts:97` and `e2e/csp.spec.ts:65` were updated the same way.

Consequences to know:

1. After the intro closes, focus is on `<main>` (the existing, asserted behaviour). So on a desktop load the
   header is reached with Shift+Tab. The "first Tab is the skip link" tests run where there is no intro (reduced
   motion, phone); `e2e/site.spec.ts:163` asserts the after-intro path.
2. Back navigation to the home page starts at the top with the intro. A page restored from the back/forward cache
   is not a load: no intro, and the scroll is where it was.
3. `#home` and `#main` count as the top. This is my reading: the seal and "Back to top" leave `/#home` in the
   address bar, and a refresh there should still show the intro.
4. An unknown hash counts as a deep link (no intro).
5. The brief's example `/#knowledge` is not an id on the page (Knowledge is `#star-map`, with `#skills` and
   `#tech` inside it). I tested the real ids and did not add a new one.

## Part D: the bigger icy breath

- `src/magic/MagicRig.ts:986`: the reach is 2.2 x his height (was 1.1): twice as long.
- `src/magic/MagicEffects.ts:312-343`: a wider cone; a small, short-lived blue-white core at the mouth
  (`--color-on-blue`), a light blue haze about two thirds of the way, sparkles and small flakes to the end. Blue
  and its two pale tints only.
- `MagicEffects.ts:216-223`: pools 48 snow + 72 sparkle + 128 glow = 248 at the most, scaled to the budget passed
  in; `MagicRig.ts:169` passes 120 on a phone and 700 otherwise. Still three draw calls.
- Time is unchanged: 0.63 s of emission and at most 0.55 s of life = 1.18 s. The A4 deadline holds. The breath
  sound is unchanged (1.15 s), it still fits.

Measured at the peak (`docs/revamp/redesign/stage2a/round6-numbers.json`, written by
`e2e/round6-shots.spec.ts`, headless Edge on this PC):

| | Extra draw calls | Particles alive | A particle was alive for | Budget |
|---|---|---|---|---|
| 1440 light | 4 | 140 | 1105 ms | 8 and 700 |
| 1440 dark | 4 | 133 | 1099 ms | 8 and 700 |
| 390 light | 3 | 47 | 1095 ms | 3 and 120 |
| 390 dark | 3 | 52 | 1078 ms | 3 and 120 |

Shots, opened and looked at: `round6-breath-1440.png`, `round6-breath-390.png` and their `-dark` pairs, in
`docs/revamp/redesign/stage2a/`. The first light shot looked like a navy clump; the haze was made lighter and the
core brighter, and it was shot again. The budget tests are `e2e/magic.spec.ts:2473` (desktop) and `:2539`
(phone).

## Part E: hero logos 1.3x

| Depth | Old at 1440 | New at 1440 | Old on phones | New on phones |
|---|---|---|---|---|
| near (`.hero-tok`) | 34 px | 44 px | 24 px | 31.2 px |
| mid (`.hero-tok-mid`) | 30 px | 39 px | 22 px | 28.6 px |
| far (`.hero-tok-far`) | 40 px | 52 px | 26 px | 33.8 px |

`src/styles.css:1006-1016` (phones) and `:1201-1207` (from 44rem). The two logos a phone keeps are a mid and a
far one: 28.6 and 33.8 px.

Positions kept, except three nudges (`styles.css:1072-1090`), each for a measured clash at the new size:

- `.tok-7` left 81 % to 88 %, `.tok-8` left 84 % to 89 %: at 1024 TypeScript was 3.1 px inside the "Pet Frosty"
  control and 11.1 px inside Frosty; Claude was 13.7 px inside Frosty.
- `.tok-10` from 77 % / 70 % to 75 % / 77 %: Node-RED overlapped React by 14.4 px at every desktop width.

After the nudges no gap is under 8 px at 1024, 1100, 1440 and 1920; phones were clear already. Brand colours,
the depth blur and the 0.85 opacity floor are untouched.

Tests (`e2e/site.spec.ts`):

- `:373` size assertion: the old exact sizes per depth `[40|30|34]` became `[52|39|44]` (range 36 to 54).
- `:617` phone sizes: `[22, 26]` became `[28.6, 33.8]`.
- New, `:647`: `hero logos at <1024|1440|1920|390|320>px touch no text, no control, no star, no character and no
  other logo` (4 px least gap; the characters' boxes come from the 3D hook on desktop and from the stills on
  phones).

Shots, opened: `owner-1440-hero-logos.png`, `owner-390-hero-logos.png` and their `-dark` pairs.

## Part F: the section menu removed

- `src/components/SiteHeader.tsx` (whole file, 60 lines now): the seal (a link to `#home`, named
  "SH, Safwan Hakim, back to top"), the speaker button, the dark mode button and "Start a project". No `<nav>`,
  no list, no Menu button, no panel, no focus loop, no scroll lock.
- `src/styles.css:457-586` ("header: four stickers, no menu"): on phones the two toggles are in the bar, 44 px;
  the bar is solid with a hairline.
- Removed with it: the menu state in `src/store/ui.ts` (`menuOpen`, `setMenuOpen`) and the nav and menu rules
  in the stylesheet. `src/content/sections.ts` keeps its list; its `short` words now feed the chapter labels
  only. `--duration-menu` stays (the intro's backdrop uses it, `styles.css:1652`).
- Every section id is kept. The skip link is still the first element (`src/App.tsx:15`).

New tests (`e2e/site.spec.ts`, describe "navigation", line 113):

| Asked | Test |
|---|---|
| No nav list and no Menu button at 1440 and 390 | `:120` |
| Tab order: skip link, seal, toggles, button | `:139` (1440 without the intro, 390 as a phone); `:163` after the intro |
| Toggles in the bar at 320 and 390, 44 px, no overlap, solid bar with hairline | `:181` |
| Deep links land | `:228` (every section id, `#skills`, `#tech`), `:249` (phone), `e2e/motion.spec.ts:118` (with Lenis) |
| The seal | `:267`, `e2e/a11y.spec.ts` "phone header" |

Tests replaced or removed, and what holds their coverage now:

| Old test | What happened | Coverage now |
|---|---|---|
| `site.spec` "desktop nav links scroll to their sections" | removed (no nav) | `:228` deep links for every id; `:267` the seal, "Back to top" and the hero link |
| `site.spec` "mobile menu opens and closes with the keyboard and Escape" | removed (no menu) | `:120` no Menu button; `:139` tab order on a phone; `:181` the toggles in the bar; `:249` phone deep links |
| `site.spec` "skip link moves focus to the main content" | kept, now opens without the intro (reduced motion) | same assertions; `:163` covers the after-intro path |
| `motion.spec` "nav anchors land on their sections and move focus there" | replaced | `motion.spec:97` (the links that are left glide and move focus) and `:118` (a deep link to each section, with Lenis) |
| `motion.spec` skip link test | kept; reaches the link with Shift+Tab after the intro | same assertions |
| `magic.spec` "nav links jump straight to their section" | replaced | `magic.spec:511` (the hero link and a hash jump) |
| `magic.spec` "return visit ... gets no intro; the dragon lands in the hero; Replay the magic..." | replaced: a return visit now gets the intro | `magic.spec:308` (after the intro is skipped: the same landing and replay) and the part C tests |
| `a11y.spec` "mobile menu: the brand link closes the menu, releases the page and lands at the top" | replaced | `a11y.spec` "phone header: the seal lands at the top from deep in the page; nothing on the page is inert and there is no menu" |
| `sound.spec` "phone, 390px: not in the header bar; in the menu as a pill ..." | replaced | `sound.spec:258` (the icon button in the bar, 44 px, remembered) |
| `sound.spec` server HTML test | updated: one button, not two | `sound.spec:300` |
| `sound.spec` header tests at 1024 and 1440 | updated: the nav part is gone | `sound.spec:189` (seal, speaker, dark mode, button on one row; no nav) |
| `potions.spec` the test whose title ended "no Skills link" (both menus) | replaced | `potions.spec:170` (no link to a Skills section anywhere on the page, 1440 and 390) |
| `potions.spec` "the nav at 1024px still fits on one line, clear of the seal and the button" | replaced | `potions.spec:183` (the header at 1024: seal, toggles, button, clear of each other) |
| `dark.spec` header tests and phone test (written earlier in this round, with the menu) | updated | `dark.spec:314`, `:374`; the contrast walk no longer opens a menu |
| `tests/content.test.tsx` nav labels | updated: the plain words are checked on the chapter list | `content.test.tsx:288-297` (no `<nav`, no `mobile-menu`, chapters consecutive) |
| `screenshots.spec`, `stage2a-shots.spec` menu steps | replaced by header shots and the header order of four | the same files |

No assertion was weakened or skipped. Where an owner decision made one obsolete it was replaced as listed.

Shots, opened: `round6-header-1440-light.png`, `-dark.png`, `round6-header-390-light.png`, `-dark.png` (the bar
down the page). The `-top.png` variants (the header floating at the very top) were written too; I opened the
1440 pair, not the 390 pair.

## Each criterion: proven, read, or not checked

| Criterion | State |
|---|---|
| A1, limiter, A2, A3, A4 | proven: red then green, tests above |
| A5 | proven by test (first try red for a test-aim reason, then green) |
| A6 | read only |
| B (see the dark mode report) | proven by `e2e/dark.spec.ts` and the shots; fog colour read, not sampled |
| C | proven by tests |
| D budgets and time | proven (numbers above, asserted in the shots spec and in `magic.spec`); the look checked on shots only |
| E sizes and gaps | proven by tests at five widths; looked at on shots |
| F | proven by tests; looked at on shots |
| How the sounds sound | **not checked**: nobody has heard them |
| Real phones, Safari, a real slow device | **not checked** (headless Edge only, by the rule) |
| Docker image, nginx in a container, `e2e/nginx.spec.ts` (two tests changed) | **not run** (coordinator's step) |

## Assumptions and guesses (mine)

1. `#home` and `#main` are "the top" for the intro (part C, 3).
2. A6 covers the breath only.
3. "Phone menu" in the dark shots list: the menu no longer exists, so the phone header is shown in its place
   (`dark-390-11-header.png`).
4. The seal's name "SH, Safwan Hakim, back to top" was confirmed by the coordinator.
5. The make-up gain of the compressor (1.4825) was measured in Edge. Another browser's compressor may differ a
   little; then the level differs by a fraction of a dB. Not verified elsewhere.

## Problems seen outside the task (listed, not fixed)

- On a phone the round chat button passes over body text while the page scrolls (it was so before this round).
- Old shots of the removed menu are still in the folder from earlier rounds:
  `docs/revamp/redesign/stage2a/round5-header-390-menu.png` and `stage2a/phone-03-menu-open.png`. They are
  history; I did not delete files from earlier rounds.
- `deploy/Dockerfile.git` and the round 5 part of `art/manifest/provenance.md` are changed in the working tree
  from earlier rounds, not by this one (this round only added "Dark mode button (round 6)" to the provenance).
- `docker ps -a` at the end: `portfolio-check` (up, healthy, not touched by me), six `makanbuddy-*` and four
  `binaqi-*` containers (other projects, not mine). I started no container and no preview server; Playwright's
  own `webServer` served `dist/` on 4173 and stopped with each run. Nothing extra from this round.

## Scratch files

Removed from the session scratch folder before reporting: the build, red, green and e2e logs, one probe
screenshot and two small search scripts. Nothing of this round is left outside the repo. In the repo the round
adds only what is listed here; `test-results/` is Playwright's own output folder.

## Weakest part

The intro on every load together with focus. After every desktop load the focus lands on `<main>`, so a keyboard
visitor meets the header only by going back with Shift+Tab, on every visit and no longer only the first. It is
the asserted behaviour and nothing is unreachable, but it is the part an accessibility reviewer is most likely to
question. Second: the breath's look. It was judged on four headless screenshots; the pools are ring buffers, so
on a busy frame the bright core is not guaranteed to be drawn over the haze. Third: the sounds have still not
been heard by anyone, and they are now louder.

Security gate: PASS. No dependency, no network call, no new input path. `public/theme-init.js` is same-origin,
reads one fixed `localStorage` key in a try/catch and sets one attribute; the CSP is unchanged (`script-src
'self'`, `style-src 'self'`), no inline script or style was added, and the CSP specs are green. No secret in the
diff.
Review: FIXED 3 (a refresh on `/#home` skipped the intro; a blank line at the end of `src/graph/palette.ts`; two
stale comments in `src/motion/scroll.ts`). OPEN 0.
