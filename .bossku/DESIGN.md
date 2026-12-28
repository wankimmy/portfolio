# Portfolio design - safwanhakim.com ("Magic of Engineering")

Rewritten 2026-12-06 for redesign stage 2a ("Admission Letter, white"). The sections down to "Writing" describe
what is built. Everything under "Redesign 2026-12 concepts" is the record of how the direction was chosen.
Source of truth for tokens: `src/styles.css` (`@theme static`). Visual target: `docs/revamp/redesign/concept-a2.html`.

Owner decisions (2026-12-06, binding):
- White ground, ink text, one blue. Sticker style. No academy name. About 70% professional, 30% magic.
- Young Serif (display), Geist (body), Geist Mono (labels), self-hosted from `public/fonts` (OFL, see the README
  there). Poppins is gone.
- Facts stay verbatim; the current employer is always "Confidential", and its sector is never mentioned (owner,
  2026-12-10).
- Project images are real screenshots of the live sites, never generated art.
- No pause button, so nothing moves for more than 5 seconds on its own (see Magic layer).
- Desktop, every load and refresh: the intro with the wizard and the summoning (owner, 2026-12-07; it was the
  first visit only). Phones: no automatic intro, 3D on first touch.
- Nothing sits under the phone header (a solid bar in the ground colour with a hairline).
- Light is the default for every visitor, whatever the system setting. Dark mode is the visitor's choice (the
  button in the header) and is remembered (owner, 2026-12-07; see Dark mode).
- No section navigation, on any width (owner, 2026-12-07): the header is the seal, the two toggles and "Start a
  project". Every section id stays, so deep links work.
- Frosty may pass over text in flight on desktop but never rests on it.
- No en or em dashes in visible text.

Stages: 2a (built) foundation, header, intro, hero, About, smooth scroll, the hero and About flights. 2b the other
sections. 2c cuter models and more clips.

## Classification

**Showcase web** (a personal portfolio with a client-work offer), so the bosskuai-taste house rule applies: one
signature idea, restraint everywhere else. The signature is the two clay characters as die-cut stickers living on
the page's own stickers: the wizard stands in the hero, Frosty flies from perch to perch as the visitor scrolls.
The page stays **readable and recruiter-friendly first**: every fact is plain HTML text, crawlable without JS, and
the page reads well with no 3D and no motion at all (each character is then one still).

## Design read

- Reader: Malaysian clients deciding whether to message, and recruiters scanning experience in under a minute.
- Primary action: WhatsApp ("Start a project"). Secondary: read Experience, open a shipped project.
- Hierarchy: name and role, proof (experience, projects), offer (services, pricing), contact.
- Mood: a white sheet of paper with stickers on it. Ink outlines, hard ink shadows, small tilts, one blue.

## Colour tokens

All defaults are cleared (`--color-*: initial`); only these exist. Ratios are from
`Bossku-AI/skills/antislop-human/contrast-check.py` (WCAG; 4.5 for text, 3.0 for large text).

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `white` | #FFFFFF | ground: the page, stickers, the letter sheet, the graph pane | |
| `mist` | #F5F6F8 | one cool step down: quiet fills | ink 16.74, soft 7.45, blue 8.33 on it |
| `panel` | #ECEEF2 | two steps down: card and frame shells | ink 15.58, soft 6.93, blue 7.75 on it |
| `ink` | #14161B | text, 2px sticker borders, hard shadows, the die-cut edge | 18.10 on white; white on it 18.10 |
| `soft` | #4A5060 | body copy, mono labels | 8.05 on white |
| `tone` | #767E96 | second voice of a headline, 24px and up only | 4.04 on white, 3.74 on mist (large text only) |
| `blue` | #26419E | the one hue: seal, primary action, ink rules, stars, the closing field | 9.00 on white; white on it 9.00 |
| `line` | #DCDFE6 | hairlines, never text | |
| `on-blue`, `on-blue-2` | #E4E9FF, #C9D2F7 | copy and the second voice on the blue field | 7.46 and 6.02 on blue |
| `word-1`, `word-2`, `word-3` | #9AA1B2, #B4BAC8, #CDD1DB | the floating skill words, decoration only (generated content, not page text) | 2.59, 1.94, 1.53 (never real text) |
| `dot` | #C9CEDA | dot grid, decoration only | |

| `light`, `light-rim` | #FFFFFF, #FFFFFF | the studio lights of the 3D layer (sky and key; the light from behind). Never painted on the page | |
| `veil` | rgb(235 237 241 / 0.5) | the quiet ground of Projects and Pricing: over white it is exactly `mist`, and it lets the star field through | as `mist` |
| `star`, `star-dim` | #DCDFE6, #E6E8EE | the still star field behind the page | text over them: ink 13.57, soft 6.04, blue 6.75, tone 3.03 (large only) on `star` |
| `star-bright` | #26419E | the glow around the wand | decoration only |
| `moon`, `moon-shade`, `moon-crater` | #E6EAF7, #1B1F2E, #B9C1DA | the moon (drawn in dark only) | decoration only |
| `leaf`, `leaf-tint` | #58CC02, #F1FAE9 | only the "Currently learning" card: the Duolingo owl's green as a dashed outline (decoration) and a pale wash of it | ink and soft pass AA on `leaf-tint` |

Outside the colour tokens, by design: the six graph category colours (`--cat-*` in `src/styles.css`, the same
values in `src/graph/palette.ts`: #2f86c8, #2b4a80, #5b6fae, #8f6236, #64748b, #b07f2a: data colours, kept by
the owner). The 3D layer reads every colour it uses from the tokens at run time (`src/magic/palette.ts`): `ink`,
`blue`, `tone`, `on-blue`, `on-blue-2`, `panel`, `white`, `word-2`, `light` and `light-rim`. No colour value
lives in the 3D code (the lights were tints in `LightingRig.ts` until 2026-12-07).
Brand colours are the one other exception (owner, 2026-12-07): the hero stack logos and the brand marks on the
Knowledge topic tiles are drawn in their own brand hex (`LOGO_HEX` in `src/content/logos.ts`, from the Simple
Icons data); the footer contact
stickers and everything else stay in the palette.

`tone` is used in two places only: the second line of the hero title and the role line of the letter from 44rem
(36px). On phones that line is 21px and uses `soft`.

### Dark mode (owner, 2026-12-07)

**Rule.** The page is light for every visitor until they press the dark mode button, whatever
`prefers-color-scheme` says. The choice is kept in `localStorage` (`theme` = `dark` or `light`) and holds on
every page (home, `/knowledge/<slug>/`, the 404).

**How.** One attribute, `data-theme="dark"` on `<html>`, is the source of truth. The same token names get their
night values once, under `:root[data-theme='dark']` in `src/styles.css`; no component has a dark colour of its
own. The names keep their meaning, not their colour: `white` is the ground and `ink` is what is drawn on it.
- No flash: `public/theme-init.js` (an external file: the CSP is `script-src 'self'`, no inline script) is
  loaded in `<head>` before the stylesheet and sets the attribute from the stored choice before the first paint.
  The prerendered HTML is the light page and carries no theme; React hydrates `#root` only, so it never touches
  the attribute. nginx serves the file with `no-cache`.
- The button (`src/components/ThemeToggle.tsx`, `.thm`): a round 44px sticker beside the speaker button, in the
  header bar at every width. Accessible name "Dark mode", `aria-pressed` says whether it is on. Moon while
  light, sun while dark; both icons are in the markup and take the same box, so nothing in the header moves.
- The change is a change of colour only: a 220ms fade (`.theme-fade` on `<html>`), at once under reduced motion.
- At run time, with no reload and no rebuilt rig: the 3D layer takes the new lights, die-cut edge, rim and
  particle colours (`MagicRig.retheme`), and the graph repaints its materials, fog and label dots
  (`GraphScene.tsx`, `GRAPH_PALETTE`).
- The browser's own bar follows (`meta[name=theme-color]`).

