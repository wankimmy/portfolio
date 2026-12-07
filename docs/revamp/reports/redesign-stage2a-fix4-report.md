# Redesign stage 2a, fix round 4: report

Date: 2026-12-07. Branch `revamp/magic-of-engineering`, base f79ad03a, nothing committed or pushed.
Model: Claude Fable 5.2 only (one worker, no helpers).
Scope: the five items of the round 4 brief, plus the two owner additions sent during the round
(msg_f468cad89ede: Skills merged into the Knowledge tiles; msg_1e9d667eedc1: the potion pop-out).

## Outcome

All five items, the merge and the pop-out are built and tested. Pass signal, all after the last source edit:

| Command | Result |
|---|---|
| `npm run lint` | exit 0 |
| `npm run typecheck` | exit 0 |
| `npm test` | 8 files, 124 tests passed, exit 0 |
| `npm run build` | exit 0, "prerendered 62 pages, sitemap with 61 urls" |
| `git diff --check -- . ':!dist'` | exit 0 |
| `npx playwright test` (run 1) | 182 passed, 28 skipped, exit 0 (3.0m) |
| `npx playwright test` (run 2) | 182 passed, 28 skipped, exit 0 (2.9m) |
| `STAGE2A=1 npx playwright test e2e/stage2a-shots.spec.ts --workers=1` | 11 passed, 1 skipped (Lighthouse, needs `STAGE2A_LH=1`), exit 0 |

The 28 skipped in the normal runs are the shots spec (skipped without `STAGE2A=1`) and the skips that were
there before this round. After the two full runs only test files changed (one count in the shots spec, one
comment in `e2e/graph.spec.ts`); lint and typecheck were run again after them: exit 0.

Shots opened and looked at: `owner-1440-topics.png` (settled, potions open, nine nav links),
`potion-burst-1440.png` (tiles in flight, blue stars over each potion), `owner-390-topics.png`,
`owner-1440-hero-logos.png` ("Talk with my AI" visible beside the round button),
`owner-1440-chat-folded.png` (mid-page at Projects, the round button alone), `desktop-06-header-1024.png`
(nine links on one line, clear of the seal and the button), `owner-390-knowledge.png` (the phone graph with the
new fit). New files: `potion-burst-1440.png`, `owner-1440-chat-folded.png`, `owner-390-chat-folded.png`,
`owner-1440-topics-still.png`, `owner-390-topics-still.png` (reduced motion: potions corked).

## Item 1 (P2): multi-touch on the graph

Changed, `src/graph/GraphView.tsx`:
- `:32` `INTENT_PX = 10`. The pointer-down record carries `pointer` (the id), `over` and `turn`.
- `:101` a pointer that is not primary starts no gesture.
- `:127-128` `onSecond`, a capture listener on the window: a second finger down anywhere on the page ends the
  gesture (`down.over = true`). It is on the window because the second finger often lands outside the stage.
- `:132-134` moves from another pointer, or after `over`, are ignored. The turn starts only once the finger has
  gone 10 px and set off sideways; a finger that set off up or down never turns the graph afterwards.
- `:173` no tap when the gesture was ended by a second finger.

Tests, `e2e/graph.spec.ts` (real touch input through CDP): "a second finger down while the first turns the
graph: lifting them opens nothing"; "a second finger down {on the stage | under the stage, on the page} while
the first turns the graph: nothing turns it further, whichever finger moves"; "a finger that sets off up or
down never turns the graph, also when it goes sideways after that".

Red (unfixed code):
```
no topic opened (the second finger was on festivent)   Expected: 0   Received: 1
the first finger moves on with a second one down (az -2.852 -> -1.222)   Expected: < 0.01   Received: 1.62978775071349   (on the stage)
the first finger moves on with a second one down (az -2.858 -> -3.037)   Expected: < 0.01   Received: 0.17862095513714094   (under the stage)
up first, then sideways (az -2.507 -> 3.062)   Expected: < 0.005   Received: 0.7144588471155624
```
Green: in both full runs above.

## Item 2 (P2): calm dragon rechecked on layout changes

