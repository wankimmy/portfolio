# Stage 2a fix round: report

Worker: Claude Fable 5.2 (one model, no helpers). Branch `revamp/magic-of-engineering`, base f79ad03a, nothing
committed or pushed. Date: 2026-12-07.

Scope: review findings 1 to 7, the nginx test item, then the five owner items sent during the round (follow
flight, hero logos, Languages section, graph without its box, footer logos).

## Pass signal (final code, run after the last source edit)

| Command | Exit | Summary line |
|---|---|---|
| `npm run lint` | 0 | `eslint .` (no output) |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json --noEmit` (no output) |
| `npm test` | 0 | `Test Files 8 passed (8)`, `Tests 113 passed (113)` |
| `npm run build` | 0 | `prerendered 62 pages, sitemap with 61 urls` |
| `npx playwright test` | 0 | `115 passed`, `26 skipped` (1.7m) |
| `STAGE2A=1 npx playwright test e2e/stage2a-shots.spec.ts --workers=1` | 0 | `9 passed`, `1 skipped` (Lighthouse, needs STAGE2A_LH) |

The 26 skipped are the env-gated specs (nginx, dev, the shot specs). The last three full default runs were all
green (114, 115, 115 passed). Earlier runs in this round were not: see "Runs that failed" below.

The stage 2a shots run was repeated on the final code (after the last source edit), with port 4173 free before
it. Every screenshot named in this report is from that run.

`npm run build` rewrites `dist/`, which is tracked in this repo, so `git status` shows many `dist/` changes.
The working tree also still holds all of stage 2a uncommitted, so `git diff` cannot separate this round from
stage 2a. The files I touched in this round are listed at the end.

Phone draw calls (`docs/revamp/redesign/stage2a/numbers.json`, 390x844, DPR 2, `renderer.info` through the hook):
`phoneSteady` calls 17, extra 0; `phoneFirstTouchPeak` calls 17, extra 0; `phoneFlightDown` calls 17, extra 0.
Desktop for comparison: steady 18 (extra 1, the die-cut quad), flight up 19 (extra 2).

## Review findings

1. **About anchor left Frosty off screen.** About has a second perch on its chapter label
   (`src/sections/About.tsx:35`, `src/styles.css:914`); the director takes the perch that is on screen
   (`ScrollDirector.ts:265` `landing`). Since the follow flight he also never waits out of sight. The
   `scrollToPerch` rescue is gone from the nav test. Proof: `e2e/magic.spec.ts:393` (nav jump to Projects, then
   About: settled, shown, scrollY unchanged), `:982`, `:1001`.
2. **Stale pending perch.** `request()` forgets a wait for another section (`ScrollDirector.ts:426`). Proof:
   `e2e/magic.spec.ts:1025` (reversal in the air), `:1047` (rewritten, see "Tests changed").
3. **Off-screen busy wizard kept the canvas rendering.** `scripted` counts the wizard only while he is seen
   (`MagicRig.ts:692`). Proof: `e2e/magic.spec.ts:1092`.
4. **Lenis did not cancel on an exact landing.** `settleHere` calls Lenis's own `reset()`
   (`src/motion/scroll.ts:106`). Proof: `e2e/motion.spec.ts:149`.
5. **Phone die-cut pass.** No screen pass on phones and the low tier (`MagicRig.ts:122`); the ink edge is a
   rim term in the characters' own material (`DieCut.ts:184`). Proof: `e2e/magic.spec.ts:1139` (extra 0 at rest,
   a flight within 3) and the numbers above.
6. **Non-token colours.** Lights and the orb read palette tokens (`src/magic/palette.ts:18`). Proof:
   `e2e/magic.spec.ts:1174`.
7. **Header overlap at 1440.** Past the top the header box is a solid white bar with a `--line` hairline
   (`src/styles.css:540`, `SiteHeader.tsx:65`). Proof: `e2e/site.spec.ts:63` (transparent at the top, white and
   hairline when scrolled, every rect identical in both states) and `desktop-07-header-scrolled.png`.

## Coordinator item: nginx intro test

`e2e/nginx.spec.ts:99`: the test now opens its own context with `storageState: { cookies: [], origins: [] }`
and closes it. Not run against the container (as told); `--list` parses it, lint and typecheck pass.

`csp.spec.ts:65`: it already opens a first-visit context (`storageState: FIRST_VISIT`), so the storage cause
cannot hide its intro. I did not reproduce its one failure. My guess, not verified: the intro gives up on a slow
first load (`INTRO_LOAD_MS = 7000`, `src/magic/MagicHost.tsx:28`), which a cold container can hit.

## Owner items

### 1. Follow flight (top priority)

Cause confirmed as the coordinator described: he stayed attached to the old box and the flight began only after
the settle time, off screen.

Now (`src/magic/ScrollDirector.ts`): when the page scrolls and his box is about to leave the visible area, or
reach the chat widget, he takes off (`takeOff`, :300) and flies in screen space (`fly`, :329): a lane at the
side, 124 px tall (68 px on phones), lag, bob, pitch and bank from the scroll speed. The renderer moves him by
exactly what his drawn box sticks out, every frame (`MagicRig.ts:771`), and starts the flight itself the frame an
edge would cut him (`rescue`, `MagicRig.ts:760`). When the scroll has slowed (under 320 px/s for 0.12 s) he lands
on the wanted section's box, else on the nearest one in view (`inView`, :279), and moves on to the wanted one
when it shows (`seek`, :641). A landing whose box scrolls away returns to the flight. A take-off refused by a
critical scene goes as soon as that scene ends. Reduced motion: no flight.

Proof (default suite):
- `e2e/magic.spec.ts:1332` desktop 1440x900: wheel 3 x 300 px per turn (every third turn waits 1.6 s) from the
  top into the Star Chart and back. Every frame drawn while the page scrolls is sampled: visible, box inside the
  viewport, below the header. More than 200 frames each way, more than 60 of them in the follow flight.
- `e2e/magic.spec.ts:1373` phone 390x844: the same with a finger-like scroll.
- Red first: my first builds of this test failed on the way up with 8 hidden frames (he rested where the
  landing pose reached the chat widget). The pre-fix build was not run against this test; the coordinator's
  own reproduction is the "before".
- Frames, all ten opened from the final run: `flight-01-down.png` to `flight-04-down.png`, `flight-05-up.png`
  to `flight-08-up.png`, `flight-phone-01.png`, `flight-phone-02.png` (the test asserts `visible` at each).
  What I saw: he is whole, on screen and under the header in all ten. In 02 to 06 he is in the side lane or on a
  box, clear of the words. **In `flight-01-down.png` (1440) he crosses the About headline ("company", "that
  are") just after take-off from the label perch, and in both phone frames he flies over words** ("that", "for";
  "Management"). These are flight frames, not rests, but they are the least tidy ones: look at them.

Two choices of mine, please check with the owner:
- **Narrow screens (under 1280 px).** There is no free lane beside the text, so he flies over words. Hovering
  there would break "never rests on text", so 1.8 s after the scroll stops with no box in view he flies on to
  the wanted section's box and waits there (possibly off screen), and comes back in with the next scroll
  (`LANE_FREE_PX`, `HOVER_MS`, :93; test `e2e/magic.spec.ts:1415`, not shown red). From 1280 px he keeps
  hovering beside the page, and the canvas keeps rendering while he does.
- **Phones now fly between all section boxes** instead of popping ("the same logic, smaller").

### 2. Hero logos

Twelve logos replace the words (`src/sections/Hero.tsx`, `src/components/Logo.tsx`, `src/content/logos.ts`,
`src/styles.css:689`). Simple Icons paths, CC0, no dependency: 15.22.0, except AWS and LinkedIn from 12.4.0
because 15.22.0 returns 404 for both (checked). Provenance in `art/manifest/provenance.md`. Nothing is missing,
so nothing stayed as text; "Claude Code" uses the `claude` mark. Colour: the three word greys, blue on Laravel
and React. Sizes at 1440: 34, 30 and 40 px by depth. Names: one visually hidden line in the hero. One logo
(Nuxt) moved so it does not touch the facts text. Proof: `e2e/site.spec.ts:238`; `owner-1440-hero-logos.png`,
`owner-390-hero-logos.png` (opened; the 1440 one from the final run, the 390 one from the run before the last
two edits, which did not touch the hero; the phone keeps two, as it kept two words). The grey logos are faint
at 1440 by design (the old words' greys); say so if the owner wants them stronger.

### 3. Languages section

`src/sections/Languages.tsx`, id `languages`, chapter II The Three Tongues; later chapters now III to X
(`src/content/sections.ts`). Three sheets from `profile.languages` with 你好, Hello, Apa khabar and `lang`
zh-Hans, en, ms. No levels or flags. The Languages row left About. Perch on the first sheet's top edge (on a
phone the sheets stack, and only the first has free room above). **Nav: Languages is in the bar.** Measured at
1024: one line, no overflow, 11 px and 13 px clear of the seal and the CTA. Tight, so worth a look.
Proof: `e2e/site.spec.ts:277` (also checks the Chinese glyphs take full width in Edge);
`owner-1440-languages.png`, `owner-390-languages.png` (both opened from the final run: he sits on the first
sheet's top edge, above 你好, touching no words; on the phone he sits between the heading and the first sheet).

### 4. Knowledge graph without the box

`src/graph/KnowledgeGraph.tsx:601`: no ring, radius or fill; the two control bars lost their side padding on
the page and keep it in fullscreen. Class names only, no graph logic. `e2e/graph.spec.ts` needed no change and
passes in the full run. Proof: `e2e/site.spec.ts:300`; `owner-1440-knowledge.png`, `owner-390-knowledge.png`
(opened).

### 5. Footer logos

`src/sections/Contact.tsx:12`, `src/styles.css:1081`: the Sections and Elsewhere lists are gone; three round
52 px stickers (ink on white, hard ink shadow, white on blue on hover) with the hrefs from `contact.ts`, new tab,
`rel="noopener noreferrer"`. Replay the magic sits beside them; the name line is unchanged. Proof:
`e2e/site.spec.ts:314`; `owner-1440-footer.png`, `owner-390-footer.png` (opened). Both shots are taken under
reduced motion, where the Replay button is hidden by design, so **the Replay button beside the logos is proven
by the test, not by a screenshot.**

## Tests changed (existing assertions), each because the behaviour itself was changed on request

- `magic.spec.ts` `insideStage`: in the follow flight only "whole, on screen, under the header" applies; the
  feet-in-box and no-text rules still apply at rest. This is a weaker rule for flight frames.
- `magic.spec.ts:540` (phone walk): renamed; 120 s limit (he flies now, it takes longer); `TakeOff` count 0
  replaced by at least 9 landings.
- `magic.spec.ts:1047`: was "a perch he waited for never fires later" (my own test from this round). He no
  longer waits out of sight, so it now checks: no perch in view, he flies on screen; one jump, one landing;
  nothing sets off in the next 2.5 s.
- `magic.spec.ts:509`: the footer's "Email" text link no longer exists; it uses "Email instead".
- `stage2a-shots.spec.ts`: chapters I to X; 12 header tab stops instead of 11.
- `nav links` test: the rescue scroll removed (finding 1).

## Outside the listed work, changed because the suite must be green

- **Intro wizard could freeze before his first idle beat** (`MagicRig.ts:696`). `magic.spec.ts:180` failed 3 of
  6 alone: the canvas went calm after 5 s while the first beat comes 4 to 9 s in. The intro now stays awake
  until one beat has played. 8 of 8 after. I could not tell whether this predates my round.
- **A rest transition could freeze half way** (lying down at Contact): `dragon.settling` counts as a running
  move (`MagicRig.ts:692`, `DragonCharacter.ts`, `Sequencer.ts`). Surfaced by flight timing.

## Runs that failed during the round

- Before the owner items, two full runs had 2 and 1 failures (30 s timeouts on `magic.spec.ts:897` and my phone
  test; `magic.spec.ts:180`). The phone test got a 60 s limit; `:180` is the intro fix above; `:897` has passed in
  every run since and I did not find a cause.
- After the owner items, one full run had 3 failures, all explained and fixed: `:180`, the "Email" link name,
  and the accent logos' `opacity` tripping the reduced-motion check (now `fill-opacity`).

## Not done, not verified

- Real phone, Safari, Firefox: not checked. Edge only.
- The nginx and CSP specs against the container: not run (coordinator's).
- Lighthouse: not rerun.
- `contactLinks` in `src/content/contact.ts` is now unused; left in place.
- No unit test for the new director logic; it is covered by e2e only.

## Seen, not fixed

- A deep link to `/#about` on load can land short: the browser's smooth hash scroll is cut when Lenis starts.
- The chat pill covers the graph's bottom-right buttons at 1440 (visible in `owner-1440-knowledge.png`).
- `docs/revamp/redesign/` is untracked and contains `ref/`, which must not be committed.

