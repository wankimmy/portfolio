# Stage 2a fix round 2: report

Worker: Claude Fable 5.2 (one model, no helpers, no subagents). Branch `revamp/magic-of-engineering`, base
f79ad03a. Nothing committed, nothing pushed, no new dependency, no GLB touched. Date: 2026-12-07.

Scope: review findings 1 to 9, then the three owner changes sent by mail during the round (hero logos in brand
colours, the Knowledge graph without its bars, the topic list with a mark on every topic).

## Pass signal

| Command | Exit | Summary line |
|---|---|---|
| `npm run lint` | 0 | `eslint .` (no output) |
| `npm run typecheck` | 0 | `tsc -p tsconfig.json --noEmit` (no output) |
| `npm test` | 0 | `Test Files 8 passed (8)`, `Tests 117 passed (117)` |
| `npm run build` | 0 | `prerendered 62 pages, sitemap with 61 urls` |
| `npx playwright test` (run 1) | 0 | `134 passed`, `27 skipped` (1.9m) |
| `npx playwright test` (run 2) | 0 | `134 passed`, `27 skipped` (1.9m) |
| `git diff --check -- . ':!dist'` | 0 | no output besides the LF/CRLF notices |
| `STAGE2A=1 npx playwright test e2e/stage2a-shots.spec.ts --workers=1` | 0 | `10 passed`, `1 skipped` (Lighthouse, needs STAGE2A_LH) (2.7m), one build earlier, see below |

The 27 skipped are the env-gated specs (nginx, dev, the shot specs).

Order of events, stated plainly:

1. Two full Playwright runs were green (133 passed each) on an earlier build (`dist/` SHA-1 `056629dc...`). The
   gated shot spec ran on that build too (10 passed), and the screenshots are from it.
2. My own review of the diff then found one real defect (the focus ring, "Found in self-review" below). The fix
   is one CSS rule and one new e2e test.
3. Every command in the table above was then run again **after that last source edit**, on the final build
   (`dist/` SHA-1 `14fc2665...`): lint, typecheck, `npm test`, build, the full Playwright suite twice (134 passed
   each, one more than before: the new test), and `git diff --check`.
4. The gated shot spec was **not** run again after the fix. The fix only changes what a keyboard-focused graph
   looks like, a state no shot in that spec captures.

