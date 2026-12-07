# Round 7: the four pre-deploy blockers

Date: 2026-12-07. Branch `revamp/magic-of-engineering`, base f79ad03a. Nothing committed, nothing pushed.
Model: Claude Fable 5.2 only (one worker, no helpers, no other model answered).
Task `task_ade6e2507290`, dispatch `ctx_496bcfdf8a95`.

The GPT pre-deploy review said DO NOT SHIP for four items. All four are fixed, each red on the old build and
green on the new one. Two things go beyond the letter of the brief and are marked **Decision** below: read
those first.

## Pass signal (after the last edit)

The last source edit was a comment in `src/magic/sound.ts`; the last file edit before the runs was the
`.bossku/DESIGN.md` text. Everything below ran after both. Afterwards this report was written, and in the
self-review two stale comment lines in `e2e/sound.spec.ts` (`:455`, `:460`: "the nine before it") were
corrected. After that comment edit I reran `npm run lint` (0), `npm run typecheck` (0),
`npx playwright test e2e/sound.spec.ts` (`14 passed`) and `git diff --check` (0); the two full runs below
are from before it.

| Command | Exit | Summary line |
|---|---|---|
| `npm run lint` | 0 | `eslint .`, no output |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json --noEmit`, no output |
| `npm test` | 0 | `Test Files 10 passed (10)`, `Tests 149 passed (149)` |
| `npm run build` | 0 | `prerendered 62 pages, sitemap with 61 urls` |
| `git diff --check -- . ':!dist'` | 0 | no output |
| `npx playwright test` (run 1) | 0 | `279 passed (4.2m)`, `47 skipped`, 0 failed, 0 flaky |
| `npx playwright test` (run 2) | 0 | `279 passed (4.3m)`, `47 skipped`, 0 failed, 0 flaky |

279 is round 6's 268, less the one focus test that was replaced, plus 12 new ones. The 47 skipped are the same
as in round 6 and skip by their own switch (the shot specs, `dev.spec`, and the 9 of `nginx.spec`).

**Not run by me:** `e2e/nginx.spec.ts` (needs the container, the coordinator's step). I did not change it this
round. No Docker build, no deploy, no commit, no push. No dependency added (`package.json` and
`package-lock.json` have no diff).

## 1. The sleeping dragon's answer runs past 5 s

**Cause.** Asleep at Contact his answer was WakeUp (2.4 s at 1.25), the breath, a 1.5 s wait and SleepEnter
(2.5 s): 7.2 s by its own clips. The deadline was "the longer of 4.2 s and the answer plus 0.3 s", so it
followed the answer to 7.5 s.

**Fix.**

- `src/magic/DragonCharacter.ts:54` (`SLEEP_BRISK = 1.9`), `:364-365`, `:392-393`: where his rest is sleep, the
  answer is the whole trip. WakeUp at 1.9 times its speed, the answer, SleepEnter at 1.9 times, and the 1.5 s
  wait is gone for a tap. By its clips: 1.01 + 1.75 + 1.07 = 3.83 s for the breath, less for the sneeze.
- `DragonCharacter.ts:326-329`: the planned length is counted from the posture the answer ends in (it assumed
  "standing", which would have counted SleepEnter twice).
- `src/magic/MagicRig.ts:82` (`ANSWER_MAX_MS = 4300`), `:764`: the deadline is never later than 4.3 s after the
  tap, whatever the clips add up to. One last frame follows it; at 2 frames a second that is half a second
  later, so 4.3 s keeps it inside 5 s.

**Decision (mine, beyond the brief): the same answer has a second door, and I closed it too.** A Contact link
that takes the pointer or the focus wakes him (`react('wake')`). It ran the same steps without any deadline. I
measured it red at 8 frames a second: the last frame came 7858 ms after the link took focus. `MagicRig.ts:682`
now gives it the tap's wall clock and deadline, and its wait is 0.8 s (was 1.5 s), 3.83 s in all. It is the
same function and the same budget, so leaving it would have left the defect in place by another entry. Say if
you want it taken out.

**Tests** (`e2e/magic.spec.ts`, in the describe "round 6: the icy breath on a slow device"):

- `:2795`, three tests: asleep at Contact at 60, 8 and 2 frames a second, a tap. No frame is drawn 5 s after
  the tap; at 60 and 8 he really answered (WakeUp, the IceBreath clip for its own time, the flame, the sound
  once, SleepEnter); afterwards he is asleep in `SleepIdle` and the canvas stays calm.
- `:2842`: the link, at 8 frames a second.

| Test | Red (old build) | Green |
|---|---|---|
| tap, 60 fps | `the last frame was drawn 7553 ms after the tap`, limit 5000 | ok |
| tap, 8 fps | `7545 ms` | ok |
| tap, 2 fps | `7930 ms` | ok |
| link, 8 fps | `the last frame was drawn 7858 ms after the link took focus` | ok |

## 2. Replayed sounds overlap during the fade

**Cause.** A replay faded the old voice for 30 ms and started the new one at once, so both sounded for about
20 ms. The page's own count left a voice out as soon as it was told to stop, and the test read that count.

**Fix** (the brief's first option: the replacement starts after the old voice is disconnected).

- `src/magic/sound.ts:69` (`waiting`), `:258-262`: a sound asked for while a voice of it is still in the graph
  stops that voice and waits.
- `sound.ts:180`: when the old voice has left the graph (`drop`), the one that waited starts (`begin`, `:220`).
- `sound.ts:202`: a stopped voice is cleared 50 ms after the stop (was 80 ms), so the wait is 50 ms at the most.
- `sound.ts:205-210`: muting or a hidden tab also drops a sound that was waiting.
- `sound.ts:213`: the page's count takes every voice in the graph, a fading one included.

**What changes for the ear.** A second click on a potion is heard up to 50 ms later than before. Clicks that
come inside those 50 ms share the voice that follows, so ten clicks in 200 ms are four pops, not ten. Every
click is still counted as answered (`played`).

**Tests.**

- `e2e/sound.spec.ts:433` (ten rapid clicks): it now counts every connected voice two ways: the page's own
  count, and the audio graph's. The spy (`e2e/helpers.ts:298-321`, new fields `buses` and `mostBuses`) counts
  the nodes wired straight into the master at every `connect`, so no moment between two reads is missed.
- `tests/sound.test.ts:271`: ten plays 20 ms apart, checked every millisecond: exactly one voice wired into the
  master at each step, and each voice starts after the one before it has stopped. `:303`: a sound that waited
  does not start after a mute.

| Test | Red (old build) | Green |
|---|---|---|
| `sound.spec.ts:433` | `voices wired into the master after a click`: expected 1, received 2 | ok |

The unit tests were written with the fix and were not run against the old code; the e2e red is the proof.

## 3. Focus after the intro skips the header

**Cause.** With no earlier focus, `focusPage` went to `<main>`, so the next Tab was in the content.

**Fix.** `src/magic/IntroOverlay.tsx:45-68`: with no valid opener, focus goes to the skip link, the first stop
of the page. "Replay the magic" still gets its focus back.

**Decision (mine, beyond the brief): the link is shown only to a visitor who used a key.** The skip link shows
itself whenever it has focus, at the top left, on top of the seal. With the plain fix it appeared there after
every intro, for mouse and wheel visitors too (I looked at the screenshot: a black "Skip to content" pill
covering the seal and half the sound button). So:

- Left with a key (Escape, Enter or Space): the link is focused and shown, as after any Tab.
- Left with the mouse, the wheel or a touch: the link is focused but see-through and lets clicks pass, until
  the first key press, which shows it (`IntroOverlay.tsx:56-67`; which input was last is kept in `byKey`,
  `:137`, `:182`, `:201`, `:206`). Set through the CSSOM, which the CSP allows; no stylesheet change.

Tab order is as asked either way: skip link, seal, sound, dark mode, "Start a project", content. If you want
the pill always shown, delete lines 56 to 67.

**Tests.** `e2e/site.spec.ts:167`, four tests, one per way out: the wizard is clicked (click to begin), Skip is
clicked, Escape, and the wheel (the brief asked for the first three). Each checks focus on the skip link,
whether the link is shown (Escape: yes; the others: no, and a click there reaches what is under it; then yes
after a key), Tab through seal, sound, dark mode and button into `<main>`, and Shift+Tab back to a visible
skip link.

| Test | Red (old build) | Green |
|---|---|---|
| all four | `focus when the intro has gone`: expected "Skip to content", received the text of `<main>` | ok |

Screenshots of the header after each way out were opened: clean after the wizard, Skip and the wheel; the pill
with its focus ring after Escape. A click on the seal under the unseen link reached the seal.

## 4. Scroll restoration off on every home visit

**Cause.** `history.scrollRestoration = 'manual'` on every load of the home page, and the intro on every load
without a hash, Back and Forward included.

**Fix** (the coordinator's rule).

- `src/magic/prefs.ts:35` (`cameBack`): the load's navigation type is `back_forward`.
- `src/magic/MagicHost.tsx:43-44` (`opensWithIntro`): the one decision. A fresh load or a refresh, no deep link,
  not a phone or touch screen, not reduced motion, and the 3D layer can run (no Save-Data, not the low tier,
  WebGL). `:160` uses it for the intro.
- `src/entry-client.tsx:14-25`: only such a load turns restoration off and scrolls to the top, and it hands
  restoration back (`'auto'`) one task after the load event. Every other visit is not touched at all.
- `src/three/capability.ts:13-25`: the WebGL probe is kept, so asking before the first paint and again after
  hydration makes one context, not two.

**Tests** (`e2e/magic.spec.ts`, describe "the intro on every load"):

- `:400`: home, scrolled to Projects, to `/knowledge/laravel/`, Back: no intro, the navigation type is
  `back_forward`, the scroll position is the one that was left, `scrollRestoration` is `auto`, and the layer
  going live does not move the page. Forward and Back again: the same. Then a refresh: the intro, at the top.
- `:439`, three tests: a phone at 390, reduced motion, no WebGL. A refresh down the page: no intro, the scroll
  position is put back.
- `:491`: the four deep-link tests also check `scrollRestoration` is `auto`.
- `:392`: the refresh-at-Contact test checked `'manual'`; that was the defect. It now checks `'auto'` once the
  load is over, and still checks the top and the intro.

| Test | Red (old build) | Green |
|---|---|---|
| `:400` Back | `data-intro`: expected "none", received "shown" | ok |
| `:439` phone, reduced motion, no WebGL | `left to the browser`: expected "auto", received "manual" | ok |
| `:491` four deep links | `a deep link: left to the browser`: expected "auto", received "manual" | ok |
| `:392` | `handed back to the browser once the load is over`: expected "auto", received "manual" | ok |

## Tests changed, and why

| Test | Change | Why |
|---|---|---|
| `site.spec` "1440px, after the intro: focus is on the main landmark, and Shift+Tab walks back..." | replaced by the four tests at `:167` | it asserted the defect (item 3); Shift+Tab back to the skip link is still checked |
| `magic.spec:230` (keyboard focus stays in the intro) | last line: focus on the skip link, was `main` | item 3 |
| `motion.spec:226` (the skip link still moves focus) | the five Shift+Tab presses are gone | focus is already on the skip link; Enter, `#main` and focus on `main` are checked as before |
| `magic.spec:392` | `'manual'` became `'auto'` | item 4, above |
| `sound.spec:433` | counts every connected voice, two ways | item 2 |
| `tests/sound.test.ts:271` | rewritten | it asserted ten voices' worth of sources (80); the rule is now one voice at a time, so four |
| `tests/sound.test.ts:331`, `:352` | a voice is 1 while it fades, 0 once it is out | the count now includes a fading voice |

