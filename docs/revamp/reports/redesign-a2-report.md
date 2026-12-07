# Redesign mock A2: Admission Letter, white (worker report, 2026-12-06)

Task `task_f9f727940c8d`. Mock only. Nothing under `src/`, `public/`, `e2e/`, `tests/` or `dist/` changed. Nothing
committed or pushed. Model: Claude Fable 5.2, one agent, no subagents.

## What changed, file by file

| File | Change |
|---|---|
| `docs/revamp/redesign/concept-a2.html` | New. The round 2 draft A on a white palette, plus Experience and Knowledge. |
| `docs/revamp/redesign/assets/knowledge-graph-live-white-1440.png`, `-390.png` | New. Real Edge captures of the live graph viewport from `portfolio-check` (http://127.0.0.1:8080), with the graph tile background set to white in the capture browser. Used in the mock. |
| `docs/revamp/redesign/assets/knowledge-graph-live-1440.png`, `-390.png` | New. The same captures untouched (frost tile #EAF6FF). Not used in the mock, kept for comparison. |
| `docs/revamp/redesign/shots/concept-a2-1440.png`, `concept-a2-full-1440.png`, `concept-a2-390.png`, `concept-a2-full-390.png` | New. Edge, file:// URL. |
| `.bossku/DESIGN.md` | Appended "Chosen direction: Admission Letter, white" at the end of the "Redesign 2026-12 concepts" section. |
| `docs/revamp/reports/redesign-a2-report.md` | This report. |

Not touched: `docs/revamp/redesign/round2-drafts/concept-a.html` (22760 bytes, time stamp 22:06, unchanged).

## Palette and contrast (`contrast-check.py`, exit 0)

| Token | Hex | Pair | Ratio |
|---|---|---|---|
| ground | #FFFFFF | | |
| mist | #F5F6F8 | soft on mist | 7.45 |
| panel | #ECEEF2 | ink on panel / soft on panel | 15.58 / 6.93 |
| ink | #14161B | ink on white / white on ink | 18.10 / 18.10 |
| soft | #4A5060 | soft on white | 8.05 |
| tone | #767E96 | tone on white | 4.04 (large text only, 24px and up) |
| blue | #26419E | blue on white / white on blue | 9.00 / 9.00 |
| line | #DCDFE6 | hairline on white | 1.33 (never text) |
| on blue | #E4E9FF, #C9D2F7 | on blue | 7.46, 6.02 |

- Ink moved from #1D1A16 (17.33 on white) to the cooler #14161B: it sits better beside the blue on white.
- Tone is used only at 36px and up; on phones the one 21px line that used it now takes soft.
- Decoration only (`aria-hidden`): the floating skill words #9AA1B2, #B4BAC8, #CDD1DB (2.59, 1.94, 1.53).
- Graph category dots (graphics, need 3.0): 3.91, 8.77, 4.85, 5.29, 4.76, 3.55 on white.

## The two new sections

- **II The Record / Experience (`#experience`)**: "Where I have worked." with a "9 years" sticker, a 2px blue ink
  rule, then seven hairline rows, one per role in `src/content/experience.ts`, newest first: period sticker, title,
  company and note, summary, and every point with a small blue star marker. Current employer: a "Confidential"
  sticker with "Property company".
- **IV The Star Chart / Knowledge (`#knowledge`)**: "Explore My Knowledge Universe", then a frame (grey shell, white
  pane): "Search topics" sticker input, seven filter stickers, "60 topics · 95 connections", the live graph capture
  on white, six real topic stickers pinned around it (PHP, LLM APIs, Raspberry Pi, Nuxt, MySQL, Bossku
  Superpowers), then the six categories as hairline rows with their real descriptions and topic counts (11, 10, 10,
  7, 14, 8, counted from `src/knowledge/graph.json`).

## Checks

| Check | Result | How |
|---|---|---|
| No sideways scroll at 390 | proven: scrollWidth 390 of 390, no element past the edge | Playwright in Edge |
| No sideways scroll at 1440 | proven: scrollWidth 1440 of 1440 | same |
| Anchors work | proven: `#about`, `#experience`, `#knowledge`, `#projects`, `#contact`, `#home`, `#main` all exist; each nav link clicked, hash set and target lands at 96px (1440) and 80px (390, through the Menu, which closes after) | same |
| One h1 | proven: 1 | same and a text count |
| Zero em or en dashes | proven: 0 and 0 | Python count on the file |
| No parchment colours left | proven: grep for F4EEE0, FBF8EF, E9E1CE, 5C5547, 857C6B, D8CEB7, A69D89, C9C0AB, B8AF9A, CFC5AE, 1D1A16, parchment, cream, beige: no match (grep exit 1) | grep |
| No academy name | proven: grep "academy": no match | grep |
| Real content only | proven for 215 text nodes: all found in `src/content/`, the graph schema and labels or the section files, except the chapter names, roman numerals and the counts above | Python trace |
| Solid phone bar | proven: header is sticky with background rgb(255, 255, 255) at 390 | Playwright |
| Images and fonts load | proven: no broken image; Young Serif, Geist, Geist Mono loaded | Playwright |
| Every screenshot looked at | done: the four deliverables and each section at both widths | by eye |

Not checked: keyboard path, reduced motion, axe, Lighthouse, jury score, widths other than 1440 and 390, motion
(the mock is a still).

## Commands and exit codes

- `node <scratch>/graph-shot.mjs <repo> <out>`: exit 0 (frost capture). With `"#ffffff"`: first run exit 1 (the
  site's CSP blocked an injected style tag), fixed to set the tile colour through the DOM, rerun exit 0.
- `node <scratch>/mock-shot.mjs <repo> concept-a2.html shots <look>`: exit 0, run five times, last run after the
  final edit.
- `python contrast-check.py <ground> <text>` for each pair: exit 0.
- Scratch scripts and working captures lived in the session scratchpad and are removed (4.9MB).

## Servers

Nothing started. Used the existing `portfolio-check` container (still up, healthy) and file:// for the mock.
Edge was launched and closed by Playwright only.

## Judgement calls to confirm

1. The mock nav lists only the five sections it has (About, Experience, Knowledge, Projects, Contact). Skills stays
   as the floating words in the hero and has no nav link here; Services, Pricing and Certifications are not in the
   mock.
2. The graph picture in the mock is the live graph with its tile set to white in the capture browser, not the
   site as it is today (frost blue tile). The untouched captures are beside it.
3. The contact chapter reads "The Dragon Post" (DESIGN.md had already replaced the draft's "The Owl Post").
4. The `[ACADEMY NAME]` slot is replaced by "Safwan Hakim" with a small blue star.
5. A plain word sits beside every chapter sticker, not only the two new ones.
6. Two small fixes to the draft: the footer name is sized to fit its field (it was clipped at the right), and
   widths under 1100 get a working Menu (the draft had no navigation there).
7. Mock ids are `experience` and `knowledge` as asked. The live site uses `#star-map` and `#tech`; stage 2 has to
   keep the old anchors working.

## Weakest part

The graph on white. The picture shows the target, but the live labels are white pills that hold on white only by
a soft shadow and ring, and the frame's search, filters and topic stickers are static. Stage 2 has to prove the
real graph reads on white. Second: The Record is long (seven roles with every point, about 2,050px of the 7,935px
page at 1440, read off the full-page shot; not measured on the phone); it may want a "show more" after the first three roles. Third: six Frosty copies on one
still page; in the build he is one creature, so the mock overstates him.