Port 4173 was free before and after every run (Playwright's own `webServer` only). I started no preview server,
no dev server and no container. `docker ps -a` after the last run: `portfolio-check Up About an hour (healthy)`,
untouched, plus the makanbuddy and binaqi stacks that were already up; nothing extra.

`npm run build` rewrites `dist/`, which is tracked, so `git status` shows 96 `dist/` entries. Stage 2a and fix
round 1 are still uncommitted, so `git diff` cannot separate this round from them. The files of this round are
listed at the end.

## Findings

### 1. Endless hover and render at 1280px and wider

What changed: when the scroll stops and no box of the section can be landed on, the director now picks a free
spot in view that covers no text and no control, puts an invisible `div.rest-ledge[data-rest-ledge=<section>]`
there and lands on it like on a spare perch. Then the canvas goes calm.

- `src/magic/ScrollDirector.ts:365` `obstacles()`, `:403` `restSpot()`, `:429` `rest()`, `:484` the still-page
  check (`REST_MS`, `:94`).
- `src/magic/MagicRig.ts:291` the `'rest'` event ends the burst `REST_BURST_MS` (3 s, `:53`) after the landing
  starts, in place of opening a new 5 s burst.
- `src/styles.css:407` `.rest-ledge`.

Proof: `e2e/magic.spec.ts:1575` (1440, stop in the middle of About: landing ends under 4 s after the stop, 0
frames asked for between 5 s and 6.5 s after the stop, `data-rest-ledge="about"` present, he takes off with the
next scroll). `numbers.json` `restMidAbout`: 0 frames in 1500 ms after 5 s, visible, at 1440 and at 390.
Screenshot `rest-1440-about.png`: he sits at the right edge of the letter card, on no text.

### 2. Off screen under 1280px while the page is still

Same fallback at every width (the rest spot is looked for in the viewport, so narrow screens get it too). A
safety net (`astray`, `ScrollDirector.ts:461`, `comeBack()` `:469`, kept awake by `MagicRig.ts:836`) brings him
back when he is out of sight on a still page.

Proof: `e2e/magic.spec.ts:1538`, at 1440 and at 390: from the first scroll, with stops of 3.5 s in the middle of
sections, and back up, every sampled frame is checked (more than 1000 frames, more than 600 of them on a still
page): drawn, in the viewport, under the header. The narrow test `:1402` checks the rest spot covers no text.
`insideStage()` (`:68`) no longer counts "hidden" as ok on narrow screens. Screenshot `rest-390-about.png`: he
sits on the lower edge of the letter card, beside the chat button, on no text.

Where he can still be out of sight on a still page (no free spot, he waits at the section's box):

- **Experience on phones, in the middle of an open card.** The card fills the whole screen with text, so the
  screen has no spot that is not text. The 390 test stops at `#languages` there in place of `#experience` for
  this reason (the 1440 test keeps `#experience`).
- **Knowledge at 1440, when the graph fills the screen.** The graph is an obstacle by design (he never covers
  it), and at 86 percent of the screen there is no free spot. Measured with a throwaway check (graph centred,
  page still for 6 s): not visible, sitting at the section's box 63px above the screen, no rest ledge, 0 frames
  asked for in the next 1.5 s. At 390 the same check found him **in view**, on a rest under the graph (the
  phone graph is 70 percent of the screen). There is **no test in the suite** that pins either case.

### 3. The intro stays awake past 5 s

Cause, as read in the code: the calm rule only covered the `live` phase, and an idle beat could start late in a
burst and then hold the canvas awake (a playing beat counts as a scripted move).

What changed: the intro layer waits for its click as a still too (`MagicRig.ts:707`); the wizard's first idle
beat comes 0.8 s after he appears, inside the first burst (`:338`, `WizardCharacter.ts:100`,
`IdleBehaviourScheduler.ts:38`); a beat only starts when it fits what is left of the burst (`:720`, `:357`).
There is no keep-awake.

Proof: `e2e/magic.spec.ts:1633` (waiting intro: first beat at once, no frame 5 s after he appeared) and `:1646`
(no frame 5 s after the intro ended). The existing test at `:180` ("idle and alive") is green with its
assertions unchanged.

### 4. The chat button covers page controls

No chat behaviour changed. The page makes room: the footer has `pb-28` at every width
(`src/sections/Contact.tsx:30`), and the graph's side panel scroll area has `pb-24`
(`src/graph/DetailPanel.tsx:156`).

Proof: `e2e/site.spec.ts:504`, at 1440, 1024, 768 and 390: `elementFromPoint` over every control at the end of
the page and in the open graph panel never returns the chat button. Screenshot `owner-1440-footer.png`: "Back to
top" is clear of the button.

Limit, seen in `owner-1440-topics.png` and `owner-390-topics.png`: the button is fixed, so in the middle of the
page a tile passes under it while the page scrolls ("Eng. leadership", "System design" in the shots). One more
scroll frees it. Only the places that cannot be scrolled clear were fixed and tested.

### 5. Suspected: hidden during a startup take-off refusal and during a late landing

- **Startup refusal: real.** With the old line put back for a moment (`if (this.owed) this.cruise = null`) the
  new test failed: "visible false, home > arrive, Land, cruising false", 5 to 62 ms after the jump. With the fix
  (`ScrollDirector.ts:830`, the take-off stays owed and he keeps his target) it passes. Red then green, and the
  file was checked byte for byte after the temporary line was removed.
- **Late landing: not reproduced.** The reversal test passes with the old line too. So I cannot say the bug
  existed; the test now guards the case.

Tests: `e2e/magic.spec.ts:1706` and `:1718`.

### 6. Resize across the 64rem breakpoint

`src/magic/prefs.ts:33` exports `COMPACT_QUERY`; `src/magic/MagicScene.tsx:34` listens to it, closes an open
intro, and rebuilds the rig with the new mode (`:110`, the rig effect depends on `compact`), so the die-cut pass
and compact mode are decided again.

Proof: `e2e/magic.spec.ts:1735`: one page, 1440 then 390 then 1440. At 390 the phone rules are asserted on draw
calls (no screen pass at rest, a flight within 3 extra calls), and the desktop pass is back at 1440. The call
counts are asserted in the test; I did not copy them into this report.

### 7. Runtime style attributes in `IntroOverlay.tsx`

One line: the `style` props are gone; the positions are written in a layout effect with
`element.style.setProperty` (`src/magic/IntroOverlay.tsx:199`), which the CSP (`style-src 'self'`) allows
because it is a CSSOM write, not a style attribute. `e2e/csp.spec.ts` stays green.

### 8. Hero logo names in `src/content/`

`HERO_STACK` lives in `src/content/logos.ts:144`; `src/sections/Hero.tsx:26` maps over it.
Proof: `tests/content.test.tsx:233`.

### 9. Trailing blank line in `.bossku/DESIGN.md`

Removed. `git diff --check -- . ':!dist'` exits 0.

## Owner changes

### Hero logos in brand colours

- The 12 logos take their hex from `LOGO_HEX` (`src/content/logos.ts:97`), drawn as the `fill` attribute of the
  SVG path (`src/components/Logo.tsx`). No inline style.
- Hex from Simple Icons release data 15.22.0; `aws` (#232F3E) and `linkedin` (#0A66C2) from 12.4.0, the last
  release that carries them. Each one is in the table in `art/manifest/provenance.md` (39 rows).
- Hero hex: Laravel #FF2D20, PostgreSQL #4169E1, Vue.js #4FC08D, Docker #2496ED, Redis #FF4438, Nuxt #00DC82,
  TypeScript #3178C6, Claude #D97757, MQTT #660066, Node-RED #8F0000, AWS #232F3E, React #61DAFB.
- Positions and sizes kept. Depth is size and a soft blur only (`src/styles.css:749`: 0.3px mid, 0.7px far); no
  grey wash, opacity never under 0.85.
- `.bossku/DESIGN.md:60` names the exception in the palette section; the old "never in brand colours" comments
  are updated.
- Proof: `e2e/site.spec.ts:243` (computed fill of every logo at 1440 equals its hex, opacity at least 0.85),
  `:480` (the two phone logos, Docker and React), `tests/content.test.tsx:224` (every hex is in the provenance
  file). Shots `owner-1440-hero-logos.png`, `owner-390-hero-logos.png`.
- Seen in the 1440 shot: the React and Node-RED logos touch (positions kept as told); AWS is dark and small.

### Knowledge graph: only the graph, immersive

- Top bar, bottom bar and the help line are gone (`src/graph/KnowledgeGraph.tsx`). The graph sits outside the
  text column, edge to edge (`src/sections/Knowledge.tsx:75`).
- Height: `clamp(36rem, 86vh, 64rem)` at 1024 and wider, `clamp(26rem, 70svh, 44rem)` under it
  (`KnowledgeGraph.tsx:384`). No frame. The sides fade into white (`.graph-fade`, `src/styles.css:1522`). Depth
  fog in white (`src/graph/GraphScene.tsx:697`).
- Settle-in: one slow turn of 4.2 s (`SETTLE_MS`, `KnowledgeGraph.tsx:53`) when the graph first comes into view,
  then still. Off under reduced motion and Save-Data. Once per page load.
- Kept: drag to rotate, hover labels, keyboard. The help text is a visually hidden paragraph (`:390`) linked
  with `aria-describedby`.
- **Scroll, what was chosen:** the wheel always scrolls the page (no wheel zoom; the `+` and `-` keys zoom). On
  touch screens `touch-action: pan-y` wins, so a finger scrolls the page and the graph does not turn by touch.
- **A click on a node:** it still opens the detail panel (side panel at 1024 and wider, bottom sheet under it),
  and the panel links to `/knowledge/<slug>/`. I read "click a node opens `/knowledge/<slug>/`" as this
  existing, tested behaviour. This is my reading, not a confirmed one: if the owner wants a click to go straight
  to the page, it is a small follow-up.
- No graph data changed. `src/graph/SearchBox.tsx` is deleted (nothing used it).
- Proof: `e2e/site.spec.ts:315` (no combobox, no buttons, no chips, hidden help text, x = 0, full width, taller
  than the old 702px and 80 to 90 percent of 900), `e2e/graph.spec.ts:125` (settle-in under 5 s then still),
  `:701` (no settle-in under reduced motion), `:87`, `:337`, `:689`. Shots `owner-1440-knowledge.png`,
  `owner-390-knowledge.png`.
- Seen in the 390 shot: the graph sits in the lower two thirds of its box with an empty white band above it.

### Topic list with a mark on every topic

- Every topic is a sticker tile with a mark and its name, a real link to `/knowledge/<slug>/`
  (`src/sections/Knowledge.tsx:94`, `.topic-tile` `src/styles.css:705`). The mark is decorative
  (`aria-hidden`), the accessible name is the topic name, hover changes colour only, no inline style.
- **Brand mark, 36 topics** (Simple Icons path in its brand hex): Vue.js, Nuxt, React, TypeScript, JavaScript,
  Tailwind, Bootstrap, Three.js, GSAP, Figma, WordPress, Laravel, PHP, Node.js, Python, Yii2, Claude Code,
  Codex, Cursor, Ollama, Node-RED, Raspberry Pi, MQTT, Arduino, Docker, AWS, Nginx, Cloudflare, Hostinger,
  MySQL, PostgreSQL, Redis, MariaDB, MongoDB, SQLite, Git. (Copied from `src/content/topicMarks.ts`; 36 brand +
  19 icons + 5 monograms = 60 topics.)
- **Line icon, 19 topics** (Lucide 1.88.0, ISC, paths copied in, no package): REST APIs, FPX / e-wallets,
  Queues & jobs, System design, Agent workflows, LLM APIs, RAG / memory, Evals & guardrails, AI coaching, Prompt
  systems, Sensor networks, IoT dashboards, IoT training, CI / CD, Security, Marketplace UX, SaaS product, Eng.
  leadership, Product scoping.
- **Monogram, 5 topics** (the owner's own products, no logo in the repo): Fintech / Fiuu (Fi), Festivent (Fe),
  Bossku Superpowers (Bo), Binaqi (Bi), Putra AI (Pu). No product logo was invented or downloaded.
- Two choices to know about: the **Codex** tile uses the OpenAI mark (Simple Icons has no Codex mark), and
  **Claude Code** uses the Claude mark.
- Proof: `e2e/site.spec.ts:390` (same href and accessible name as before, every tile has a mark, 44px targets,
  hover moves nothing), `:459` (no sideways scroll at 390, 768, 1024, 1440), `tests/content.test.tsx:243` and
  `:260`. Shots `owner-1440-topics.png`, `owner-390-topics.png`.

## Found in self-review, fixed

**The graph's keyboard focus ring was hidden by the new edge fade** (my own regression, WCAG 2.4.7). The ring
was an inset shadow on the viewport; `.graph-fade` lies on top of it and is opaque white at the edges. Seen in a
screenshot with the viewport focused: `:focus-visible` matched, the shadow was set, and no ring could be seen.

- Fix: the ring is drawn on the fade, the top layer (`src/styles.css:1518`). Looked at again in a screenshot: a
  2px blue ring around the whole stage.
- Test: `e2e/graph.spec.ts:481` (keyboard focus puts the ring on the fade, the fade is the last drawn layer, a
  mouse click takes the ring away). The test was not run red against the old rule; by reading, the old rule
  never styled the fade, so its shadow was `none` there.

One nit left as it is: if "reduce motion" is switched on and off again at system level during the 4.2 s
settle-in, `data-settle` stays `turn` (the graph itself stops). Nothing but tests reads that attribute.

## Tests changed, and why

No existing assertion was weakened, skipped or deleted without a replacement. Where a control was removed by the
owner's change, its test went with it and the replacement is named.

`e2e/magic.spec.ts`
- New: `:1538` (x2 widths), `:1575`, `:1633`, `:1646`, `:1706`, `:1718`, `:1735`, `:1785` (teardown frees every
  bone texture of the wizard and the dragon).
- `:68` `insideStage()`: a hidden dragon is no longer "ok" on narrow screens; a rest ledge counts as a place.
- `:755` Skip during the summoning: now two cases, 300 ms (Skip button) and 1500 ms (Escape).
- `:1037` stale target: now also asserts the later of two jumps is where he lands, and that he sits on a rest.
- `:1402`, `:1575`: added "he takes off with the next scroll" (`TakeOff` count).
- `:443` renamed "the graph: the dragon never covers the panel or the graph". It opens Laravel from its tile.
  The explore and fullscreen parts are gone with those buttons.

`e2e/graph.spec.ts`
- Removed with their controls: the search test, the category chips test, the explore-button zoom test, the
  fullscreen toggle test.
- Replacements: `:87` wheel scrolls the page and `+` zooms (was: explore zoom); `:246` opening and closing a
  topic 5 times never remounts the graph or leaks listeners (was: fullscreen toggled 5 times, same leak check);
  `:337` a 45px drag turns the camera and the wheel scrolls again after (was: drag enters explore mode).
- Search and chips have **no replacement in e2e**: the features no longer exist on the page. `src/graph/search.ts`
  keeps its unit tests.
- New: `:125` settle-in, `:481` focus ring above the fade, `:701` reduced motion, `:689` touch-action.
- Tests that opened a node through search now open it from its tile (`openTopic`), same assertions after that.

`e2e/site.spec.ts`
- `:243` hero: "palette greys, never a brand colour" became "each logo in its brand hex" (the owner reversed the
  rule).
- `:315` Knowledge: rewritten for the bar-less graph (see above).
- New describe `:387`: tiles, overflow at four widths, phone hero logos, chat overlap at four widths.

`tests/content.test.tsx`: new describe `:221`, 4 tests. Unit total 113 to 117.

`e2e/stage2a-shots.spec.ts`, `e2e/graph-shots.spec.ts` (both gated): updated for the removed controls; new shot
test for the rest spot; the owner round also shoots `topics`.

Flaky tests met and fixed during the round (both mine, both new): the chat overlap check reported a footer
control under the sticky header (it now only reports controls under `[data-magic-avoid]`); the tile hover check
compared `boundingBox` while the page was still easing (it now compares offsets and `transform`).

## Screenshots (`docs/revamp/redesign/stage2a/`)

The whole gated shot spec was run again at the end of the round (08:35 to 08:37), one CSS rule before the final
build (the focus ring fix, which no shot shows). The four `compare-*.png` are from 02:35; that spec does not
write them. I opened each of these:
`rest-1440-about.png`, `rest-390-about.png`, `owner-1440-knowledge.png`, `owner-390-knowledge.png`,
`owner-1440-footer.png`, `owner-1440-hero-logos.png`, `owner-390-hero-logos.png`, `owner-1440-topics.png`,
`owner-390-topics.png`. The owner shots are taken under reduced motion (stills, every section in its end state),
so they show no flying dragon by design.

`layout-check.mjs` still exits 1 at both widths with the same meant findings as in stage 2a (10 at 1440, 3 at
390, none off the meant list).

## Not done, not verified

- The gated shot spec was not run again after the focus ring fix (see "Order of events").
- No test pins where he is when the Knowledge graph fills the screen (finding 2); measured once by hand only.
- The late-landing case of finding 5 was not reproduced as a bug.
- Lighthouse was not run this round (`STAGE2A_LH` not set). Page weight grew: `dist/index.html` is 179,478 bytes
  (53,496 gzip); the logo and icon paths are inline in the HTML and in the main bundle.
- Nothing was checked in a real phone or in Safari. Edge only (`channel: 'msedge'`).
- Not verified against the `portfolio-check` container on :8080 (it is the coordinator's).

## Assumptions (mine, marked as such)

- A node click keeps opening the panel (above).
- Settle-in once per page load, not each time the graph comes back into view.
- Codex uses the OpenAI mark.
- Monogram letters are the first two letters of the product name ("Fi" for Fintech / Fiuu).

## Seen outside the task, listed, not fixed

- `src/graph/search.ts` and fuse.js, the store's fullscreen, filter and collapse actions, and MagicRig's hiding
  for explore and fullscreen can no longer be reached from the page. Kept, because the brief said to drop code
  only when nothing else uses it and these still have unit tests or callers.
- React `style` props remain in `src/graph/DetailPanel.tsx:57`, `:158`, `src/graph/GraphView.tsx:190`, `:202`,
  `:213` and `src/three/PersistentCanvas.tsx:70`. They are client-side writes and `e2e/csp.spec.ts` is green; I
  did not check whether any of them reaches the prerendered HTML.
- The intro still shows the gathered logos at opacity 0.5 until the cast.

## Files of this round

`src/magic/ScrollDirector.ts`, `MagicRig.ts`, `MagicScene.tsx`, `IntroOverlay.tsx`, `WizardCharacter.ts`,
`IdleBehaviourScheduler.ts`, `prefs.ts`; `src/graph/KnowledgeGraph.tsx`, `GraphView.tsx`, `GraphScene.tsx`,
`DetailPanel.tsx`, `SearchBox.tsx` (deleted); `src/sections/Hero.tsx`, `Knowledge.tsx`, `Contact.tsx`;
`src/components/Logo.tsx`; `src/content/logos.ts`, `topicMarks.ts` (new), `skills.ts` (comment);
`src/styles.css`; `src/three/README.md`; `.bossku/DESIGN.md`; `art/manifest/provenance.md`;
`tests/content.test.tsx`; `e2e/magic.spec.ts`, `graph.spec.ts`, `site.spec.ts`, `stage2a-shots.spec.ts`,
`graph-shots.spec.ts`; `dist/` (rebuilt); `docs/revamp/redesign/stage2a/` (re-shot); this report.

## Weakest part, and what would break it

The rest spot. It is found by measuring the text and controls on screen at the moment the scroll stops. Three
things would break it: content that changes size after he has landed (a card that opens, a font that loads
late, a resize that stays on the same side of the breakpoint) can slide text under him, and nothing moves him
until the next scroll; a screen with no free spot leaves him out of sight (Experience on phones, the graph);
and the tests sample five stops at two widths, so a section or a width between them (768, 1024, a short
landscape phone) is covered by the code path only, not by a test.