Changed, `src/magic/ScrollDirector.ts`:
- `:97` `RELOOK_MS = 200`; `:186` the debounce: one recheck once the sizes have held 200 ms.
- `:213-215` one `ResizeObserver` on `document.body` and every `[data-magic-avoid]` (the chat widget).
- `:944-949` it also watches his current seat (perch or rest ledge), swapped when he moves.
- `:991-992` disconnected in `dispose()`.
`src/magic/MagicRig.ts` needed no further change this round (the recheck goes through the director's existing
refresh path).

Tests, `e2e/magic.spec.ts`, "fix round 4": "2. the chat hint opens over him on a calm page, then folds away: he
stays in view and off the widget"; "2. the page grows above his perch with no resize and no refresh (late
content): he is drawn on his perch where it is now".

Red (unfixed code):
```
in view and off the widget after the hint opened   Expected: "ok"
Received: "|rest|home box 905,479 163x144 viewport 1440x900 header 86 inView true feet true over [Talk with my AI]|over the widget true"
his feet went down with the perch   Expected: "ok"
Received: "feet {"dx":98,"dy":-100,"top":545} against {"dx":98,"dy":-10,"top":455}"
```
Green: in both full runs. Note on the second test: my first version of it expected the wrong spot (it was red by
11 px after the fix too). A probe showed a plain window resize puts him at the same spot, so the test now says:
within 20 px of where he was on the perch, and a window resize after that moves him less than 2 px.

## Item 3 (P2): graph camera damping tail at low frame rates

Changed, `src/graph/GraphScene.tsx`:
- `:34` `DAMPING = 0.09`; `:632` `controls.dampingFactor = 1 - (1 - DAMPING) ** (delta * 60)`: the glide is
  timed by the clock, the same length at 8 frames a second as at 60.
- `:763` `cooldownTime` 6000 to 4000 for the precomputed layout, so the physics after a node drag also stops
  inside 5 s by the clock.

Test, `e2e/graph.spec.ts`: "a drag on empty space at a few frames a second: 5 s after the release the camera is
still and no frame is asked for" (frame rate throttled).

Red: `frames asked for from 5 s to 6.5 s after the release   Expected: 0   Received: 12`. Green: both full runs.

## Item 4 (P3): phone graph refit

Changed:
- `src/graph/framing.ts:95` new `fitTurn`: the view from far enough that every topic stays inside the stage when
  the camera turns all the way round about the point it looks at. `:154` `framePortrait` now takes, from each
  height (40 to 70 degrees up), the side that fills the stage best, sets it back with `fitTurn`, and keeps the
  one that covers the most. `:24` `TURN_MARGIN = 0.92`.
- `src/graph/GraphScene.tsx:309` `reframe()` and `:689`: the camera is fitted again when a stage that is, or
  was, taller than wide changes shape (phone turned, narrow window resized). An open topic keeps its framing.

A change of approach inside the round, worth knowing: my first version refitted the camera while it turned.
The first full run then failed the round 3 test "a finger moving sideways turns the graph" on
`it did not zoom` (`Expected: < 0.5, Received: 74.5`): a refit moves the camera in and out. That assertion
stays as it is, so I took the brief's own suggestion instead (fit for all the way round, not for the opening
view only). Now a turn is only a turn. The price: the opening view on a phone is a little smaller and seen from
a little higher than in round 3 (from 60 to 70 degrees up; the cloud covers 0.60 of the stage height and 0.77 of
its width, was 0.64 and 0.84). The round 3 limits still hold unchanged (height over 0.55, width over 0.7,
centred, edges within 0.9).

Tests: `e2e/graph.spec.ts` "turned all the way round in eight steps, every topic stays inside the clear part of
the tall stage" and "the phone turned upright and back on its side: the camera is fitted to the new shape each
time"; `tests/graph-ui.test.ts` "turned all the way round about the point it looks at, from the same distance,
every topic stays inside the stage".

Red (unfixed code):
```
how far toward an edge the outermost topic reaches after 1 swipes, turned 0.78 rad: {"x0":-0.95,"x1":0.97,"y0":-0.51,"y1":0.53,"outside":0}
Expected: <= 0.92   Received: 0.965100093133428
topics outside the stage once upright ({"x0":-1.67,"x1":1.76,"y0":-0.89,"y1":0.58,"outside":25})   Expected: 0   Received: 25
```
Green: both full runs; unit tests 124 passed. The new unit test was not run red by itself (it imports `fitTurn`,
which the old code does not have); its red is the e2e line above.