No assertion was weakened or skipped.

## Each criterion: proven, read, or not checked

| Criterion | State |
|---|---|
| 1. No frame 5 s after a sleep tap, at 60, 8 and 2 fps | proven (red then green) |
| 1. The link wake, at 8 fps | proven (red then green); at 2 fps **not checked** |
| 1. The sneeze from sleep | **not checked** by a test (shorter than the breath by its clips; the same deadline) |
| 1. The Pet button at Contact | **not checked** separately (it calls the same `petted()`) |
| 2. One connected voice at any moment | proven (red then green) |
| 3. Focus and Tab order for click-to-begin, Skip, Escape, and the wheel | proven (red then green) |
| 4. Back: no intro, position restored; refresh: intro at the top | proven (red then green) |
| 4. Phone, reduced motion, no WebGL | proven (red then green) |
| 4. Save-Data | **read only** (the same `capable()` branch as no WebGL) |
| 4. A page restored from the back/forward cache | **not checked** (Playwright turns that cache off); no script runs then, so the page is as it was left |
| How 1 looks (WakeUp and SleepEnter at 1.9 times) | **not looked at**: no screenshot or video of the faster clips |
| How 2 sounds | **not checked**: nobody has heard it |
| Safari, Firefox, real phones | **not checked** (headless Edge only, by the rule) |
| `e2e/nginx.spec.ts`, the Docker image | **not run** (coordinator's step) |

## Assumptions and guesses (mine)

1. The link wake belongs to item 1 (the decision above).
2. A mouse or wheel visitor should not see the skip link pop up over the seal (the decision above).
3. Speed 1.9 for WakeUp and SleepEnter is acceptable to the eye. The director already plays WakeUp at 1.7 when
   he leaves Contact. Not looked at.
4. In browsers other than Chromium, holding restoration off until one task after `load` is enough to stop a
   late restore. Not verified outside Edge.
5. `cameBack()` reads `performance.getEntriesByType('navigation')`. A browser without it gets a fresh load's
   behaviour (the intro), which is what round 6 did everywhere.

## Problems seen outside the task (listed, not fixed)

- A visitor who leaves the home page before its `load` event leaves that history entry on `'manual'`; Back to
  it then shows no intro (correct) but starts at the top. Rare; not fixed.
- The other bursts (`stir()`, 5000 ms) draw their last frame at 5 s plus one frame by design. Only a tap's
  answer and now the link wake have the wall clock and the 4.3 s deadline.
- `docker ps -a` at the end: `portfolio-check` (up, healthy, not touched by me), six `makanbuddy-*` and four
  `binaqi-*` containers (other projects). I started no container and no server; Playwright's own `webServer`
  served `dist/` on 4173 and stopped with each run (nothing listens there now).

## Scratch files

Removed from the session scratch folder before reporting: the red, green, build and e2e logs, the patch
scripts and the probe screenshots. A temporary probe spec (`e2e/zz-probe.spec.ts`) was made twice to look at
the header and deleted both times; it is not in the repo. `test-results/` is Playwright's own output folder.

## Weakest part

Item 3's unseen focus. After a mouse, wheel or touch exit the skip link has focus but is not shown until a key
is pressed. It is what `:focus-visible` does for a mouse click, done by hand because the browser treats a
script's focus after a wheel as a keyboard one. A visitor who uses both the mouse and a screen magnifier will
not see where focus is until the first key. What would break it: anything else that puts `opacity` on that
link, or a browser that sends no `keydown` before moving focus.

Second: item 1 at 2 frames a second leaves about 170 ms of margin (4.3 s deadline, a frame up to 0.5 s later).
It passed in both full runs and in the two earlier ones, but a slower machine under load could push that last
frame past 5 s. Lowering `ANSWER_MAX_MS` to 4200 buys 100 ms more and costs nothing by the clips (3.83 s).

Third: the faster WakeUp and SleepEnter have not been looked at by anyone.

Security gate: PASS. No dependency, no network call, no new input path, no secret in the diff. The CSP is
unchanged; the skip link's two properties are set through the CSSOM (`style.setProperty`), which
`style-src 'self'` allows, and the CSP specs are green. `history.scrollRestoration` and the navigation timing
entry are read and set on the page's own history only.
Review: FIXED 3 (the plain item 3 fix put the skip link's pill over the seal for mouse and wheel visitors; a
stale comment on `Voice.stopped` in `sound.ts`; two stale comments in `e2e/sound.spec.ts`). OPEN 0.
