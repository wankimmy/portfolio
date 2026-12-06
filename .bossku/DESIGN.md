# Portfolio design - safwanhakim.com ("Magic of Engineering")

Written 2026-12-06 for the React + TypeScript rebuild (Phase 4 foundation). It replaces the v6 RPG design.
Source of truth for tokens: `src/styles.css` (`@theme`). Brief: `docs/revamp/MASTER_BRIEF.md` (section 5 palette).

Owner decisions (2026-12-06, binding):
- White, calm and premium: about 70% professional, 30% magic.
- **Poppins only**, self-hosted from `public/fonts` (400, 500, 500 italic, 600). No second family.
- The RPG voice, the creature bands and the title screen are retired. Facts stay verbatim; the current employer is
  always "Confidential" (property company).
- Project images are real screenshots of the live sites, never generated art.
- Every section gets scroll-scrubbed motion with Lenis smooth scroll, no pinning (scope addition, see Motion).

## Classification

**Showcase web** (a personal portfolio with a client-work offer), so the bosskuai-taste house rule applies: one
signature idea, restraint everywhere else. The signature is the 3D clay characters (a later phase) standing in
reserved stage boxes beside the copy, and the Knowledge Universe graph. This foundation reserves their space and
keeps the page **readable and recruiter-friendly first**: every fact is plain HTML text, crawlable without JS, and
the page reads well with no 3D and no motion at all.

## Design read

- Reader: Malaysian clients deciding whether to message, and recruiters scanning experience in under a minute.
- Primary action: WhatsApp ("Start a project"). Secondary: read Experience, open a shipped project.
- Hierarchy: name and role, proof (experience, projects), offer (services, pricing), contact.
- Mood: a bright studio. White space, navy text, ice-blue light, one gold accent. Magic is a hint (soft stage
  floors, the graph, motion), never decoration over the facts.

## Colour tokens

All defaults are cleared (`--color-*: initial`); only these exist.

| Token | Hex | Use |
|---|---|---|
| `white` | #ffffff | page background, cards |
| `clay` | #f8fafc | alternate section background (About, Skills, Pricing, Projects) |
| `frost` | #eaf6ff | graph stage, chips, badges background |
| `ice` | #91c9f7 | timeline, bullets, stage-floor glow, decorative only |
| `sky` | #60a5fa | decorative highlights only (fails text contrast) |
| `magic` | #4275c5 | primary button, focus ring, current-role dot |
| `magic-deep` | #355fa3 | links and eyebrows on white (AA for body text) |
| `navy` | #17233d | headings and body text |
| `slate` | #64748b | secondary text (AA on white and clay) |
| `gold` | #e7b96d | the single "Most popular" badge (navy text on it) |
| `wood` | #a67647 | reserved for the 3D props phase |
| `line` | #e2e8f0 | hairlines and borders |

Text never uses `ice`, `sky` or `gold` as a foreground colour.

## Type scale (Poppins)

| Token | Size | Line height | Tracking | Weight |
|---|---|---|---|---|
| `text-display` | clamp(2.75rem → 5.5rem) | 1.02 | -0.035em | 600 (h1 only) |
| `text-h2` | clamp(2rem → 3.5rem) | 1.08 | -0.025em | 600 |
| `text-h3` | clamp(1.25rem → 1.5rem) | 1.25 | -0.012em | 600 |
| `text-lead` | clamp(1.125rem → 1.375rem) | 1.5 | 0 | 400 / 500 |
| `text-base` | 1rem | 1.6 | 0 | 400 |
| `text-sm` | 0.875rem | 1.5 | 0 | 400 / 500 |
| `text-xs` | 0.8125rem | 1.4 | 0.08em uppercase for eyebrows | 500 |

A metric-matched `Poppins Fallback` (local Arial with size/ascent overrides) keeps the font swap from shifting the
layout. Only 400 and 600 are preloaded.

## Spacing, layout, radii, shadows

- Container: the `wrap` utility, max 78rem, gutters 1rem (phones), 2rem (≥ 40rem), 2.5rem (≥ 64rem).
- Section rhythm: `pt-28 pb-20` below lg (the top padding holds the mobile stage box), `py-32` from lg.
- Grid: 12 columns from lg; copy takes 7-8 columns, the stage 4-5.
- Radii: `rounded-card` 1.5rem (cards, frames, graph stage), `rounded-inner` 0.75rem, pills `rounded-full`.
- Shadows: `shadow-clay` (resting cards) and `shadow-clay-lg` (popular plan, project frames, chat panel). Soft and
  low; never stacked with borders except hairline `ring-1 ring-line`.
- Touch targets: buttons and nav rows at least 44px tall; inline links at least 24px wide and 32px tall.

## Stage boxes (reserved for the 3D phase)

Every section has one `[data-stage="<section-id>"][data-stage-side="left|right|corner"]` box, `aria-hidden`.
Below lg it sits in the section's top padding (`absolute top-5`, 4.5rem tall), so it never covers or pushes text.
From lg it is a grid column. Each holds a soft `stage-floor` glow, a hint of where a character will stand. The hero
stage shows `public/images/fallback/dragon-hero.webp` when that file exists at build time (`__HERO_FALLBACK__`),
otherwise an empty fixed-ratio box.

## Magic layer (Phase 5, `src/magic/`)

- Frosty (the 3D dragon) stands in the active section's stage box, feet inside it, never over text, the header
  or the graph's controls and panel. The static hero image and the `stage-floor` glow hide once it is live
  (`html.magic-live`); every fallback (no WebGL, Save-Data, low tier, a model that fails) keeps them.