Criterion note: the brief says "inside the stage". The eight-step test asks more: within 0.92 of the way to an
edge (the stage's outer part fades to white), and still over 0.6 of the stage one way, so it cannot pass by
shrinking the cloud to a dot.

## Item 5: the chat hint fold (owner, 2026-12-07)

Changed:
- `src/components/ChatWidget.tsx:32,61,291`: `pastHero` from an IntersectionObserver on `#home`; the hint
  carries `data-folded` once the hero is past, and loses it back at the top. Open, close, focus and messages
  are untouched.
- `src/styles.css:822-863` `.chat-hint`: the fold animates `max-width`, padding, border and colours only, 200 ms
  on the site's expo-out; folded it is `visibility: hidden` (no focus). Under reduced motion it is instant. No
  style attribute.

Tests, `e2e/site.spec.ts`: "the chat hint at {1440|768}px: shown in the hero, folded into the round button past
it, back at the top" (also: what the fold animates, the ease, and the chat opening from the round button with
focus moving into it); "the chat hint under reduced motion: it folds at once"; and the existing hit-test "the
chat button covers no control at ..." extended: from 640 px every topic tile is hit-tested at its centre with
the whole widget in place, at the pictured position and at every 16 px stop of the scroll.

Red (unfixed code):
```
tiles whose centre passes under the chat widget somewhere in the scroll   (1440: 4 tiles, 1024: 5, 768: 7)
what the fold animates   Expected pattern: not /all|transform|translate|scale|rotate|opacity|filter/   Received string: "all"
the chat hint under reduced motion: expect(locator).toBeHidden()   Received: visible
```
Green: both full runs.

## Owner addition 1: Skills merged into the Knowledge tiles

- `src/sections/Skills.tsx` deleted; removed from `src/pages/HomePage.tsx`. Knowledge is its title, the graph,
  then the tiles in six groups (`src/sections/Knowledge.tsx`).
- `src/content/sections.ts`: the `tech` entry is gone, so the nav and the phone menu have nine links and the
  chapters run I to IX (Knowledge IV, Projects V, Services VI, Pricing VII, Certifications VIII, Contact IX).
- Anchors: the tile block is `<div id="skills">` and holds `<span id="tech">`, so `/#skills` and the old
  `/#tech` both land on the tiles.
- The Skills stage box is gone with the section; no stage points at a missing element. Its behaviour
  (`STAGE_BEHAVIOUR.tech`, he reads) is kept in `src/magic/choreography.ts` with a comment, so the existing
  unit assertion on it stays and stage 2b can place it again.
- `src/content/skills.ts` is still the source (31 items, three groups, unchanged). New: `SKILL_TOPIC` (`:47`,
  25 skills to their topic id) and `SKILL_ONLY` (`:80`, the six without a topic page, with group and mark).
- The six plain tiles (`Knowledge.tsx:122`): a `span.topic-tile` with `data-skill`, no href, no hover change, not
  focusable. Next.js and Expo in Frontend, WebSocket in Backend, NoSQL and Linux in DevOps, AI chatbots in
  AI & Agents. No topic page and no graph node was added.
- Marks: Next.js `#000000`, Expo `#1C2024`, Linux `#FCC624` from Simple Icons 15.22.0 (`src/content/logos.ts`);
  WebSocket, NoSQL and AI chatbots carry Lucide line icons (`plug-zap`, `database`, `bot-message-square`) in
  their group colour, because none of the three is a brand. `art/manifest/provenance.md` and
  `public/third-party-notices.txt` updated (`database` is one of the Feather-derived icons).
- Matching, as asked: of the 25, 24 match a topic by exact name. The one that does not: **Hostinger**, shown as
  the topic tile "Hostinger / VPS" (the brief named this one). No other item is without an exact match.
- A bug found on the way and fixed, because "/#skills lands at the tiles" depends on it:
  `html { scroll-behavior: smooth }` made the browser's jump to a hash on load a slow glide, and Lenis starting
  cut it short, so a deep link far down the page never arrived (true for every far section before this round
  too). The CSS rule is removed (`src/styles.css:151`); Lenis is the smooth scrolling once it runs. Side effect:
  an anchor clicked before Lenis has started, or with no Lenis at all, now jumps at once.

