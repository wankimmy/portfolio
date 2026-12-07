# Round 6, part B: dark mode

Date: 2026-12-07. Branch `revamp/magic-of-engineering`, base f79ad03a, nothing committed or pushed.
Model: Claude Fable 5.2 only. The whole round, with the commands and their output, is in
`redesign-round6-report.md`.

Owner decision (2026-12-07): a dark mode toggle. **Light is the default for every visitor, whatever the system
setting.** Dark only when the visitor turns it on. The choice is remembered.

## What was built, file by file

| File | What |
|---|---|
| `src/styles.css:130-166` | The night values of the same tokens, once, under `:root[data-theme='dark']`. No component has a dark colour of its own. |
| `src/styles.css:1858-1925` | The few rules a token cannot do: the 220 ms colour fade (`.theme-fade`), the sun and moon icons, the light outline of dim brand marks (`.logo-dim`), the lifted group colours on potions and tiles. |
| `public/theme-init.js` (new) | 12 lines. Reads `localStorage.theme` in a try/catch and sets `data-theme="dark"` on `<html>`. |
| `index.html:11` | `<script src="/theme-init.js"></script>` in `<head>`, no `defer`, before the stylesheet: it blocks rendering, so it runs before the first paint. |
| `src/store/theme.ts` (new) | `currentTheme`, `setTheme` (attribute, storage, `meta[name=theme-color]`, the fade class), `onTheme`, `useTheme`. |
| `src/components/ThemeToggle.tsx` (new) | The button: a round 44 px sticker, name "Dark mode", `aria-pressed`. Moon while light, sun while dark, both in the markup in the same box. |
| `src/components/SiteHeader.tsx:44` | The button stands beside the speaker button, in the bar at every width (there is no phone menu since part F). |
| `src/magic/palette.ts` (new), `MagicRig.ts:173-190`, `LightingRig.ts`, `DieCut.ts`, `WizardCharacter.ts`, `MagicEffects.ts:243` | The 3D layer reads its colours from the tokens. A change of theme calls `retheme()`: lights, the die-cut edge, the rim light and the particle colours change on the same rig, with no reload and no rebuild. |
| `src/graph/palette.ts`, `src/graph/GraphScene.tsx:514-518` | `GRAPH_PALETTE.light` and `.dark`. A change of theme repaints the same materials, the fog and the label dots, and asks for one frame. |
| `src/content/logos.ts:160` | `DIM_ON_DARK`: the brand marks under 3:1 against the night ground, computed from their hex. |
| `.bossku/DESIGN.md:75-123` | The rule, the token table, the contrast numbers, the category colours, the brand mark rule. |
| `art/manifest/provenance.md` | "Dark mode button (round 6)": the sun and moon are drawn by hand in the component. |

## Token table

| Token | Light | Dark | Role |
|---|---|---|---|
| `white` | #FFFFFF | #14161B | the ground |
| `mist` | #F5F6F8 | #1B1E25 | one step up: quiet fills |
| `panel` | #ECEEF2 | #242832 | two steps up: card and frame shells |
| `ink` | #14161B | #F1F3F7 | text, sticker borders, hard shadows, the die-cut edge |
| `soft` | #4A5060 | #B9C0CE | body copy, mono labels |
| `tone` | #767E96 | #8F97AD | the second voice of a headline |
| `blue` | #26419E | #8FA5F2 | the one hue, lifted; what stands on it is the ground colour |
| `line` | #DCDFE6 | #343946 | hairlines, never text |
| `word-1`, `word-2`, `word-3` | #9AA1B2, #B4BAC8, #CDD1DB | #5D6475, #4A5060, #3A3F4C | decoration only |
| `dot` | #C9CEDA | #2C303A | decoration only |
| `light`, `light-rim` | #FFFFFF, #FFFFFF | #C9D0E6, #8FA5F2 | the 3D lights: cooler and lower, with a blue light from behind |
| `on-blue`, `on-blue-2` | #E4E9FF, #C9D2F7 | unchanged | particle tints only; no text uses them |