- Per section: hero sits right; About sits and sometimes yawns; Experience looks at the milestones; Skills reads
  its spellbook; Knowledge breathes ice once and looks at the graph (hidden in explore, fullscreen and the phone
  sheet, smaller beside the desktop panel); Projects peeks and looks at the hovered card; Services, Pricing and
  Certificates gesture; Contact stretches and sleeps, and wakes on link hover or when the visitor scrolls back.
- Travel: walk or run for short sideways hops (gait rate matched to the root speed), short flights across the
  screen, fades under reduced motion, a shrink-and-grow pop on phones. No pinning; scrolling is never held.
- First visit on desktop: a white intro layer with the wizard, "Click to begin the magic." and a visible "Skip
  intro". Phones get no automatic intro; "Replay the magic" (Contact) plays it on demand.
- Shipped models: dragon, dragon-mobile, wizard, wizard-mobile, staff, spellbook (`scripts/prerender.ts`
  removes everything else from `dist/models`).

## Motion

Two layers, both progressive enhancement. The page is complete without them.

1. **CSS**: hover and press transitions of 150-200ms (`ease-out`), smooth anchor scrolling only under
   `prefers-reduced-motion: no-preference` when Lenis is not running.
2. **Scroll layer** (`src/motion/`, loaded after the page is idle, as separate chunks):
   - `scroll.ts`: one Lenis instance driven by `gsap.ticker` (`lagSmoothing(0)`), feeding `ScrollTrigger.update`.
     There is a single rAF loop; the 3D ScrollDirector must reuse `getLenis()` and the same ScrollTrigger.
     In-page anchors scroll through Lenis, update the URL and move focus to the target. Keyboard scrolling stays
     native. `data-lenis-prevent` on the chat log and the mobile menu (and later the graph panel). Lenis stops while
     the mobile menu is open.
   - `sections.ts`: one scrubbed choreography per section (scrub 0.9s, 0.6s on phones), reversible, **no pins**:
     hero copy/stage parallax and headline scale-down on scroll-out; About headline line-by-line mask reveal
     (SplitText) and staggered facts; Experience timeline draws (scaleY) while milestones arrive, alternating sides
     from 64rem; Skills groups cascade with a chip wave; Knowledge heading tracks in from the left and the graph
     stage opens with scale and a soft clip-path; Projects frames scale 0.94 → 1 with the screenshot drifting slower
     inside its frame; Services rise row by row; Pricing cards lift; Certificates rows slide in; Contact headline
     grows and the footer settles.
   - Rules: transforms and opacity only (plus the owner-requested clip-path on the graph stage); `will-change` only
     while a trigger is active; hidden start states are set in JS only; `clamp()` triggers so the last sections
     still reach their final state; nothing moves in from the right below 64rem (no sideways overflow).
   - `prefers-reduced-motion: reduce`: no Lenis, no GSAP chunk loads, every element in its final state.
   - Refresh: after `document.fonts.ready`, after each lazy image loads, when an Experience accordion toggles;
     ScrollTrigger handles window resize.

## Component inventory

| Component | File | Notes |
|---|---|---|
| Skip link | `src/components/SiteHeader.tsx` (`SkipLink`) | first focusable element, visible on focus |
| Site header | `src/components/SiteHeader.tsx` | sticky white bar; desktop nav from lg with `aria-current` scroll-spy; mobile Menu button (`aria-expanded`, `aria-controls`), full-screen panel, page behind is `inert`, Escape closes and returns focus |
| Section header | `src/components/SectionHeader.tsx` | eyebrow (`text-xs` uppercase, magic-deep) + h2 |
| Stage | `src/components/Stage.tsx` | reserved 3D box, see above |
| Buttons | `.btn`, `.btn-primary`, `.btn-secondary` in `styles.css` | pill, 44px+, primary is magic on white text |
| Link | `.link` | underlined, magic-deep |
| Chips | inline in sections | white pill with hairline (skills), frost pill (tags) |
| Icons | `src/components/Icon.tsx` | Tabler path data (MIT), stroke icons only |
| Chat widget | `src/components/ChatWidget.tsx` | floating launcher, `role=dialog` panel, streaming replies, WhatsApp fallback |
| Experience row | `src/sections/Experience.tsx` | native `<details>`, current role open, timeline dot |
| Project row | `src/sections/Projects.tsx` | screenshot in a frame, alternating sides from lg |
| Plan card | `src/sections/Pricing.tsx` | badge sits on the top edge so titles and prices align |
| Knowledge node page | `src/pages/KnowledgeNodePage.tsx` | breadcrumb, summary, connections with plain reasons, related projects |

## Skills: text, not logos

Skills render as text chips. Most brand marks (Laravel, Vue, Docker, AWS, Claude and others) are trademarks whose
guidelines restrict modified or recoloured use, and a full, consistent set under one licence does not exist for all
31 items. Text is accessible, crawlable, consistent with the calm look and needs no per-logo licence review. Logos
can come later only where each mark's licence allows it.

## Breakpoints

| Name | Width | Layout |
|---|---|---|
| phone | 320 / 375 / 390 | one column, stage in the top padding, Menu button |
| `sm` | 40rem (640) | two-column fact lists |
| `md` | 48rem (768) | larger motion distances; two-column grids |
| `lg` | 64rem (1024) | 12-column grid, desktop nav, stages become columns |
| `xl` | 90rem (1440) | design reference width |
| `2xl` | 120rem (1920) | content stays at max 78rem, centred |

Verified with `e2e/site.spec.ts` (no overflow at 320/375/390/768/1024/1440/1920) and
`e2e/motion.spec.ts` (the same with motion running).

## Writing

Plain, warm, specific. No RPG terms (quest, level, party, loot...). No en or em dashes in visible text. Binaqi's
own product copy ("small quests with XP") is a fact about Binaqi and stays.