Tests: `e2e/potions.spec.ts`, first describe (no Skills section or heading, order title, graph, tiles; chapters I
to IX; no `[data-stage="tech"]`; `/#skills` and `/#tech` land at the tiles at 1440 and 390, motion on and
reduced; a deep link is not pulled back once the visitor scrolled away; nav and phone menu without Skills; nav
at 1024 on one line; every skill once with six plain tiles; Tab passes the plain tiles), and
`tests/content.test.tsx` "skills merged into the Knowledge topic tiles" (three tests).

Red: all 20 tests of the spec at that time failed on the unmerged build (for example
`nav links   Expected: 9   Received: 10`, `Expected length: 66   Received length: 0`,
`/#skills lands at the tiles   Received: "no #skills"`). The four "motion on" landing tests were red before the
CSS fix: `Expected: "at the tiles"   Received: "tiles top 1343, header 86"` (1440) and `"tiles top 2626,
header 69"` (390). After it, 40 of 40 passed with `--repeat-each=4`. Green: both full runs.

## Owner addition 2: the potion pop-out

- `src/components/Potion.tsx` (new): an inline SVG sticker, three bottle shapes over the six groups, 2 px ink
  outline that keeps its width, hard ink shadow, liquid in the group colour, a cork, five small blue stars.
  `aria-hidden`, no text, no style attribute, drawn in code (provenance noted). 56 x 84 px, 44 x 66 px on phones.
  The group's name is the potion's label: the `h3`, a tilted sticker in the serif.
- `src/motion/potions.ts` (new), started from `src/motion/sections.ts:244`: an IntersectionObserver per group.
  When a group not seen yet comes into view the cork pops, the stars puff, and the tiles fly from the bottle
  mouth to where they already stand (FLIP with transforms and opacity only), staggered, a little past and back
  with a small tilt that settles. Once per page load for each group. Longest burst 2.2 s from 48rem, 1.4 s on
  phones; then every inline value is cleared and the group is `data-potion="open"`.
- Rules kept: the tiles are in the server HTML in their final places; nothing changes layout (CLS 0 measured);
  links, order and text unchanged; no burst under reduced motion, with Save-Data or without JavaScript (potions
  stand corked, tiles in place); never tied to scroll position, never blocks scroll; hover is still a colour
  change only; no new dependency, no external asset.
- Three decisions of mine:
  1. A group already on screen when the motion layer starts (a deep link to `/#skills`) keeps its tiles
     visible; only its cork pops. Tiles a visitor is looking at are never hidden.
  2. A tile that takes keyboard focus before its potion popped is shown at once, with its group.
  3. The landing uses `back.out(1.3)` for the overshoot the owner asked for. That is an exception to the site's
     one-ease rule, noted in `.bossku/DESIGN.md`.