A token's name keeps its role, not its colour: read `white` as the ground and `ink` as what is drawn on it. The
stickers stay stickers: borders and the hard shadow turn to the light ink.

## Contrast numbers

Run today with `Bossku-AI/skills/antislop-human/contrast-check.py` (text colour, then ground). AA for normal text
is 4.5.

| Text | on ground #14161B | on mist #1B1E25 | on panel #242832 |
|---|---|---|---|
| `ink` #F1F3F7 | 16.29 | 15.01 | 13.27 |
| `soft` #B9C0CE | 9.91 | 9.13 | 8.07 |
| `tone` #8F97AD | 6.20 | 5.72 | 5.05 |
| `blue` #8FA5F2 | 7.61 | 7.02 | 6.20 |

Ground colour as text: on `blue` 7.61 (buttons, the seal), on `ink` 16.29, on `soft` 9.91. All pass.
`line` on the ground is 1.57: it is a hairline, never text.

Category colours (graph dots, line icons, monogram grounds, potion liquid), on #14161B:

| Group | Light (unchanged) | Dark | Ratio in dark |
|---|---|---|---|
| frontend | #2F86C8 | #4F9FDC | 6.31 |
| backend | #2B4A80 | #6688D8 | 5.24 (the light value would be 2.06) |
| ai | #5B6FAE | #9AA2E8 | 7.50 |
| iot | #8F6236 | #C08D5A | 6.20 |
| devops | #64748B | #93A0B5 | 6.84 |
| ventures | #B07F2A | #D4A240 | 7.79 |

The same six values are in `src/styles.css` (`--cat-*`) and `src/graph/palette.ts` (`CATEGORY_COLOR_DARK`); a
unit test in `tests/graph-ui.test.ts` fails if the two differ.

Beyond the token pairs, `e2e/dark.spec.ts:420` reads every text node on the home page, the open chat, the graph
panel, a topic page and the 404, at 1440 and 390, and fails on any pair under AA. `:460` runs the same walk in
light, to show the checker is not blind.

## How the prerender and the init script work together

- The prerendered HTML is the light page. It carries no `data-theme`, so the server sends one page for everyone.
- `theme-init.js` is a plain script in `<head>`. The browser must run it before it paints. With a stored "dark"
  it sets the attribute on `<html>`, and the first painted frame is dark.
- React hydrates `#root` only. It never renders `<html>`, so the attribute is not part of hydration: no mismatch
  and no flash back to light. The button reads the attribute after hydration (`useSyncExternalStore`, server
  value "light"), so its `aria-pressed` is right from the first client frame.
