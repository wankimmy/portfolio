# Portfolio redesign, stage 1 (reworked): three concepts

Date: 2026-12-06. Branch `revamp/magic-of-engineering` at f79ad03a. Worker: Claude Fable 5.2 (one model, no
helpers). Nothing committed, nothing pushed, no site code changed.

This replaces the first stage 1 report. The first pass (Perch, Marginalia, Constellation) was overtaken by five
owner updates on the same day: the deckerj.com reference, the original wizarding-school mood, the redesigned
intro with cuter characters and effects, minimalist first, and the white, petrol blue and peach theme. All three
concepts were redrawn to all five.

## The three concepts

All three share one system: ground #FFFFFF, ink petrol #124E5E, accent peach #FFC3A3, Switzer for body, one
display face each, expo-out with one ladder. They differ in how the academy world meets the white page.

**A. Alcove** (reference-led, the most white)
- Signature: Frosty waits in the lit alcove of the chapter you are reading.
- `Editorial catalogue (+ Object hero) for Safwan Hakim: Frosty waits in the lit alcove of the chapter you are reading. Ground #FFFFFF, ink #124E5E, accent #FFC3A3. Display Zodiak at 176px. Clock expo-out, ladder 200/500/900/1400ms.`

**B. Portrait** (balanced)
- Signature: every picture on the page is a live room and Frosty flies from frame to frame.
- `Kinetic poster (+ Illustrated story) for Safwan Hakim: every picture on the page is a live room and Frosty flies from frame to frame. Ground #FFFFFF, ink #124E5E, accent #FFC3A3. Display Cabinet Grotesk at 235px. Clock expo-out, ladder 200/500/900/1400ms.`

**C. Night Chart** (magic-led)
- Signature: touching a star draws its real connections.
- `Archive index (+ Flown world) for Safwan Hakim: touching a star draws its real connections. Ground #FFFFFF, ink #124E5E, accent #FFC3A3. Display Gambetta at 148px. Clock expo-out, ladder 200/500/900/1400ms.`

Scores (originality / fit / feasibility / portability): A 3/5/5/3, B 4/5/4/3, C 4/4/3/3.

## Recommendation: B, Portrait

- The page is white, plain and typographic. All of the academy (candlelit hall, floating candles, headmaster,
  familiar) is inside framed pictures, so the mood comes from 3D, light and motion, not from ornament.
- Frosty on white is solved by construction: he rests only inside a petrol picture.
- The intro is the strongest of the three: a hall with depth and light that reacts before the click, and a payoff
  that ends by becoming the hero picture.
- Lightest fonts: 85.1KB.

A is the fallback (calmest, cheapest, one scene, no new set art). C has the smartest link to his real knowledge
graph but opens on a full petrol screen, costs the most and is the easiest to mistake for a dark template.

**Weakest part of B:** the moment Frosty is between pictures. White clay on a white page is 1.22:1, so the flight
needs a petrol shadow and rim, must be short, and on long gaps should be a cut (out one frame edge, in the next).
Second: several live pictures need one shared canvas with only the frame in view rendering, or it will cost frame
rate and Lighthouse points. Third: the hall is new set art that does not exist yet.

## Files

Changed:
- `.bossku/DESIGN.md`: the "Redesign 2026-12 concepts" section rewritten (owner decisions 1 to 8, Design Read,
  evidence contract, the deckerj.com observation, the table of what we changed and why, the shared palette with
  contrast numbers, academy cues, cuter character proposals, effects budgets, three concepts each with intro
  staging and effects, recommendation). Everything above that heading is untouched (`git diff`: 368 insertions,
  0 deletions against HEAD).

Created (all under `docs/revamp/redesign/`, untracked):
- `concept-a.html`, `concept-b.html`, `concept-c.html`
- `shots/concept-<a|b|c>-1440.png`, `-390.png`, `-intro-1440.png`, `-summon-1440.png`, `-summon-390.png` (15 files)
- `assets/wizard-cutout.webp`, `assets/frosty-cutout.webp` (the fallback renders with the white backdrop removed)
- `assets/fonts/`: Zodiak (roman, italic), Cabinet Grotesk, Gambetta (roman, italic), Switzer: variable WOFF2
  downloaded from Fontshare
- `ref/`: the deckerj.com study (screenshots at 1440 and 390: load frames, first screen, scroll steps, footer,
  hover states, reduced motion, focus; `ref-facts.json`, `ref-facts-2.json`). Internal reference only.
- `round1/` and `round2-drafts/`: the superseded mocks and their screenshots, kept only for comparison. Safe to
  delete.
- `docs/revamp/reports/redesign-stage1-report.md` (this file)

Not touched: `src/`, `public/`, `e2e/`, `tests/`, `dist/` (`git status --short` on those paths: 0 lines).

## Screenshots (all opened and looked at)