**Really dark (owner, 2026-12-28):** the ground is near black with a little blue (#06070C, not #000). The same
value is repeated in `public/theme-init.js` (the browser bar before the page runs), `src/graph/palette.ts` (graph
ground and fog) and `src/content/logos.ts` (`NIGHT`); a unit test keeps them equal (`tests/sky.test.ts`). The 3D
layer reads the tokens at run time.

| Token | Light | Dark | Contrast in dark (on ground #06070C / mist / panel) |
|---|---|---|---|
| `white` (ground) | #FFFFFF | #06070C | |
| `mist` | #F5F6F8 | #10121B | |
| `panel` | #ECEEF2 | #1A1D29 | |
| `veil` | rgb(235 237 241 / 0.5) | rgb(18 21 33 / 0.55) | the sky shows through |
| `ink` | #14161B | #F1F3F7 | 18.12 / 16.81 / 15.10; ground on it 18.12 |
| `soft` | #4A5060 | #B9C0CE | 11.02 / 10.22 / 9.18; ground on it 11.02 |
| `tone` | #767E96 | #8F97AD | 6.90 / 6.40 / 5.75 |
| `blue` | #26419E | #8FA5F2 | 8.46 / 7.86 / 7.06; ground on it 8.46 |
| `line` | #DCDFE6 | #2C3040 | hairlines, never text (1.54 on the ground) |
| `word-1`, `word-2`, `word-3` | #9AA1B2, #B4BAC8, #CDD1DB | #5D6475, #4A5060, #3A3F4C | decoration only |
| `dot` | #C9CEDA | #252836 | decoration only |
| `star`, `star-dim` | #DCDFE6, #E6E8EE | #383C4C, #2A2E3D | text over `star`: ink 9.85, soft 5.99, blue 4.60, tone 3.75 (large only) |
| `star-bright` | #26419E | #E8EDFF | the hero's bright stars and the wand's glow; never under text at rest |
| `light`, `light-rim` | #FFFFFF, #FFFFFF | #C9D0E6, #8FA5F2 | the 3D lights: a cooler, lower light and a blue light from behind, so the white clay does not glare |
| `on-blue`, `on-blue-2` | #E4E9FF, #C9D2F7 | unchanged | |
| `leaf-tint` | #F1FAE9 | #111B0C | ink and soft pass AA on it (`leaf` is unchanged) |

Every pair of text and ground passes WCAG AA (4.5) in dark; `e2e/dark.spec.ts` reads every text node of the home
page, the open chat, the graph panel, a topic page and the 404 at 1440 and 390 and fails on any pair under AA,
and `tests/graph-ui.test.ts` checks the token pairs.

Category colours, lightened for the dark ground (the light ones are unchanged; backend #2b4a80 is too dim on
it). On #06070C: frontend #4F9FDC 7.02, backend #6688D8 5.83, ai #9AA2E8 8.34, iot #C08D5A 6.90, devops #93A0B5
7.61, ventures #D4A240 8.67 (`--cat-*` and `CATEGORY_COLOR_DARK`, kept equal by a unit test).

Brand marks keep their brand hex in both themes. Twelve are too dark to be seen on the night ground (under
3:1: AWS, Next.js, Expo, Cursor, GitHub, three.js, Ollama, MQTT, Node-RED, MariaDB, SQLite,
Raspberry Pi; `DIM_ON_DARK` in `src/content/logos.ts`, computed from the hex): those get a thin outline in `ink`
behind the mark in dark only (`.logo-dim`), nothing else changes.

## Type

| Token | Size | Line height | Tracking | Face |
|---|---|---|---|---|
| `text-display` | clamp(2.625rem → 5rem) | 1.02 | -0.025em | Young Serif (h1) |
| `text-h2` | clamp(2.25rem → 3.875rem) | 1.06 | -0.025em | Young Serif |
| `text-h3` | clamp(1.4375rem → 1.6875rem) | 1.12 | -0.02em | Young Serif |
| `text-lead` | clamp(1.125rem → 1.3125rem) | 1.45 | 0 | Geist 400 |
| `text-base` | 1rem | 1.55 | 0 | Geist 400 |
| `text-sm` | 0.875rem | 1.5 | 0 | Geist 400 to 600 |
| `text-xs` | 0.75rem | 1.4 | 0 | Geist Mono 400 / 500 |

Young Serif has one weight (400): headings, stickers and buttons are never bolded (`font-synthesis: none`).
Metric-matched local fallbacks (`Young Serif Fallback`, `Geist Fallback`, `Geist Mono Fallback`) keep the font
swap from shifting the layout. `index.html` preloads Young Serif and Geist; Geist Mono loads with its first label.

## Spacing, layout, radii, shadows

- Page gutter `--pad`: 1rem, 1.5rem from 44rem. Section padding `--spacing-section`: clamp(4.5rem → 8.125rem).
- Container: the `wrap` utility (older sections); the hero stage is 73.75rem wide, the letter 73.75rem.
- Radii: `rounded-card` 1.875rem, `rounded-inner` 1.5rem, stickers are full pills.
- One shadow, the sticker shadow: hard, ink, straight down (`shadow-sticker` 4px, `-sm` 3px, `-lg` 5px). The
  letter sheet has the same in `line` (`shadow-sheet`). No blur shadows anywhere.
- Touch targets: stickers used as controls (buttons, the two header toggles, Skip intro) are at least 44px tall.

## Stickers (the component language)

`src/components/Sticker.tsx` and the `.stk` classes in `styles.css`.

- A sticker is a pill with a 2px ink border and the hard ink shadow. Sizes `sm` / `md` / `lg`; tones white, blue
  (white text) and ink (white text). Tilts `tilt-l2`, `tilt-r2`, `tilt-l3`, `tilt-r3` (2 or 3 degrees), set with
  the CSS `rotate` property so `transform` stays free.
- Hover and focus change colour only. A sticker never moves, lifts or presses.
- Used for: buttons (`.btn`, `.btn-primary` are sticker aliases), chapter labels, the "Confidential"
  mark, highlighted words in a sentence (`.pill`), the motto, rule names, the popular plan badge.
- `Seal`: the SH wax seal (blue disc, ink edge, hard shadow), header size and letter size.
- `Star`: the one drawn mark, a four-point star (`--star` mask), blue, 9 to 14px, used sparingly.
- `.cut`: the die-cut look for a character's still render (2px ink edge and the hard shadow, a CSS filter). The
  live 3D characters get the same look from `src/magic/DieCut.ts`.

## Chapters

Every section has a chapter label (`src/components/ChapterLabel.tsx`, data in `src/content/sections.ts`): a small
sticker with a blue numeral and the chapter name, and the plain word beside it in small mono.

I The Admission Letter / About, II The Three Tongues / Languages, III The Record / Experience, IV The Star Chart /
Knowledge, V The Trophy Room / Projects, VI The Lessons / Services, VII The Fees / Pricing, VIII The Diplomas /
Certifications, IX The Dragon Post / Contact.

There is no Skills chapter since 2026-12-07 (owner): the Skills section ("The Spellbook") became part of the
Knowledge topic tiles, and the later chapters moved up one. See "Skills: among the Knowledge tiles" below.

Languages (owner, 2026-12-07) is its own section after About (`src/sections/Languages.tsx`, id `languages`): one
sheet per language in `profile.languages`, each with a greeting in that language (blue display line, `lang` set:
zh-Hans, en, ms) and the language name as a sticker. No fluency levels, flags or certificates. The Chinese greeting
uses the system's Chinese face (no font file). Frosty's perch is on the top edge of the first sheet.
Then one wider sheet per language in `profile.learning` (owner, 2026-12-10: Japanese, learning on Duolingo): the
greeting (`lang="ja"`, the system's Japanese face), the name as a sticker and "Learning on Duolingo" with the
Duolingo mark (decoration, `aria-hidden`; the words carry the meaning). It spans the row under the three on wider
screens and stacks like the others on phones. The heading still counts only `profile.languages`.

There is no section menu (owner, 2026-12-07; until then a pill bar listed the nine sections by their plain
words). Section ids and URLs did not change (`#star-map` is Knowledge; there never was a `#knowledge`). The tile
list under the graph is `#skills`, and it also holds the id the Skills section had (`#tech`), so old links land
on the list that shows the skills now. Deep links to every id are tested (`e2e/site.spec.ts`).

## Header

`src/components/SiteHeader.tsx`, `.hd`.

Owner, 2026-12-07: no section navigation at all. The desktop pill bar, the phone "Menu" sticker and its panel
(with their focus trap, the inert page and the scroll-spy highlight) are gone.

- Four stickers at every width, in this order (it is the tab order after the skip link): the SH seal (a link to
  the top), the speaker button, the dark mode button, and the blue "Start a project" sticker at the right.
- Phones (< 44rem): a solid bar in the ground colour with a hairline, sticky. Nothing is ever drawn under it. The
  two round buttons are in the bar itself, 44px, and the four fit at 320px (the button's words are 13px there).
- From 44rem the header floats 18px from the top.
- From 44rem its box is the whole bar: edge to edge, 5.375rem tall (`--header-h`), the stickers 18px from the
  top. At the very top of the page the bar has no ground (the mock). Once the page has scrolled (more than 4px,
  `data-scrolled` set by `SiteHeader`) it is solid white with a `line` hairline, like the phone bar, so nothing
  shows through between the stickers. The box and the stickers do not move between the two states.
- Anchors land below it: `scroll-padding-top` 5rem, 6rem from 44rem. There is no CSS `scroll-behavior: smooth`
  (removed 2026-12-07): Lenis is the smooth scrolling once it runs. With the CSS rule the browser's jump to a hash
  on load was a slow glide that Lenis cut short when it started, so a deep link far down the page never arrived.
- The seal link is named "SH, Safwan Hakim, back to top": the name starts with the letters on the seal (WCAG
  2.5.3).

## Hero and About (stage 2a)

- **Hero** (`src/sections/Hero.tsx`): the name and the role as a two-line Young Serif title (second line in
  `tone`), the one-line intro, two sticker actions, then the stage: the wizard in the middle, the label "Available
  for client work." beside him with Frosty on its top edge, three facts, and twelve skill words and three stars
  floating at three depths (decoration: drawn by the stylesheet from `data-word`, so they are not page text;
  on phones two words and one star stay). On phones the
  wizard stands left, the label sits right below his hat brim, and the facts follow in two columns.
- **About** (`src/sections/About.tsx`): the admission letter. A white sheet with a letterhead (star, name,
  place), the current role with the "Confidential" sticker, the headline with three highlighted words, two
  columns of copy, the signature and the seal. Under it: the motto as a large tilted sticker on two lines
  ("Cheap cheap no good," / "good good no cheap.", owner 2026-12-10; one sentence with a line break) (Frosty's perch) and
  the three rules as sticker names with their line; then languages and education as hairline rows.

## Magic layer (`src/magic/`)

- **Character look (owner, 2026-12-28).** Frosty is all white: body, belly, horns, wings and tail fin, no freckles,
  no tan; only his gold eyes carry colour. The wizard has big blue eyes, blush, gold stars and moons on the hat and
  robe, gold piping, a pouch and a potion. Values in `art/manifest/materials.md`.
- **Two characters.** The wizard stands in the hero on every visit, in `[data-wizard-slot]`. Frosty rests on a
  perch. Both are drawn by the one persistent WebGL canvas as die-cut stickers.
- **Die-cut pass** (`DieCut.ts`): the characters render to an offscreen target; one scissored quad copies it to
  the canvas and grows its alpha by 2px for the ink edge and again 5px lower for the hard shadow. One extra draw
  call. MSAA 4 on desktop, 2 above 1.25 dpr. Desktop only (from 64rem, medium tier up).
- **Phones, small tablets and the low tier: no screen pass** (the budget's "no post-processing"). The characters
  are drawn straight to the canvas, and their ink edge is a rim in their own shader (`inkRim` in `DieCut.ts`):
  where a surface turns away from the viewer it is drawn in ink. No extra draw call, no render target. The edge
  is thinner than the die-cut one and there is no hard shadow under the character; the still renders keep both.
- **Perches.** A `Stage` with `perch` (`data-perch`) is a sticker or box edge Frosty lands on: the hero label and
  the About motto in 2a. A section may add a spare perch (`perch="spare"`, no still render in it): About has one
  on its chapter label, which is on screen where the About anchor lands while the motto is below the fold. He
  takes the perch that is on screen (the main one first) and moves to the other when his own has scrolled away,
  so a jump to a section never leaves him off screen. He sets off for a perch only when the whole of it is on
  screen, so the flight is always seen. A perch he waited for is forgotten when the visitor moves on to another
  section. If the perch he left has scrolled away he comes in over the nearest screen edge, already flying. He faces
  and banks the way he travels, glides, levels out and touches down softly, then makes one short beat. A new
  target mid-flight keeps him in the air and carries his speed for a moment (no snap, no backlog: only the
  latest target counts). Phones: smaller, the same rules.
- **The follow flight (owner, 2026-12-07).** Scrolling never carries him off screen. When the page scrolls and his
  box is about to leave the visible area (or reach the chat widget), he takes off and flies along in screen space:
  a lane at the side of the page, below the header, 124 px tall (68 px on phones), with a little lag and bob, nose
  and bank following the scroll direction. The renderer keeps his drawn box (wings included) inside the visible
  area every frame. When the scroll has slowed he lands on the wanted section's box if it is on screen, else on
  the nearest box that is, and moves on to the wanted one when it comes into view. With no box in view he flies
  beside the page only while it scrolls. Once it is still (0.35 s) he lands on a **rest**: a free spot in view
  that holds no text, link, button, picture, graph or chat button, the nearest one to where he is. The spot is a
  place on the page (it scrolls with it, like a perch), he plays his landing there and the loop goes calm; the
  next scroll that carries it away takes him off again. The same rule on every width (it replaced the endless
  hover at 1280 px and wider, and the wait out of sight below that). Only when the whole screen has no free spot
  does he wait at the wanted section's box out of sight: the middle of an open Experience card on a phone, and
  the Knowledge graph when it fills the screen. Reduced motion and no WebGL: no flight, a still at each perch.
- **Bursts, then a still.** A trigger (arrival, the pointer near a character, a click, scroll, the intro) gives
  at most 5 seconds of life; then the pose freezes and no more frames are drawn until the next trigger. Nothing
  loops, except the intro's wait while the 3D wizard loads (below), which ends with the load or after 7 s. Measured in stage 2a: steady state draws 0 frames. The waiting intro too: the wizard makes his first
  idle beat 0.8 s after he appears, a beat only starts while it still fits the burst, and 5 s after he appeared
  (or after the intro ended) no frame is asked for.
- **Intro** (desktop, every load and refresh, `IntroOverlay.tsx`): a layer in the ground colour that stands on the hero's own boxes, so
  nothing jumps when it leaves. The wizard where he stands in the hero, the skill words gathered faintly around
  him, the label reading "Click to begin the magic." and a "Skip intro" sticker. While the 3D wizard loads (owner,
  2026-12-10: never a frozen still) his still render waits in the same box: it breathes (feet fixed, under 1%, so
  the hand-over does not jump), the staff's crystal glows, blue stars drift up from it and the label reads
  "Preparing the magic" with three pulsing dots. CSS only, transform and opacity; no progress number, because the
  loader reports none. When the 3D wizard is drawn the still, glow and stars stay 260ms and fade out (200ms) over
  him in the same box. Reduced motion: still, a calm glow and the label. On the click the staff casts,
  the words drift out to their hero places, Frosty rises in a burst of ice and flies down onto the label (now
  "Available for client work."), and the name and copy set. About 4 seconds. A modal dialog while open; Escape,
  Skip, scrolling or a click during the summoning end it. When it closes, focus goes to the first stop of the
  page, the skip link, so Tab walks the header and then the content (round 7; it went to the main landmark and
  Tab skipped the header). Left with a key, the visitor sees the link; left with the mouse, the wheel or a
  touch, the link holds the focus unseen, and lets clicks through, until a key is pressed. "Replay the magic"
  gets the focus back itself.
  - Every load (owner, 2026-12-07): nothing is stored about it. The old `magic:intro-seen` flag is never read or
    written, and `forgetIntroFlag()` deletes it from browsers that have it.
  - A load that opens with the intro starts at the top: `history.scrollRestoration = 'manual'` and a scroll to 0
    before the intro (`src/entry-client.tsx`), so a refresh deep in the page shows the intro over the hero. When
    the load is over the browser has its scroll restoration back (`'auto'`).
  - The intro belongs to a fresh load and a refresh (navigation type `navigate` or `reload`, no deep link). A
    page reached with Back or Forward (`back_forward`) shows no intro, and the browser puts it back where it was
    left (coordinator, 2026-12-07). Every visit without the intro keeps the browser's own scroll restoration:
    `opensWithIntro()` in `MagicHost.tsx` is the one decision.
  - No intro, as before: phones and touch devices (no automatic intro; 3D on the first touch), reduced motion,
    Save-Data and no WebGL (the still hero), a link with a hash (`/#about`, `/?node=<id>#star-map`: the page
    lands on its section) and the `/knowledge/<slug>/` pages (no magic layer there). `#home` and `#main` are
    the top itself (the seal, "Back to top" and the skip link leave them in the address bar), so a refresh
    there shows the intro (`opensAtTop()` in `src/magic/prefs.ts`).
  - The chime still needs the visitor's click. `data-intro="shown|none"` on `<html>` says what the page decided
    (the tests read it).
- **Budgets** (measured, `docs/revamp/redesign/stage2a/numbers.json`): beyond the characters' own meshes, on
  desktop at most 4 draw calls and about 75 particles at the summoning peak, 2 draw calls and 5 particles in a
  flight, 1 draw call (the die-cut quad) and 0 particles at rest (no frames drawn). On phones 0 extra draw calls
  at rest and in a flight between perches (no die-cut quad), plus one per effect that is alive.
- **Lights and the orb** take their colours from the palette (`src/magic/palette.ts`): white sky, key and rim,
  the `panel` grey as floor bounce, `on-blue` as the fill, `blue` for the staff orb. No warm tint.
- **Off:** reduced motion (also when it is turned on mid-visit), Save-Data, no WebGL, the low tier, a model that
  fails. Then nothing 3D loads and each scene is one still: `wizard-cutout.webp` in the hero, `frosty-cutout.webp`
  at each perch (`PerchStill`). `html.magic-wizard` and `html.magic-live` hide the stills while the live
  characters are up.
- Older sections (2b) still use the earlier stage boxes and behaviours: Experience looks at the milestones,
  Knowledge breathes ice once, Contact sleeps. The Skills stage box went with the Skills section (2026-12-07);
  its behaviour (`tech`: he reads his spellbook) stays in `src/magic/choreography.ts` for 2b to place again.
- Shipped models: dragon, dragon-mobile, wizard, wizard-mobile, staff, spellbook (unchanged in 2a).

## Wand, trail and night sky (owner, 2026-12-28; `src/sky/`)

The owner asked for a magic wand cursor with a magic effect, a background effect, and a really dark night with
stars and a moon.

- **Wand cursor.** Real CSS cursors (no lag, exact clicks): `public/cursors/`, 32px and 64px PNGs drawn by
  `scripts/build-cursors.ts` in the sticker style (ink outline, white keyline, blue, a four-point star at the tip).
  Hotspot 8 8, the star. `image-set` for hi-dpi with a plain `url` before it. Only under `(pointer: fine)`. Links,
  buttons, summaries, graph labels and anything marked `data-hot` get the **charged** wand (fallback `pointer`).
  Text fields keep the text cursor, grab and grabbing keep the hand, a disabled button is not charged. Scripts mark
  "you can click this" with `data-hot`, never with an inline cursor (`OrbitControls` writes one; the graph clears
  it). The cursor colours are baked into the images: they do not follow the theme.
- **Trail** (`trail.ts`, `pointerFx.ts`): small four-point stars and dust from the wand's tip that drift, shrink and
  fade within 0.9 s; a click throws a ring of 14. At most 64 particles. Colours from the tokens (`blue`,
  `star-bright`, `tone`). Two canvases, `aria-hidden`, no pointer events: the trail above the content (z 70), the
  glow behind it (z -1). Mouse only, never over a text field. DPR capped at 2. Driven by `gsap.ticker`; the loop
  stops when nothing is alive and when the tab is hidden. The code is its own chunk, loaded on the first mouse
  move.
- **Glow**: stars near the wand brighten and shift a little. In dark they also get a soft halo.
- **Star field** (`NightSky.tsx`, `stars.ts`): 170 seeded stars, denser at the top, a fixed still layer behind the
  page, in the server HTML (it needs no JavaScript). Faint dots in light, stars in dark. Cards stay solid; the
  quiet sections use `veil` and the footer no ground of its own, so the sky shows.
- **Night** (`HeroNight.tsx`, dark only): one waxing gibbous moon with seas and craters, and a few bright stars.
  They stand only where the hero has no text: the page gutters, the strip above the title and, from 44rem, beside
  it. The moon: beside the title on phones (beside the name from 27rem), in the top right corner from 44rem, larger
  from 64rem and 90rem. `e2e/sky.spec.ts` checks it against the title, buttons, header, wizard, perch and logos from
  320 to 1920. Frosty never picks a rest on the moon. The intro has its own ground, so the sky appears as it goes.
- **Motion**: under `prefers-reduced-motion` there is no trail, burst, twinkle or pointer response, live too; the
  wand and the still sky stay. A few stars twinkle twice when the night comes on (under 4 s), then nothing moves on
  its own. The night fades with the theme's 220ms.

## Motion

One ease family, expo out (`--ease-out-expo`, cubic-bezier(0.16, 1, 0.3, 1); `expo.out` in GSAP), and one
duration ladder: hover 200ms, reveal 900ms, intro 1400ms (the 500ms menu step went with the menu).

1. **CSS**: hover and focus colour changes, the theme's 220ms colour fade, the intro's words and the hero setting.
2. **Scroll layer** (`src/motion/`, loaded after the page is idle, as separate chunks):
   - `scroll.ts`: one Lenis instance driven by `gsap.ticker`, feeding `ScrollTrigger.update`. A weighted wheel
     (lerp 0.085). Anchors glide on expo out for 0.9 to 1.5s by distance, land below the header, update the URL
     and move focus. No snapping, no pinning, no scroll hijack; touch, keyboard, Page Down, Home, End and
     find-in-page are the browser's own.
   - `sections.ts`: one scrubbed, reversible choreography per section, transforms and opacity only (plus the
     clip-path on the graph stage), hidden start states set in JS only. Hero: the copy leaves a little ahead of
     the page and the skill words drift at their depths. About: the letter is laid down and its lines settle,
     then the rules. A perch is never moved by this layer.
   - `potions.ts` (owner, 2026-12-07): the one motion that is not scrubbed. When a topic group of the Knowledge
     section that was not seen yet comes into view, its potion's cork pops, a few blue stars rise, and the
     group's tiles fly out of the bottle mouth to their places (a little past them and back, with a small tilt
     that settles; `back.out` on the way down, expo out sideways). Once a page load for each group, then still
     and marked `data-potion="open"`. The tiles are in the server HTML in their final places and only transforms
     and opacity move them, so nothing shifts (CLS 0) and links, order and text never change. A group already on
     screen when the layer starts keeps its tiles as they are (its potion just opens). Not with Save-Data. A
     waiting group's tiles are hidden by the stylesheet (`[data-potion='corked']`), so they carry nothing inline;
     while a group pops, Frosty takes its whole list as taken ground (he never picks a rest where a tile is about
     to land). Round 5 (2026-12-07):
     - One budget (`budget.ts`): all the automatic bursts of a page load together move for 5 s at most (the time
       during which at least one runs). A group whose burst no longer fits opens in place, with no motion. The
       automatic paces are sized so that all six groups fit, also one at a time: a burst is at most 1.9 s from
       64rem (two rows of three: 2 x 2.14 s), 1.45 s from 48rem (three rows of two: 3 x 1.57 s) and 0.76 s on
       phones (6 x 0.76 s).
     - A burst never runs unseen: it ends at once (tiles in place) when the tab goes to the background or its
       group leaves the view, and a group that comes into view in a hidden tab opens without one.
     - Focus is never on a tile that is hidden or in flight: a tile that takes focus before its group was seen or
       in the middle of its burst ends that at once, so the ring is on a tile in its place.
     - Nothing inline is left: when a burst ends the tiles' `style` attributes are removed. The cork and the
       stars are played by the stylesheet (`@keyframes potion-cork`, `potion-puff`, while the group is marked
       `bursting`; `transform-box: fill-box`), so no script writes on an SVG part.
     - The potion is a button ("Shake the Frontend potion", 44 px or more, hover and focus turn its lip and cork
       blue): a click, tap, Enter or Space plays its group's pop-out again, with its sound. A replay is the
       visitor's own action, so it is not counted in the budget; one group at a time, a new click starts it
       again, at most 1.9 s (1.15 s on phones). Without the motion layer (reduced motion, Save-Data) the click
       takes the cork off at once: a still.
   - `prefers-reduced-motion: reduce`: no Lenis, no GSAP chunk, every element in its final state (potions corked).
3. **Chat hint** ("Talk with my AI", `ChatWidget.tsx`, `.chat-hint`; owner, 2026-12-07): shown in the hero, folded
   into the round button once the hero's bottom has passed mid-screen, back at the top. Measured on the hero's
   own box on scroll and resize (round 5: not through an observer with a percentage margin), and never folded at
   the very top of the page, whatever the window's height. The fold is widths and colours only, 200ms on expo
   out; instant under reduced motion. The round button is on every section.
4. **Sound** (`src/magic/sound.ts`; owner, 2026-12-07): four short sounds made with the Web Audio API (no audio
   file, no dependency): a chime when the intro's cast begins, a cork pop with a glitter for a potion, a soft
   whoosh with an icy crackle for Frosty's breath, a small "achoo" for his sneeze. Each under 1.5 s, no loop, no
   music. On by default.
   - Level (owner, 2026-12-07: louder): master gain 0.36 (it was 0.2), then a limiter (a DynamicsCompressor:
     threshold -6 dB, knee 0, ratio 20, attack 3 ms, release 100 ms) before the output, so nothing clips.
   - Nothing exists before the visitor's first real gesture: the AudioContext is made inside a trusted
     `pointerup`, `touchend`, `click` or `keydown` that the browser counts as an activation. Not `pointerdown`
     (a touch that starts a scroll begins with one), and never a scripted event, a scroll, a move or a focus.
   - Nothing plays when muted or in a hidden tab, and a sound that is playing stops at once when the visitor
     mutes or the tab is hidden (a 30 ms fade, then its nodes are disconnected). A sound that ends leaves no
     node behind.
   - One voice of a sound at a time, a fading one counted: the same sound played again fades the old voice out
     first, and the new one starts only when the old one has left the graph (about 50 ms). Plays that come
     inside that time share the voice that follows.
   - Reduced motion does not mute: the sounds answer a click, and the speaker button is their control.
   - **Speaker button** (`SoundToggle.tsx`): a round 44 px sticker beside the seal, in the header bar at every
     width (the pill in the phone menu went with the menu). `aria-pressed` is true while the sound is on and
     its name says the state ("Sound on" / "Sound off"). The same box in both states, so nothing in the header
     moves. The choice is kept in `localStorage` (`magic:sound` = `off`).
5. **Frosty's icy breath** (`MagicRig.ts`, `MagicEffects.flame`; owner, 2026-12-07): a tap on him or the Pet
   button plays his `IceBreath` clip, and while it blows a frost flame leaves his muzzle the way he faces.
   - Bigger since round 6 (owner, 2026-12-07): it carries about 2.2 times his height (1.1 before, so twice as
     long and twice as wide at its end): a dense core of blue and blue-white glows in front of his mouth, a body
     of soft glows for about two thirds of the way, then ice sparkles and small snowflakes to the end. Blue and
     its pale blue-white only, never a warm colour. On a phone it is the same breath at his smaller size.
   - Time is unchanged: emitted for 0.63 s, every particle lives 0.55 s at the most (1.18 s in all, the limit is
     1.2 s), then he settles. The burst a tap opens is 4.2 s, so the canvas is calm again inside 5 s. The answer
     runs on the wall clock with a deadline, so it takes the same time on a slow device (round 6, A4).
   - Asleep at Contact the answer is the whole trip (round 7): he wakes at 1.9 times the clip's speed, answers
     (the breath or the sneeze; a Contact link that takes the pointer or the focus gets a head tilt and 0.8 s
     awake), and lies down again at 1.9 times, 3.8 s in all. The deadline is never later than 4.3 s after the
     tap or the link, so no frame is drawn 5 s after it, also at 2 frames a second.
   - The pools are the budget: 48 snowflakes, 72 sparkles and 128 glows, 248 at the most on the high tier (the
     limit is 700 and 8 extra draw calls); on a phone the pools are cut to fit 120 together (the limit: 120 and
     3 extra draw calls). Three effect draw calls. Its sound is unchanged (the breath is no longer in time).
   - No 3D layer under reduced motion, so no breath there: his still stays.
   - **Sneeze** (round 6): a tap on his nose (the zone around his nostrils, measured from the jaw bone) makes
     him sneeze on 65% of those taps and at most once in 8 s, with its sound 0.7 s into the Sneeze clip and a
     small snow puff from his nose at 0.9 s. Every other tap, and a tap anywhere else on him, is the breath.

## Component inventory

| Component | File | Notes |
|---|---|---|
| Skip link | `src/components/SiteHeader.tsx` (`SkipLink`) | first focusable element, an ink sticker on focus |
| Site header | `src/components/SiteHeader.tsx` | see Header |
| Sticker, Star, Seal | `src/components/Sticker.tsx` | see Stickers |
| Chapter label | `src/components/ChapterLabel.tsx` | numeral, chapter name, plain word |
| Section header | `src/components/SectionHeader.tsx` | chapter label + h2 |
| Stage, PerchStill | `src/components/Stage.tsx` | a character's box; `perch` marks a landing place |
| Buttons | `.btn`, `.btn-primary` in `styles.css` | sticker aliases, 44px+ |
| Link | `.link` | underlined, blue |
| Icons | `src/components/Icon.tsx` | Tabler path data (MIT), stroke icons only |
| Chat widget | `src/components/ChatWidget.tsx` | behaviour unchanged; sticker borders and shadow; the hint folds past the hero |
| Potion | `src/components/Potion.tsx` | the sticker at the head of each topic group: three bottle shapes, liquid in the group colour; inside a button that replays its pop-out |
| Night sky | `src/sky/NightSky.tsx`, `HeroNight.tsx`, `stars.ts` | still SVG, decoration only; see Wand, trail and night sky |
| Wand magic | `src/sky/startPointerFx.ts`, `pointerFx.ts`, `trail.ts`, `public/cursors/` | the trail and glow; mouse only, off under reduced motion |
| Speaker button | `src/components/SoundToggle.tsx` | mutes the magic sounds; round sticker in the header at every width |
| Dark mode button | `src/components/ThemeToggle.tsx`, `src/store/theme.ts`, `public/theme-init.js` | see Dark mode; round sticker beside the speaker button |
| Experience, Projects, Pricing, Services, Certificates, Contact | `src/sections/` | new tokens, fonts and chapter labels; full redesign in 2b |
| Knowledge node page | `src/pages/KnowledgeNodePage.tsx` | breadcrumb, summary, connections, related projects |

## Skills: among the Knowledge tiles (marks: the hero stack, the Knowledge tiles and the footer)

Owner decision, 2026-12-07 (later the same day than the ones below): there is no separate Skills section. The
Knowledge section is its title, the graph, then the tiles in their six groups, and those tiles are the skills
list too. Every item of `src/content/skills.ts` is there once: 25 are topics, so the topic's tile is the skill's
tile (`SKILL_TOPIC`; "Hostinger" is the topic "Hostinger / VPS"); the six with no topic page (Next.js and Expo
in Frontend, WebSocket in Backend, NoSQL and Linux in DevOps, AI chatbots in AI & Agents; `SKILL_ONLY`) are tiles
of the same look that are not links: a span, no hover change, nothing to focus. No topic page or graph node was
added for them. `skills.ts` (three groups, 31 items, verbatim) is still what the chat prompt and the structured
data read.

Each group has a potion (`src/components/Potion.tsx`): an SVG sticker with a 2px ink outline that keeps its
width, a hard ink shadow, the liquid in the group's colour, a cork; 56 x 84 px, 44 x 66 px on phones. The group's
name is the potion's label: a tilted sticker in the display serif (the `h3`). The drawing is decoration
(`aria-hidden`, no text in the picture); the button around it carries the name ("Shake the Frontend potion").
The pop-out is in Motion (`potions.ts`). Without motion the potions stand corked until they are clicked.

Owner decisions, 2026-12-07: the twelve stack items floating in the hero are logos, not words, **in their brand
colours**; every topic under the Knowledge graph is a tile with a mark; and the footer shows WhatsApp, LinkedIn
and GitHub as round logo stickers in place of the two link lists (no Sections list, no Elsewhere list; "Replay
the magic" sits beside them, email stays the section's "Email instead" button).

- The marks are single SVG paths copied from Simple Icons (CC0) into `src/content/logos.ts`, each with its brand
  hex from the same release's data (`LOGO_HEX`; versions, source and every hex in `art/manifest/provenance.md`),
  drawn by `src/components/Logo.tsx`. No hex is guessed.
- Hero: twelve logos in three depths. Depth is size and a light blur only (0.3 px and 0.7 px): no grey wash, no
  opacity under 0.85. Decoration (aria-hidden); their names are one visually hidden line in the hero. Phones keep
  two (Docker and React).
  - Sizes (owner, 2026-12-07: 1.3 times bigger at every depth): near 44 px, mid 39 px, far 52 px from 44rem (they
    were 34, 30 and 40); on phones 31.2, 28.6 and 33.8 px (24, 22 and 26). Positions are kept, but for three
    that would touch something: TypeScript and Claude Code moved right (81% to 88%, 84% to 89%), clear of Frosty
    at 1024, and Node-RED moved down and left (77%/70% to 75%/77%), clear of React, which it touched before.
  - No logo touches hero text, a control, a star, the wizard, Frosty or another logo (4 px of air at the least;
    `e2e/site.spec.ts` at 320, 390, 1024, 1440 and 1920).
  - In dark mode they keep their brand colours; the dark ones get the thin `ink` outline (see Dark mode).
- Knowledge topic tiles: a sticker per topic (44 px, the mark and the name, a link to `/knowledge/<slug>/`).
  A real brand gets its Simple Icons mark in its brand hex; a concept gets a line icon copied from Lucide (ISC)
  in its category colour; one of Safwan's own products gets a two-letter monogram in its category colour (no
  product logo is invented or downloaded). The list is `src/content/topicMarks.ts`. Hover changes the text
  colour only.
- Footer: ink on white (white on blue on hover), never brand colours. Links with the channel as accessible name,
  52 px round, hard ink shadow.
- The colour of a mark is an SVG attribute on its path, never a style attribute (CSP `style-src 'self'`).

Every tile's name is text: accessible, crawlable, and the mark beside it is decoration.

## Breakpoints

| Width | Layout |
|---|---|
| < 22.5rem (320) | smaller hero label, narrower wizard |
| phone (375 / 390) | one column, sticky header bar with the four stickers (seal, speaker, dark mode, Start a project) |
| 44rem (704) | floating header, larger type, the desktop hero and letter layout; the motto and the rules share the row evenly |
| 64rem (1024) | the motto column is a fixed 25rem |
| 90rem (1440) | design reference width |

Verified with `e2e/site.spec.ts` and `e2e/motion.spec.ts` (no sideways scroll from 320 to 1920, with and without
motion) and `e2e/stage2a-shots.spec.ts` (the review shots and the draw-call numbers).

## Writing

Plain, warm, specific. Chapter names carry the school theme; everything else is plain words. No RPG terms (quest,
level, party, loot...). No en or em dashes in visible text. Binaqi's own product copy ("small quests with XP") is
a fact about Binaqi and stays.

---

## Redesign 2026-12 concepts

Stage 1 of the full redesign, written 2026-12-06 and reworked the same day after five owner updates. Concept only:
nothing under `src/` changed. The owner picks one; stage 2 rebuilds every section in it and then rewrites the
sections above (tokens, type, motion, components). Until then the sections above describe the site as it is built
today.

- Mocks (static, real content): `docs/revamp/redesign/concept-a.html`, `concept-b.html`, `concept-c.html`.
- Screenshots: `docs/revamp/redesign/shots/concept-<a|b|c>-<1440|390>.png` (first screen),
  `concept-<a|b|c>-intro-1440.png` (first visit, before the click), `concept-<a|b|c>-summon-1440.png` (the
  summoning) and `concept-<a|b|c>-summon-390.png` (phone hero just after the first touch).
- Reference study (internal only, never shipped): `docs/revamp/redesign/ref/`.
- Earlier rounds, kept only for comparison: `docs/revamp/redesign/round1/` (Perch, Marginalia, Constellation, made
  before the reference was named) and `round2-drafts/` (sticker and parchment drafts, dropped by the minimalist
  update).

### Owner decisions for the redesign (2026-12-06, binding, they replace the older rules where they differ)

1. Awwwards Site of the Day level. Full freedom on type and colour: Poppins may go.
2. Kept in every concept: the clay wizard and the summoning intro on desktop, Frosty following the visitor through
   the sections, the 3D Knowledge Universe graph, all real content.
3. Phones get no automatic intro (3D loads on first touch). No pause button anywhere. The current employer shows as
   "Confidential". Project images are real screenshots. Nothing sits under the phone header. Frosty may pass over
   text while travelling on desktop but never rests on it.
4. Style reference: deckerj.com. Take the style, not the content. Where it breaks the house rule, keep the look
   and follow the rule.
5. Mood: a magical wizarding school, original. No names, crests, fonts, quotes or colour sets from any book or
   film. Our own seal from his initials, our own chapter names, an academy name only if the owner supplies one.
6. The first-visit intro stays in every concept and is redesigned as a real scene (a place, light, depth, a reason
   to click, a payoff). The characters get cuter in stage 2 and the scenes get budgeted effects.
7. Minimalist first. The mood comes from the 3D scenes, light and motion plus a few precise cues (the seal, the
   chapter names). No parchment, medieval borders, blackletter, gold foil, gradients on text, glass, glow buttons,
   pills everywhere, shadow cards, emoji or the centred SaaS hero. Not Poppins, Inter, Space Grotesk, Syne,
   Fraunces or Instrument Serif.
8. Colour theme: white, petrol blue and peach. Petrol is the ink and the brand; peach is the one accent and is
   never text or a thin line on white.

### Design Read

A Malaysian software tech lead who also takes client work, read by clients deciding whether to message and by
recruiters scanning in under a minute: calm, exact, warm; a white editorial page where the only theatre is a
small original academy world seen through its 3D scenes (shed for the discipline, the-power-of-storytelling for
one creature carried through the whole visit).

### Evidence contract

- **Surface:** showcase web, one long home page plus knowledge node pages. Full house rule and jury score apply.
- **Job:** in one screen, say who Safwan is and that he is available; within a minute, prove it (experience,
  shipped projects); make messaging him one tap.
- **Primary action:** "Start a project" (WhatsApp, prefilled). Secondary: "View projects".
- **Hierarchy:** name, role, availability, primary action, then proof (About, Experience, Projects), then the offer
  (Services, Pricing), then Contact. The world supports the read and never competes with a fact.
- **Viewports:** 390x844 and 1440x900. Both are composed on their own in every mock.
- **What the brand really has:** two finished clay characters with 41 animation clips between them, a real graph
  (60 topics, 95 connections, every edge with a written reason), six shipped projects with real screenshots, nine
  years of dated experience, and a motto in his own voice ("Cheap cheap no good, good good no cheap.").
- **Faults of the current build these concepts must fix** (looked at 2026-12-06 on the `portfolio-check`
  container): Frosty is white clay on a white page; the hero is the template order with the dragon parked in a
  box; the phone first screen has no character; every section is the same two-column block; the intro is a lone
  wizard on white with a line of text and reads unfinished.
- **Content states** (same in all three): loading = the still poster is the page, 3D swaps in after LCP; empty =
  not applicable, all content is static; error (no WebGL, model fails, Save-Data) = the still stays, nothing is
  missing; partial = graph list shows without the canvas; success and permission = not applicable. The chat widget
  keeps its own states from the current build. None of these were tested in stage 1.

### Reference observation: deckerj.com (measured in Edge at 1440x900 and 390x844 on 2026-12-06)

Screenshots and raw measurements are in `docs/revamp/redesign/ref/` (`ref-facts.json`, `ref-facts-2.json`).

- **Type:** four families. Bricolage Grotesque for display (h1 57.6px, weight 720, tracking -0.02em, centred; h2
  46 to 76px; the footer name 248px at weight 760, tracking -0.065em, line height 0.78, every letter its own
  element; 74px on the phone). Inter for body (15px on 22.5px, grey #6B6B66) and UI (14px, 600). JetBrains Mono
  10 to 12px for labels. Reenie Beanie for one handwritten note.
- **Colour:** white ground, ink #141414, three greys (#6B6B66, #8C8C87, #9D9D98; the lightest sets the second half
  of two-tone headlines), panels #F2F2F0, one cobalt #1F3DFF (a button, a few pills, the note, the footer field),
  small pink and lime spots, a pale lavender tint behind the process section.
- **Shape:** "sticker" pills: white fill, 2px ink border, full radius, a hard 4px ink shadow with no blur, resting
  at a tilt of 3 degrees.
- **Nav:** three floating stickers on a transparent fixed header: logo left, six links in the centre (hover puts
  an ink pill behind the link, 0.3s), email with a cobalt "Copy" pill right. On the phone only the logo and a copy
  button remain: there is no navigation.
- **Layout families:** centred hero with a dotted portrait wearing a 3D hat and glasses; a scroll-lit statement
  paragraph with client logo pills; a pinned five-step process; heading left with paragraph right over a chart;
  bento cards with dot-grid panels and 01 to 04 numbers; a three-card row; a "Selected work" board of scattered
  logo pills; a draggable objects board; a cobalt footer field with a 40px top radius, clock widgets and the giant
  name. Inner grids of nine columns, 1392px of content at 1440.
- **Motion:** native scroll with CSS sticky blocks (no smooth-scroll library found). Main ease
  cubic-bezier(0.2, 0.8, 0.2, 1), an overshoot ease on the stickers, durations 0.3, 0.5 and 0.9s. Five pinned
  blocks, the longest 5580px for a 900px view. 57 animations run at rest. The page is 16,556px tall.
- **Hover:** the logo sticker straightens from its tilt, footer pills shift, nav links flip to an ink fill.
- **Cursor:** native, never hidden.
- **Signature moment:** the author's own 3D objects used as a recurring mark (on the portrait, in the logo, inline
  in a sentence, on the first letter of the footer name), and the pinned hero where scrolling lifts the hat and
  glasses off the portrait.
- **Weak spots seen:** no skip link; nav focus ring is the browser's 1px default; under reduced motion 9
  animations still run; the headline is not visible until about 1.3s; the phone has no navigation.

**What we take:** a white page with one ink and one owned colour used as a whole field; a three-part header (mark,
text nav, one action); two-tone headlines where the second voice is a lighter step of the ink; a statement
paragraph that lights as you read it; a work board plus a plain index; the giant name as a closing field; the
author's own 3D objects as the recurring mark (here the wizard, Frosty and the seal); fast, short, eased moves.

**What we changed, and why:**

| The reference does | We do | Why |
|---|---|---|
| Inter body, four families | Switzer body, two families per concept | owner bans Inter; house rule allows two families |
| Sticker pills, bento card shells, centred hero | text links, hairline rows, 2px corners, left-set hero | owner's minimalist update bans pills everywhere, card grids and the centred SaaS hero |
| Stickers tilt and move on hover | tonal hover inside a box that does not move | house rule: hover never moves the box |
| Overshoot ease beside the main ease | one ease family (expo-out) and one ladder | house rule: one clock |
| Pins of 3060px and 5580px | no pin, or one short pin on desktop only | house rule: no scroll-jacking that fights the visitor |
| 57 animations at rest | nothing loops past 5s; ambient effects run in short bursts | no pause button is allowed, so nothing may need one |
| Transparent floating header | solid white bar with a hairline | owner: nothing sits under the phone header |
| No phone navigation | a "Menu" control on phones | visitors must reach all nine sections |
| Default 1px focus, no skip link | 2px petrol ring with a peach halo, skip link first | house rule accessibility floor |
| Headline appears late | content visible at first paint | house rule: content visible by default |
| Client logo pills, drawn product UI | text ("Confidential", skills as words), real screenshots | owner rules |
| Decorative 01 to 04 | chapter numerals that are the real section order | house rule: conventions must carry real information |
| Cobalt plus pink and lime | petrol plus one peach | owner's colour theme |

### The system all three concepts share

**Palette** (contrast from `contrast-check.py`, WCAG ratio; AA needs 4.5 for text, 3.0 for large text):

| Token | Hex | Use | Contrast |
|---|---|---|---|
| ground | #FFFFFF | the page | |
| ink (petrol) | #124E5E | every word on white, the seal, buttons, the world's walls and sky | on white 9.22; white on it 9.22 |
| deep | #0C3A47 | petrol one step down: depth, floors, horizons | white on it 12.27; pale on it 8.30; peach on it 7.94 |
| soft | #3D6976 | secondary copy on white | on white 6.03; on tint 5.23 |
| tone | #628890 | second voice of a headline, 24px and up only | on white 3.86 (large text only) |
| tint | #E9F0F1 | picture mats, mock labels | ink on it 7.99 |
| rule | #BFD0D4 | hairlines (never text) | on white 1.59 |
| pale | #C4D8DC | secondary copy, chart lines and labels on petrol | on ink 6.24; on #0F4453 7.20 |
| peach | #FFC3A3 | warm light, hover and focus, the star you are on, Frosty's blush | on white 1.55 (fails); on ink 5.97; ink on it 5.97 |

Scene-only steps with no text rule of their own: #0F4453 (sky gradient end; white on it 10.65, peach on it 6.89),
#1B5868 (window light in B; white on it 7.95), #0A323D (hall floor in B; white on it 13.67).

Rules that follow from the numbers:

- Peach is never text and never a thin line on white (1.55). On white it appears only as a filled hover or focus
  halo behind petrol text (5.97) or as soft light. On petrol it may be text and line (5.97 and up).
- Tone (3.86) is for large type only. Small secondary text uses soft (6.03).
- Frosty's lit clay (#EAE8E7) is 1.22 on white and 7.55 on petrol. He rests only where petrol is behind him: the
  alcove (A), the picture (B), the night (C). When he flies across white he carries a petrol contact shadow and a
  petrol rim, and he never stops there.
- Focus: 2px petrol outline (9.22) with a 7px peach halo; on petrol fields the outline is white.
- Peach is well under 5% of any screen. No other hue is added: the wizard's blue robe and Frosty's tan wings are
  the characters' own materials.

**Type:** one display face per concept (below) and Switzer (Indian Type Foundry, via Fontshare) for body, labels
and controls: 17px on 1.55, 13 to 15px labels. Two families per concept, self-hosted variable WOFF2,
`font-synthesis: none`.

**Shape:** 2px corners on controls, square picture frames, hairlines. The only round things are the seal and the
world's own arches and rings.

**Motion:** one ease (expo-out, `cubic-bezier(0.16, 1, 0.3, 1)`), one ladder: hover 200ms, menus 500ms, reveals
900ms, intro beats up to 1400ms. Order on every screen: world first, type second, chrome last. Hovers change
tone, never position. Native scroll (Lenis as today), no pins on phones. Reduced motion is a designed still: the
world is one lit frame, type is in place, the intro is skipped.

**The academy cues** (the whole list; nothing else is themed):

- The seal: a round petrol mark with "SH". It sits in the header, signs the admission letter and closes the page.
- Chapter names with roman numerals that are the real section order. Owner-supplied: I About = The Admission
  Letter, III Skills = The Spellbook, IV Knowledge = The Star Chart, V Projects = The Trophy Room. Proposed for
  approval: II Experience = The Record, VI Services = The Lessons, VII Pricing = The Fees, VIII Certifications =
  The Diplomas, IX Contact = The Dragon Post.
- Changed: the owner's "The Owl Post" for Contact. That exact phrase is a chapter title and the mail system in
  the books the owner told us to stay clear of, so the mocks use "The Dragon Post" (Frosty carries the message).
  "The Trophy Room" is plain English but is also a room in those books; "The Gallery" is the fallback if the owner
  wants zero overlap.
- The academy name: none exists in his real content, so the letterhead shows a `[ACADEMY NAME]` slot for the
  owner. Nothing is invented.
- The wizard is the headmaster and Frosty is his familiar. Copy stays plain; the Writing section's rule against
  role-play terms in body copy still holds.

### Cuter characters (proposals for stage 2, made in the Blender pipeline: `art/scripts`, `art/manifest`)

Both characters stay original. Nothing here was built in stage 1; the mocks show today's fallback renders.

- **Wizard (headmaster)** (`wizard_model.py`, `wizard_rig.py`, `wizard_anim.py`): about two heads tall (bigger
  head, shorter robe, bigger hands); eyes about 1.5 times larger with an iris ring and two catchlights; peach
  cheek blush; rounder nose; softer moustache and friendlier brows; a soft bend at the hat tip; the staff orb gets
  an inner peach core. Idle: a slow bob, a blink every 3 to 5s, beard sway, a small nod when the pointer comes
  close.
- **Frosty (familiar)** (`dragon_model.py`, `dragon_v3_sculpt.py`, `dragon_rig.py`, `dragon_anim.py`): head about
  the size of the body; shorter snout; eyes about 10% larger with a second catchlight; peach blush; rounder horn
  and wing tips; chubbier paws; an ice-crystal tail tip. Idle: blink, tail wag, a head tilt toward the pointer, a
  small sneeze of snow as a rare beat.
- **Shading and light** (`dragon_bake.py`, `art/manifest/materials.md`): soft clay with wrap lighting, or a soft
  three-band toon ramp if the owner prefers; a peach key light and a cool petrol rim so white clay separates from
  light grounds; a petrol-tinted contact shadow instead of grey.
- **Clips to add to `art/manifest/animations.json`:** wizard `summon_cast` (staff up, hold, release), Frosty
  `rise_from_ring`, `shake_off_ice` and `land_soft`. Each under 2.5s.

### Effects and budgets (shared rules; per-concept lists are below; all numbers are estimates, not measured)

- Desktop peak, only during the summoning (about 4s): at most 8 extra draw calls and 700 particles. Desktop
  steady state: at most 3 extra draw calls and 150 particles.
- Phone and low tier: at most 3 extra draw calls and 120 particles, no post-processing, no bloom. The first visit
  on a phone loads none of it until the first touch.
- Particles are one GPU points object per effect. Candles and crystals are instanced. No per-candle lights: the
  warm light is baked or one moving point light.
- Nothing loops past 5s. Flicker, motes and snow run as bursts of at most 5s when a scene enters view or the
  pointer moves in it, then settle to a still. This follows from "no pause button": a loop longer than 5s would
  need one (WCAG 2.2.2). If the owner wants constant flicker, that rule has to be revisited.
- Reduced motion, Save-Data or no WebGL: every effect is off and each scene is one lit still.

### Concept A: Alcove (reference-led, the most white)

- **Idea:** the page is a quiet white corridor. Each chapter has one arched alcove cut into it, and the academy
  lives only inside those alcoves.
- **Metaphor:** a lit niche in a long wall. You walk past rooms and one of them is always awake.
- **Signature:** Frosty waits in the alcove of the chapter you are reading. The visitor plays it: scrolling sends
  him to the next alcove, the pointer near an alcove warms its light and turns his head, and a click on a chapter
  label calls him there. With motion off the still is the idea: a white page, one petrol arch, two clay figures
  standing on the page's own rule. It returns in the intro (the first alcove), the hero, each chapter's alcove,
  the motto nook, and the petrol closing field where he perches on the rule beside "Replay the magic".
- **Direction line:** `Editorial catalogue (+ Object hero) for Safwan Hakim: Frosty waits in the lit alcove of the chapter you are reading. Ground #FFFFFF, ink #124E5E, accent #FFC3A3. Display Zodiak at 176px. Clock expo-out, ladder 200/500/900/1400ms.`
- **Dials:** variance 7 / motion 6 / density 3.
- **Type:** Zodiak (Indian Type Foundry, Fontshare), a refined editorial serif: 400 roman, with its italic as the
  second voice of each headline. 176px at 1440 and 86px at 390, tracking -0.045em, line height 0.84. Switzer body.
- **Leans on the reference:** most. Header in three parts, two-tone headlines, lit statement, work board with an
  offset second piece plus an index, a petrol closing field with the giant name.
- **Layout families:** name beside an alcove standing on the facts rule; letter (letterhead line, statement,
  signature and seal); motto with a small nook; hairline rows; offset picture pair with an index; closing field.
- **Staging:** the alcove is a petrol arch that stands on a hairline, so both characters have petrol behind them
  and their feet on the page's own rule. Frosty flies between alcoves and may cross text only then.
- **Intro (desktop, first visit):** a white screen with one alcove, 470px wide. The headmaster stands in it; his
  staff orb throws peach light on the wall and a pool of light out across the white floor toward the visitor, a
  few motes hang in the arch, and "Click to begin the magic." sits in that pool. The reason to click is the light
  reaching out; the whole alcove is the target. "Skip intro" stays top right.
- **Summoning:** on click the alcove opens to 1040px (900ms), a ring written with his real tools (PHP, Laravel,
  Vue.js and the rest) draws flat on the floor, a peach trail runs from the orb, and Frosty rises above the ring
  in a burst of ice. The alcove then narrows to its hero place, Frosty lands beside the headmaster, and the name
  sets. About 4s from click to hero.
- **Phone:** no intro. The still hero is the first screen; on first touch the 3D loads and the same ring and ice
  burst play once, small, inside the hero alcove (`concept-a-summon-390.png`).
- **Effects and budget:** motes 120 points (40 on phone); orb glow one additive quad; floor light pool one DOM
  gradient; rune ring one quad with an SDF text texture; ice burst 40 instanced crystals for 1.2s (12 on phone);
  staff trail one ribbon of 32 segments during the cast only. Peak about 6 draw calls and 260 particles.
- **References (casebook):** shed (a white page and one colour used with discipline), tracing-art (a large serif
  with real objects standing beside the text), the-watch (one object and big type composed as a still that
  survives motion off).
- **Scores:** originality 3, fit 5, feasibility 5, portability 3.
- **Performance cost (estimates):** fonts 125.3KB WOFF2 (Zodiak 37.4KB, Zodiak italic 44.7KB, Switzer 43.2KB)
  against 32.1KB of Poppins today; preload the roman and Switzer (80.6KB) and let the italic load late. One
  canvas, one scene, as today: the alcoves are DOM boxes the existing stage anchors move to. Lowest risk to the
  Lighthouse 100 of the three.

### Concept B: Portrait (balanced)

- **Idea:** the page is a white gallery wall. The academy is seen only through framed pictures, and the pictures
  are alive.
- **Metaphor:** portraits in a school corridor whose subjects move when you look at them.
- **Signature:** every picture on the page is a live room, and Frosty flies from frame to frame as you read. The
  visitor plays it: the pointer moves the candlelight and the depth inside a frame, scrolling sends Frosty out of
  one picture and into the next, and a click on a picture gives its small moment (the headmaster nods, Frosty
  shakes off snow). With motion off the still is the idea: a 235px name over one petrol picture of a candlelit
  hall. It returns in the intro (one picture as large as the screen), the hero, the About portrait, a small
  picture per chapter, the project frames (real screenshots hang in the same frames) and the closing picture.
- **Direction line:** `Kinetic poster (+ Illustrated story) for Safwan Hakim: every picture on the page is a live room and Frosty flies from frame to frame. Ground #FFFFFF, ink #124E5E, accent #FFC3A3. Display Cabinet Grotesk at 235px. Clock expo-out, ladder 200/500/900/1400ms.`
- **Dials:** variance 8 / motion 7 / density 3.
- **Type:** Cabinet Grotesk (Indian Type Foundry, Fontshare), a precise grotesk: 800, tracking -0.055em on the
  name (one line across the page, 235px at 1440; two lines of 88px at 390), -0.04em on headings. The second voice
  is the tone step of the same weight, no italic. Switzer body.
- **Leans on the reference:** in the middle. The giant name moves from the footer to the hero; the reference's
  recurring 3D object becomes the recurring picture; headings left with copy right; skills as one large run of
  words instead of logo pills.
- **Layout families:** name poster over a picture and a facts table; sticky tall portrait beside the letter;
  heading with a small picture; a typographic table (the Spellbook); picture pairs with an index (Projects, not
  mocked); a closing picture.
- **Staging:** both characters stand on the hall floor inside the frame, with petrol behind them. Frosty leaves
  through a frame edge and enters the next; over white he is in flight only, with a petrol shadow and rim.
- **Intro (desktop, first visit):** one framed picture fills the screen inside a white mat: a long hall, tall
  window shapes, ten floating candles, the headmaster small at the far end in the pool of his staff light, and
  "Click to begin the magic." on the hall floor. The reason to click is that the picture is already answering the
  pointer: the candles drift and the light leans toward it.
- **Summoning:** on click the candles flare and rise, the ring of his real tools draws on the floor in peach,
  Frosty rises above it in ice, and the headmaster lowers the staff. The frame then shrinks to its hero place
  (a clip, not a layout move) while the name sets above it. About 4s.
- **Phone:** no intro. The hero picture is a still; on first touch the 3D loads and the ring and ice play once
  inside the picture (`concept-b-summon-390.png`).
- **Effects and budget:** candles 10 instanced bodies with additive flame quads, 2 draw calls (4 candles on
  phone), flicker in the shader; motes 150 points (off on phone); rune ring one quad; ice burst 40 instanced (12
  on phone); floor flare one additive quad; parallax is camera movement, free. Peak about 7 draw calls and 300
  particles.
- **References (casebook):** champions-for-good (section edges used as the ground the figures stand on),
  leo-parpeix-portfolio-2026 (an object set against very large type with a real shadow),
  aim-ai-modernism-of-kharkiv (a visible grid that carries the concept).
- **Scores:** originality 4, fit 5, feasibility 4, portability 3.
- **Performance cost (estimates):** fonts 85.1KB WOFF2 (Cabinet Grotesk 41.9KB, Switzer 43.2KB), the lightest of
  the three. The cost is in 3D: several pictures must share one WebGL context (one canvas with a scissored view
  per frame, only the frame in view rendering; frames out of view show their last still). The hall is new set art
  for the Blender pipeline (`build_props.py`): windows, floor, candles. Middle risk to the Lighthouse 100.

### Concept C: Night Chart (magic-led)

- **Idea:** the first thing you see is the academy's night sky, and the stars are what Safwan knows. The white
  page begins underneath it.
- **Metaphor:** an observatory chart. Topics are stars, lines are real links, the headmaster reads it for you.
- **Signature:** touching a star draws its real connections. The visitor plays it: hover or tap any topic and
  lines run to everything it is linked to in `graph.json`, the star turns peach and its name sets; projects open
  their own small constellation. With motion off the still is the idea: the name beside a chart of real topics.
  It returns in the intro (one warm star), the hero chart, the motto band, each project's constellation, the Star
  Chart chapter (the full 3D graph) and the closing field.
- **Direction line:** `Archive index (+ Flown world) for Safwan Hakim: touching a star draws its real connections. Ground #FFFFFF, ink #124E5E, accent #FFC3A3. Display Gambetta at 148px. Clock expo-out, ladder 200/500/900/1400ms.`
- **Dials:** variance 8 / motion 8 / density 4.
- **Type:** Gambetta (Indian Type Foundry, Fontshare), a sharp transitional serif: 300 to 400 with its italic as
  the second voice. 148px at 1440 and 80px at 390, tracking -0.045em. Switzer body and chart labels.
- **Leans on the reference:** least. It keeps the header, the two-tone headlines and the reference's idea of one
  colour used as a whole field (their cobalt footer becomes our petrol sky, moved to the top).
- **Layout families:** full-bleed night hero with name and chart; letter in three columns under a large
  statement; a night band for the motto; a screenshot beside its constellation; an index; the full graph.
- **Staging:** the hero, the motto band and each constellation panel are petrol, so Frosty always has petrol
  behind him and stands on a darker horizon. Below the hero the page is white and he appears only in the bands.
- **Intro (desktop, first visit):** a full night sky. One warm star sits inside three chart rings above the
  headmaster, who stands small on a dark hill with his staff lit. "Click to begin the magic." sits under the
  star. The reason to click is the only warm point on the screen.
- **Summoning:** on click the star (it is Laravel) throws lines to seven of the twelve topics it is really linked
  to, their names set, and one peach line casts a ring in which Frosty comes down through falling snow. The sky
  then becomes the hero field, the chart docks right and the name sets. About 4s.
- **Phone:** no intro. The hero night is a still with a small chart; on first touch the 3D loads, Frosty comes
  down in his ring with a few snowflakes (`concept-c-summon-390.png`).
- **Effects and budget:** stars 300 points with a short twinkle burst (80 on phone); chart lines one line-segment
  object, drawn on with a dash offset; star halos instanced quads; snow 120 points for at most 3s (40 on phone);
  Frosty's ring one quad. Peak about 6 draw calls and 450 particles.
- **References (casebook):** gil-huybrecht (the index itself is the instrument), steven-com (a chosen dark with a
  slow world clock and a fast text clock), the-power-of-storytelling (one creature carried through a whole
  scroll).
- **Scores:** originality 4, fit 4, feasibility 3, portability 3.
- **Performance cost (estimates):** fonts 117.8KB WOFF2 (Gambetta 35.2KB, Gambetta italic 39.4KB, Switzer 43.2KB).
  The signature needs the graph's links on the first route: `graph.json` is 55KB raw, so stage 2 must ship a slim
  adjacency index (ids only) and keep the full file lazy. The hero chart must be a still at first paint with 3D
  after LCP. Highest risk to the Lighthouse 100, and the least white of the three: the first screen is petrol,
  which stretches "white ground" further than A or B.

### Recommendation

**Concept B, Portrait.**

- It is the most direct answer to the owner's last three updates together. The page itself is white, plain and
  typographic; all of the academy (candlelit hall, floating candles, the headmaster, the familiar) is inside the
  pictures, so the mood comes from 3D, light and motion and not from ornament.
- It solves Frosty on white by construction: he only ever rests inside a petrol picture.
- Its intro is the strongest scene of the three: a place with depth and light that already reacts before the
  click, and a payoff that ends by becoming the hero picture.
- Its still frame is ownable: a one-line 235px name over one live petrol picture.
- It has the lightest fonts (85.1KB).

A is the fallback if the owner wants the calmest and cheapest build: one scene, no new set art, the least risk.
C has the cleverest link to his real content but opens on a full petrol screen, costs the most to build and is
the easiest to mistake for a dark template.

**Weakest part of B:** the moment Frosty is between pictures. White clay over a white page is 1.22:1, so the
flight needs a petrol shadow and rim, must be short (under 900ms), and on long gaps should be a cut (out through
one frame edge, in through the next) rather than a slow glide. The second risk is several live pictures on one
page: without one shared canvas and strict "only the frame in view renders", it will cost frame rate and
Lighthouse points. The hall is also new set art that does not exist yet.

**Not done in stage 1:** no site code, no new art, no motion built (the mocks are stills). Not checked: keyboard
path, reduced motion, axe, Lighthouse, jury score, widths other than 1440 and 390. All budgets are estimates.

### Chosen direction: Admission Letter, white (owner, 2026-12-06)

The owner looked at every concept and draft and chose the round 2 draft A, "The Admission Letter"
(`docs/revamp/redesign/round2-drafts/concept-a.html`), with one change: "magic style, white colour theme". This
replaces the Recommendation above. **Not chosen:** Alcove, Portrait, Night Chart (the three minimalist concepts
above) and Summoned. The petrol and peach palette, Switzer and the "no pills, 2px corners" rules above belong to
those concepts and do not apply to the chosen direction. Stage 2 builds from the mock below and then rewrites the
token, type, motion and component sections at the top of this file.

- Mock (static, real content): `docs/revamp/redesign/concept-a2.html`. Screenshots:
  `docs/revamp/redesign/shots/concept-a2-1440.png`, `concept-a2-full-1440.png`, `concept-a2-390.png`,
  `concept-a2-full-390.png`.
- Layout kept from the draft: centred Young Serif name with the tone second line, the wizard in the middle with
  Frosty on the "Available for client work." sticker, the faint floating skill words, the facts block, the
  sticker controls (pill nav, sticker buttons, the SH wax seal), About and Projects as drafted, the blue contact
  field.

**Palette** (contrast from `contrast-check.py`, WCAG ratio; AA needs 4.5 for text, 3.0 for large text). No cream,
beige or parchment anywhere: every step under white is a cool grey.

| Token | Hex | Use | Contrast |
|---|---|---|---|
| ground | #FFFFFF | the page, stickers, the letter sheet, the graph pane | |
| mist | #F5F6F8 | dot-grid picture mats | soft on it 7.45 |
| panel | #ECEEF2 | card and frame shells | ink on it 15.58; soft on it 6.93 |
| ink | #14161B | text, 2px sticker borders, hard shadows, die-cut edge of the characters | on white 18.10; white on it 18.10 |
| soft | #4A5060 | body copy, mono labels | on white 8.05 |
| tone | #767E96 | second half of a headline, 24px and up only | on white 4.04 (large text only) |
| blue | #26419E | blue ink and blue wax, from the wizard's robe: seal, primary action, ink rules, star marks, contact field | on white 9.00; white on it 9.00 |
| line | #DCDFE6 | hairlines (never text) | on white 1.33 |
| on blue | #E4E9FF, #C9D2F7 | copy and the second headline voice on the blue field | 7.46 and 6.02 on blue |

- Decoration only, never text: the floating skill words (#9AA1B2, #B4BAC8, #CDD1DB at 2.59, 1.94 and 1.53 on
  white; `aria-hidden`), the dot grid (#C9CEDA). In stage 2 the real skills list (III The Spellbook) carries the
  words as text at AA.
- Tone drops to soft where the type is under 24px (the role line in the letter on phones).
- Graph category dots keep the site's data colours (`src/graph/palette.ts`), all 3.0 or more on white as
  graphics: #2f86c8 3.91, #2b4a80 8.77, #5b6fae 4.85, #8f6236 5.29, #64748b 4.76, #b07f2a 3.55.
- Frosty on white: his clay is near white, so he is always a die-cut sticker (2px ink edge and the hard ink
  shadow) and only ever rests on a sticker, a card edge or the frame, never on text.

**Magic on white** (the whole list): the two 3D characters, the floating skill words, the blue wax seal, the
stickers, one drawn four-point star (blue, 9 to 14px: the letterhead, the points in The Record, one beside the
wizard's staff) and the blue ink rule (2px blue: under the letterhead, on top of The Record). No parchment, gold,
glow, gradients on text or ornament borders.

**Type:** Young Serif (display, stickers, titles; 80px name, 62px section headings, 27px item titles; 42, 36 and
23px on phones), Geist (body 16 to 18px, nav 14px at weight 600), Geist Mono (labels and counts, 11 to 13px).
`font-synthesis: none`. The mock loads them from Google Fonts; stage 2 self-hosts them.

**Chapters and plain words:** each chapter sticker has its plain word beside it in small mono: I The Admission
Letter / About, II The Record / Experience, IV The Star Chart / Knowledge, V The Trophy Room / Projects, IX The
Dragon Post / Contact. The nav uses the plain words only. Mock ids: `about`, `experience`, `knowledge`,
`projects`, `contact`. The live site uses `#star-map` for Knowledge and `#tech` for Skills: stage 2 must keep the
old anchors working when it renames them.

**II The Record (Experience):** one ruled sheet under the heading "Where I have worked." with a "9 years" sticker
(Frosty rests on it). A 2px blue ink rule opens the sheet, then one hairline row per role, newest first, all
seven roles from `src/content/experience.ts`. Row grid at 1440: 216px period sticker / title, company and summary
/ the points with blue star markers. The current role has a blue period sticker and the company as a
"Confidential" sticker alone (owner, 2026-12-10: no sector beside it). Phones: one column, same order.

**IV The Star Chart (Knowledge):** heading "Explore My Knowledge Universe" and the real lead line, then one frame:
a grey shell with a white pane. Top bar: the "Search topics" sticker input, seven filter stickers (All and the six
categories with their data dots) and the count "60 topics · 95 connections". The graph fills the pane edge to
edge on white, with six real topic stickers pinned around it (one per category: PHP, LLM APIs, Raspberry Pi,
Nuxt, MySQL, Bossku Superpowers). Frosty rests on the frame's top edge. Under the frame: the six categories as
hairline rows (sticker, the real description, topic count). Phones: search full width, filters wrap, the graph
square, the topic stickers in a row under it.

- The graph picture is a real capture of the live graph in Edge from the `portfolio-check` container
  (`docs/revamp/redesign/assets/knowledge-graph-live-white-1440.png` and `-390.png`), with one change made in the
  capture browser only: the graph tile's frost background (#EAF6FF) set to white, to show the target. The
  untouched frost captures are beside them (`knowledge-graph-live-1440.png`, `-390.png`). Stage 2 has to make
  that background change in the site and recheck the white label pills on white (they hold by their shadow and
  ring only).

**Changed from the draft, besides colour:** the `[ACADEMY NAME]` slot is gone (the letterhead shows his name and
"Selangor, Malaysia"); the contact chapter is "The Dragon Post" as decided above; the nav lists only the sections
the mock has; phones and tablets get a working "Menu"; the footer name is sized to fit its field.

**Not in the mock, not checked:** Skills (III), Services, Pricing and Certifications sections; motion, the intro
and the summoning; the keyboard path, reduced motion, axe, Lighthouse and the jury score; widths other than 1440
and 390.

### Knowledge graph: only the graph, immersive (owner, 2026-12-07)

The graph stands straight on the white page: no border, radius or fill on its stage (`[data-graph-bg]` is only
the area the motion layer reveals), and **no controls**: the top bar (search, Explore, the category chips) and the
bottom bar (zoom, reset, Overview, collapse, auto-rotate, fullscreen) and the help line are gone.

- Full-bleed: the stage runs from edge to edge of the window, outside the text column (the heading and lead stay
  in the column above it). About 86vh tall from 1024 px (clamp 36rem to 64rem), about 70svh below (clamp 26rem to
  44rem). The graph and its labels fade into white at all four edges (`.graph-fade`).
- Depth: a white fog, light enough that the far side of the whole graph keeps well over half its colour.
- Settle-in: when the drawn graph first comes well into view it turns slowly for at most 4.2 s (its 1.3 s reveal
  included), then stands still. Never under reduced motion; with Save-Data there is no 3D at all.
- After that it moves only when used: drag on empty space turns it, hover shows a label and tooltip, a click or
  tap on a node opens the topic (side panel from 1024 px, bottom sheet below; the panel links to
  `/knowledge/<slug>/`). Frames are drawn only then.
- The wheel always scrolls the page, also while a drag is held; nothing can capture it. On touch screens a finger
  moving up or down on the graph scrolls the page too (touch-action pan-y), a finger moving sideways turns the
  graph, and a tap opens a topic. The way a finger sets off (its first 10 px) decides: one that set off up or
  down never turns the graph, also if it goes sideways later. Only the finger that started a gesture drives it;
  a second finger down ends it (no turn, no tap). A turn is only a turn: the camera never moves in or out with
  it. On a tall stage (a phone held upright) the graph is seen from above (40 to 70 degrees up, from the side
  where it fills the stage best) and from far enough that every topic stays in the clear part of the stage all
  the way round (`fitTurn`, within 0.92 of the way to an edge). The camera is fitted again when the stage
  changes shape (a phone turned on its side, a narrow window resized).
  After a drag the camera's glide is timed, not counted in frames: it is still within 5 s at any frame rate.
- Keyboard: the graph is focusable, arrow keys move between connected topics, Enter opens one, + and - zoom,
  0 resets. The help text is a visually hidden description (`aria-describedby="graph-help"`).
- Under it: the topics and skills as tiles under their six categories, each with its potion (above). The prerendered `/knowledge/<slug>/` pages
  and the crawlable links are unchanged.