## Files touched in this round

Source: `src/magic/ScrollDirector.ts`, `MagicRig.ts`, `Sequencer.ts`, `DragonCharacter.ts`, `DieCut.ts`,
`palette.ts`, `choreography.ts`; `src/store/magic.ts`; `src/motion/scroll.ts`; `src/components/SiteHeader.tsx`,
`Logo.tsx` (new); `src/content/logos.ts` (new), `sections.ts`; `src/sections/Hero.tsx`, `About.tsx`,
`Languages.tsx` (new), `Contact.tsx`; `src/pages/HomePage.tsx`; `src/graph/KnowledgeGraph.tsx`;
`src/styles.css`. Tests: `e2e/magic.spec.ts`, `site.spec.ts`, `motion.spec.ts`, `nginx.spec.ts`,
`stage2a-shots.spec.ts`. Docs: `.bossku/DESIGN.md`, `art/manifest/provenance.md`, this report, and the images
and `numbers.json` in `docs/revamp/redesign/stage2a/`. This list is from my own notes of the round, not from a
diff (see above), so treat it as "at least these".

Containers after the round (`docker ps -a`): `portfolio-check` only for this project, untouched by me. No
server left running; port 4173 free. Scratch files removed.

## Weakest part

The follow flight's feel. Speeds, lane position, sizes and the landing threshold are my first values, checked
by tests for "on screen" and by ten stills, not by anyone watching it move. On screens from 1280 px he hovers
with the canvas rendering for as long as no box is in view; under 1280 px he can be off screen while the page is
still. A box that sits within about 22 px of the header or the bottom edge is skipped for landing. What would
break it: a section with no box reachable at common scroll stops, or a critical scene that never ends (a refused
take-off waits for it).