| Concept | First screen | Intro, before the click | Summoning | Phone after first touch |
|---|---|---|---|---|
| A | `shots/concept-a-1440.png`, `shots/concept-a-390.png` | `shots/concept-a-intro-1440.png` | `shots/concept-a-summon-1440.png` | `shots/concept-a-summon-390.png` |
| B | `shots/concept-b-1440.png`, `shots/concept-b-390.png` | `shots/concept-b-intro-1440.png` | `shots/concept-b-summon-1440.png` | `shots/concept-b-summon-390.png` |
| C | `shots/concept-c-1440.png`, `shots/concept-c-390.png` | `shots/concept-c-intro-1440.png` | `shots/concept-c-summon-1440.png` | `shots/concept-c-summon-390.png` |

Each mock holds the intro frame, the summoning frame and the phone frame at the bottom of the page, under a
"mock only" label.

## Commands and results

| Command | Exit | Result |
|---|---|---|
| `node mock-shots.mjs <repo> <scratch> a,b,c` (scratch script, Playwright from the repo, `channel: 'msedge'`, file:// URLs) | 0 | all three at 1440 and 390: `scrollW` equals `innerW` (no sideways scroll), declared fonts loaded, no console errors, no failed requests |
| `python contrast-check.py <fg> <bg>` for every text pair | 0 | numbers are in the DESIGN.md palette table. Petrol on white 9.22, white on petrol 9.22, soft on white 6.03, pale on petrol 6.24, peach on petrol 5.97, petrol on peach 5.97. Peach on white 1.55 fails, so it is never text or a thin line on white. Tone on white 3.86: large text only |
| `grep` for en and em dashes in the three mocks | 0 | 0, 0, 0 |
| `grep` for the banned book and film words | 1 (no match) | none |
| `grep -c "<h1"` | 0 | 1, 1, 1 |
| `grep` for banned fonts, Google Fonts links, glass, soft shadow cards | 1 (no match) | none |
| `git status --short` | 0 | ` M .bossku/DESIGN.md`, `?? docs/revamp/redesign/`, `?? docs/revamp/reports/redesign-stage1-report.md` |
| `docker ps -a` filtered to this project | 0 | only `portfolio-check` (Up, healthy). I started no container and no server |

Two contrast faults were found and fixed during the checks: chapter numerals were in the tone step at 13px (now
soft, 6.03), and A's phone role line used tone at 22px (now 24px).

## What is proven, what was only read, what was not checked

- Proven by a command: no sideways scroll at 1440 and 390, fonts load, no console errors, contrast numbers, zero
  dashes, one h1 per mock, no banned words or fonts, repo scope.
- Checked by eye on the screenshots: composition at both sizes, Frosty always on petrol, no peach text or thin
  peach line on white, nothing under the phone header, the intro and summoning frames.
- Not checked: keyboard path, focus order, reduced motion, axe, Lighthouse, the jury score, any width other than
  1440 and 390, hover states (styled in CSS, not screenshotted).
- Estimates, not measured: every effects budget (draw calls, particle counts) and the performance notes.
- deckerj.com: measured in Edge on 2026-12-06 only; "no smooth-scroll library found" means none of the common
  globals were present.

## Changes I made to owner wording, and assumptions

- Contact chapter: the owner's "The Owl Post" is a chapter title and the mail system in the books we must stay
  clear of. The mocks use "The Dragon Post". This is my change, for the owner to accept or reverse.
- "The Trophy Room" is plain English but is also a room in those books. Kept as supplied; "The Gallery" is offered
  as a fallback. Owner's call.
- Chapter names for Experience, Services, Pricing and Certifications are my proposals, marked for approval.
- Academy name: none exists in his real content, so the mocks show a `[ACADEMY NAME]` slot. Nothing invented.
- Words in the mocks that are not from `src/content`: the chapter names, the slot label and "Menu".
- The star chart in C shows 11 of the 60 topics and 13 connections. A script checked all 13 against
  `src/knowledge/graph.json` (read only): every one is a real edge. Laravel has 12 real links; the mock draws 7.
- "No pause button" plus the 5 second rule means flicker, motes and snow are designed as short bursts, not
  constant loops. If the owner wants constant candle flicker, that rule has to be revisited.
- The halls, arches, rings and hills in the mocks are CSS shapes standing in for 3D scenes. The characters are
  today's fallback renders; the cuter versions are proposals only.

## Not done

- No site code, no new character art, no motion (the mocks are stills), no commit, no push.
- B and C mock two content sections each plus the hero; A also has Projects and the closing field.
- The mocks load two project screenshots straight from `public/images/projects/` by relative path, so they must
  stay inside the repo to render fully.

## Problems seen outside the task (listed, not fixed)

- None new in this pass.

Security gate: PASS (static mock files and docs only; no code path, dependency, secret or config changed; fonts
are self-hosted files, no third-party requests in the mocks)
Review: FIXED 2 (the two contrast faults above)