- Two regressions the first full run showed, both fixed in the source, not in the tests:
  1. Frosty picked his rest while tiles were in flight, and sat where a tile then landed ("rests in view at
     #skills ... over [Bossku Superpowers]", and 124 still frames over text in the every-frame test). While a
     group is bursting its whole list now counts as taken ground (`ScrollDirector.ts`, `SOLID`).
  2. The reduced-motion check "nothing is hidden or moved on load" saw the hidden stars and the shadow's
     transform attribute. The stars are `display: none` outside a burst, and the shadow is a nested `<svg y="4">`.
     Waiting tiles are hidden by the stylesheet (`[data-potion='corked'] .topic-tile`), so they carry no inline
     style, and an emptied `style` attribute is removed after a burst.

Tests, `e2e/potions.spec.ts`, "the potions": server HTML; no JavaScript; the art; the burst at 1440, 1024, 768
and 390 (every tile's box equal to the reduced-motion layout within 1 px after the burst, CLS 0, no sideways
scroll, burst inside 2.5 s or 1.5 s, once per page load, no canvas frames and no tweens 5 s after entering);
keyboard focus before the pop; tiles on screen at start never hidden; reduced motion and Save-Data: no burst.
Red on the build without the potions (see addition 1); green in both full runs.

## Tests changed, and why

No assertion was weakened, skipped or deleted. Existing tests that changed:

| File and test | Change | Why |
|---|---|---|
| `e2e/site.spec.ts` chapter labels (`:311`) | I to X became I to IX | owner: Skills chapter merged away |
| `e2e/stage2a-shots.spec.ts` chapter labels (`:229`) | the same | the same |
| `e2e/stage2a-shots.spec.ts` keyboard order (`:317`) | header stops 12 became 11 | owner: Skills left the nav (seal, nine links, the button) |
| `e2e/magic.spec.ts:540` | `Land` count at least 9 became at least 8; the walk has no `tech` | the Skills stage box is gone with the section |
| `e2e/magic.spec.ts:1244`, `:1567` | the scroll stops use `skills` where they used `tech` | the old section's anchor is now the tiles |
| `e2e/magic.spec.ts:1335` | allowed stages lost `tech` | no such stage any more |
| `e2e/site.spec.ts` "the chat button covers no control" | new part for 640 px and wider (item 5); both tile parts wait until no potion is bursting | the brief asked to extend it; a tile in flight is not where it stands |
| `e2e/site.spec.ts` "Knowledge topics" hover part | waits until the tile's group is not corked or bursting before measuring | the same |
| `e2e/stage2a-shots.spec.ts` owner round | hero shot waits 2.4 s (label up); the reduced-motion topics shot is now `owner-*-topics-still.png` | the brief wants the label in the hero shot; the settled pop-out shot takes the old name |
| `e2e/magic.spec.ts` `holdHint` helper | now async | typecheck (TS2322) |

New: `e2e/potions.spec.ts`; the round 4 tests in `e2e/graph.spec.ts`, `e2e/magic.spec.ts`, `e2e/site.spec.ts`;
one test in `tests/graph-ui.test.ts`; three in `tests/content.test.tsx`; one shots test ("round 4: the potion
pop-out mid-burst and settled, and the folded chat button, at 1440 and 390").

## Other files touched

`.bossku/DESIGN.md` (chapters and nav, the Skills section rewritten for the merge, potions, the chat hint fold,
the graph touch and fit rules, no CSS smooth scroll), `src/graph/DetailPanel.tsx` (label "Skills list"),
`src/sections/Hero.tsx` (a comment), `src/content/topicMarks.ts`, `src/content/logos.ts`, `dist/` (rebuilt).

## Not done

- Frosty perching on a potion (optional in the brief, "only if cheap"). It is not cheap: a new stage box in the
  tiles would need its own walk through the Frosty suite. He rests beside the tiles as on any section.
- No topic pages and no graph nodes for the six plain skills (as told).
- The sound effects and the icy-blue fire the owner mentioned for later are not in this round's brief.
- Stage 2b not started; GLBs untouched.

## Assumptions and things only read, not proven

- That `/#tech` should keep working as well as `/#skills` (the brief asked for `/#skills`; the old section's id
  was `tech`).
- Linux's brand colour `#FCC624` is yellow on white: low contrast, used because the rule says the brand hex. The
  mark is decoration beside the name.
- Licences: read from the Simple Icons and Lucide sources and recorded in provenance; not checked by a lawyer.
- The phone graph was checked on the emulated 390 x 844 screen only, not on a real phone.

## Problems seen outside the task (listed, not fixed)

- `dist/` is tracked in git, so every build shows a large diff.
- `docker ps -a` showed a container `sad_bardeen` (image 473b144119ff, "Up 6 seconds") at one look near the end,
  and it was gone at the next. It is not mine: this worker started no container, preview server or dev server.
  At the last look only `portfolio-check` (untouched) and the other projects' own stacks (makanbuddy, binaqi)
  were there. Port 4173 is free.

## Weakest part

The pop-out's hand-off with Frosty. The fix (a bursting list counts as taken ground) covers the case the suite
found, but it rests on timing: a group that starts to burst just after he has chosen his spot could still drop a
tile under him. I could not make that happen (the lists are solid from the first frame of a burst, and he only
looks for a rest once the page has stood still), but no test forces that exact order. Second: the phone graph's
opening view is now a little smaller than in round 3, the price of a turn that never zooms. If the owner
prefers the bigger opening view, the other way is a camera that moves in and out as the graph turns, and then
the round 3 assertion "it did not zoom" has to change.

Security gate: PASS (front-end only; no new dependency, no new external request, CSP unchanged and its tests
green; no secrets touched).
Review: FIXED 8 (the eight failures of the first full run after the merge, all fixed and green in two runs).