- CSP: the file is same-origin, so `script-src 'self'` allows it. No inline script, no inline style.
- Cache: the existing nginx map gives it `Cache-Control: no-cache` like every path without a hash in its name
  (`nginx.conf:20-21`). No nginx change was needed. **Read in the config, not run** (the container is the
  coordinator's step).
- Storage blocked or empty: the page stays light.

## Tests

| Asked | Test (`e2e/dark.spec.ts`) |
|---|---|
| Default is light with no stored choice, also when the OS prefers dark | `:92` (a `colorScheme: 'dark'` context; the server HTML too) |
| The button switches, `aria-pressed` updates, the choice survives a reload | `:118` |
| No light flash on reload in dark | `:173` (with the app script blocked, the page is already dark: the init file alone did it) |
| No inline style or script; the CSP stays green | `:237` (under the site's CSP header: the init file runs, nothing refused), `e2e/csp.spec.ts` |
| Colours only, short, at once under reduced motion, nothing moves | `:264` |
| Header fits at 320, 390, 1024 and 1440 in both themes, no sideways scroll | `:314` |
| Phone: the button in the bar, 44 px, remembered | `:374` |
| Contrast AA in dark | `:420`, `:460` |
| Brand marks keep their colours; dim ones get an outline in dark only | `:476` |
| Potions and topic marks take the lifted colours | `:518` |
| The 3D layer changes at run time, same rig, no reload | `:558` (the sticker edge and the lights) |
| The graph changes at run time | `:612` (nodes, label dots, the ground) |

All green in both full runs (see the round report).

## Shots

`docs/revamp/redesign/dark/`, 32 files, taken with `DARK=1 npx playwright test e2e/dark-shots.spec.ts
--workers=1`. For each of 1440 and 390: `01-hero`, `02-about`, `03-languages`, `04-experience`, `05-graph`,
`06-topic-tiles`, `07-projects`, `08-pricing`, `09-contact`, `10-footer`, `11-header`, `12-topic-page`,
`13-404`; and the header alone in light and dark at 390, 1024 and 1440.

Opened and looked at, at both sizes: hero, About, Languages, Knowledge graph, topic tiles, footer, and the
header (`11-header`). **The brief's "phone menu" shot does not exist**: the owner removed the menu the same day
(part F), so `dark-390-11-header.png` stands in its place and the old `dark-390-11-menu.png` was deleted.
Not opened by me: `04-experience`, `07-projects`, `08-pricing`, `09-contact`, `12-topic-page`, `13-404` and the
six header-only files (the contrast walk covers those pages by number, not by eye).

## What looks wrong, or less good, in dark

1. **The phone stills keep a white sticker edge.** On phones the wizard and Frosty are pictures with the edge
   baked in. On the dark ground the edge reads well, but it is a little rough around Frosty's wing, and it is a
   pure white while the 3D edge on desktop takes the softer `ink`. New pictures would fix it; no asset was
   changed in this round.
2. **Some brand marks are dim.** PostgreSQL, PHP and MySQL are dark blues. They pass the 3:1 rule, so they get no
   outline, but they are the quietest things in the hero. Thirteen others are under 3:1 and get the light
   outline (AWS, Next.js, Expo, Cursor, GitHub, three.js, Ollama, MQTT, Node-RED, MariaDB, SQLite, Raspberry Pi,
   Hostinger).
3. **The wizard and Frosty are light clay on a dark page.** The lights are lowered and cooled so they do not
   glare, but Frosty (white) is still the brightest thing on the screen. It reads as intended to me; it is a
   matter of taste for the owner.
4. **The breath's bright core** uses `on-blue`, which does not change with the theme. On the dark ground the
   whole flame is brighter than in light. It looks icy on the shot; it is the same blue family.
5. **The graph's fog colour** is set from the palette on a theme change (`GraphScene.tsx:518`). The test samples
   nodes, label dots and the ground, not the fog itself. Read in the code, not proven by a pixel.

## Assumptions (mine)

- The storage key is `theme`, with the values `dark` and `light`.
- The fade is 220 ms and applies to colour properties only.
- `on-blue` and `on-blue-2` stay as they are in dark, since no text uses them.
- The browser bar colour (`theme-color`) follows the ground.

## Not done, not checked

- Real phones, Safari and Firefox: not run (headless Edge only, by the rule).
- The nginx cache header for `/theme-init.js`: read in `nginx.conf`, not requested from a container.
- A visitor with scripts off always gets the light page (the init file is a script).

## Weakest part

The dark page was judged by numbers everywhere and by eye on fourteen shots of the thirty-two. The contrast walk
proves text against its ground; it does not prove that a picture, an icon or a 3D edge looks right. What would
break it: a section I did not open having a light image or a brand mark that vanishes; a visitor on a browser
that paints before a blocking script finishes from a cold cache (I know of none, but it is not tested beyond
Edge); and the phone stills' white edge, which is the one thing I can see is not as clean as the rest.

Security gate: PASS. One same-origin script of 12 lines with a fixed storage key in a try/catch; nothing from
storage is written into the page except the fixed word check (`=== 'dark'`); no inline script or style; CSP
unchanged.
Review: see the round report.
