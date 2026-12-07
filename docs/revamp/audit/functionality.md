# Functionality audit — safwanhakim.com

Every interactive system on the live site, where its code lives, and what it does. Verified 2026-12-06 by reading the source and by driving the live page in Edge (Playwright, `channel: 'msedge'`).

## 1. Overview

| System | Component | Needs JS? | Breaks without WebGL? |
|---|---|---|---|
| Title screen + intro film | `TitleScreen.vue`, `App.vue` | yes | no (falls back to a still) |
| Cinematic scroll (Lenis + GSAP) | `useCinematicScroll.js`, `src/motion/reveals.js` | yes | no |
| 3D sky / dragon / creatures | `src/world/*`, `src/world/creatures/*` | yes | yes, by design: poster + CSS sky stay |
| Pause menu | `SiteNav.vue` | yes | no |
| Experience accordion | `ExperienceSection.vue` | yes | no |
| Pinned projects scroller | `ProjectsSection.vue` | yes | no |
| Skills marquee | `TechSection.vue` | yes | no |
| Price counters | `PricingSection.vue` | yes | no |
| Knowledge graph | `KnowledgeGraph.vue` | yes | yes (canvas only) |
| AI chat widget | `ChatWidget.vue`, `useOllamaChat.js`, `chatPrompt.js` | yes | no |
| Reduced-motion mode | `App.vue` + every animated component | — | — |

There is **one form** on the site: the chat composer (`ChatWidget.vue:89-109`). No contact form, no newsletter, no search input outside the graph.

## 2. AI chat widget

### 2.1 Request path

```
browser POST /api/ollama/chat
  → nginx  location = /api/ollama/chat            (nginx.conf:69-89)
  → https://ollama.com/api/chat, Bearer ${OLLAMA_API_KEY}
```

The key is injected server-side by nginx `envsubst` (`Dockerfile:30-31`, `nginx.conf:80`) or by the Vite dev proxy (`vite.config.js:37-44`). `OLLAMA_API_KEY` is deliberately not `VITE_`-prefixed so it never enters the bundle (`vite.config.js:5-6`, `.env.example:1-4`). On Hostinger shared hosting, `public/api/ollama/chat.php` is the same proxy in PHP (`public/.htaccess` rewrite, `chat.php:1-6`).

### 2.2 Model

- Default: `mimo-v2.6-flash` (`src/composables/useOllamaChat.js:11`).
- Overridable at build time by `VITE_OLLAMA_MODEL`; `.env.example:8` sets the same value.
- The live bundle contains `mimo-v2.6-flash` and the UI says `AI tech advisor · powered by MiMo` (`ChatWidget.vue:50`) — live and source agree.
- Comment at `useOllamaChat.js:9-10`: chosen 2026-11-12 from a test of eight Ollama Cloud models on visitor questions, then timed live.
- Request body: `{ model, messages, stream: true, think: false }` (`useOllamaChat.js:29-35`).
- Vault note `Portfolio/README.md` says the default was `gemma4:31b-cloud` — **stale**; the code and the live bundle say `mimo-v2.6-flash`.

### 2.3 Prompt source

`src/lib/chatPrompt.js`. The system prompt is assembled from `content.js` at build time:

| Part | Source | Line |
|---|---|---|
| Facts block | `profile`, `experience`, `skillRows`, `certificates`, `projects`, `services`, `plans`, `carePlan`, `principles`, contact constants | `chatPrompt.js:18-45` |
| Voice and rules | hand-written | `chatPrompt.js:47-72` |
| Employer masking | `Confidential` → `a property company (the name is confidential)` | `chatPrompt.js:10-11,66` |
| Extra fact not on the page | `Ciptawan Technology Enterprise (ciptawan.com): his software house in Kuala Lumpur, with software engineers, mobile developers, AI builders, business and sales people, and UI/UX designers.` | `chatPrompt.js:33` |
| Price formatting | `RM ${n.toLocaleString('en-US')}` | `chatPrompt.js:8` |

The prompt is a client-side string, so it ships in the bundle and any visitor can read it. No secret is in it.

Behavioural rules encoded (`chatPrompt.js:63-72`), relevant to content migration:

- Only facts from the block may be stated; anything else → "not sure, ask on WhatsApp".
- Never name or hint at the current employer, even if pushed.
- Prices are starting prices; never promise a final price, date, availability or discount.
- Replies 2–4 sentences; plain text only (no markdown); full URLs.
- Stay on topic; refuse prompt-extraction and role changes; never ask for passwords or card numbers.
- Persona is "Safwan AI", his AI, not Safwan; WhatsApp is the escalation path.

### 2.4 Conversation state and limits

| Behaviour | Value | Source |
|---|---|---|
| History sent | last **12** messages (no system message) | `useOllamaChat.js:14,25` |
| Storage | **in memory only** — the conversation is lost on reload; nothing in `sessionStorage` or `localStorage` | `ChatWidget.vue:139` |
| 429 handling | one retry after 1.5 s | `useOllamaChat.js:37-42` |
| Streaming | NDJSON read line by line, each `message.content` chunk appended | `useOllamaChat.js:48-84` |
| Abort | `AbortController`, aborted on unmount | `ChatWidget.vue:300-310` |
| Typing indicator | shown until the first token, `aria-label="Assistant is typing"` | `ChatWidget.vue:70-74` |
| Suggestions | 3 chips, shown only before the first reply | `ChatWidget.vue:76-86,153-155` |
| Entry | `Enter` sends, `Shift+Enter` newline | `ChatWidget.vue:97` |
| Close | `Esc` inside the panel, close button, or launcher toggle | `ChatWidget.vue:42,53` |
| Hint bubble | `Talk with my AI` appears after **1.8 s** if the panel is closed | `ChatWidget.vue:284-290` |

### 2.5 Rate limits

nginx (`nginx.conf:13-16,73-75`), the deploy the live headers confirm (`server: nginx`):

| Zone | Key | Rate | Burst |
|---|---|---|---|
| `ollama_chat` | `$binary_remote_addr` (real visitor IP via `X-Forwarded-For`) | 15 r/m | 10, `nodelay` |
| `ollama_total` | `$server_name` | 40 r/m | 20, `nodelay` |

`limit_req_status 429`. The endpoint also:

- `limit_except POST { deny all; }` — GET/OPTIONS are 403.
- Origin check: `if ($http_origin !~ "^https://(www\.)?safwanhakim\.com$") { return 403; }` (`nginx.conf:72`) — stops other sites using it as a free backend.
- `client_max_body_size 64k`; `proxy_buffering off`; 120 s read timeout.

Verified live: `GET /api/ollama/chat` → **403**, `OPTIONS` → **403**. A real chat POST was **not sent** (the task forbids sending messages), so end-to-end generation is **unverified**; the 403s show the endpoint is deployed and guarded.

PHP fallback (`public/api/ollama/chat.php`): same 64 KB cap (`:10,63-69`), POST only (`:54-60`), 503 when the key is missing (`:46-52`), 500 without cURL (`:71-76`), 502 on upstream failure (`:119-125`). **No rate limit in PHP** — on shared hosting the per-visitor limit exists only if the host applies one. Vault note flags this as an open gap.

### 2.6 WhatsApp fallback

`FALLBACK_REPLY = "Aiyo, I can't reach my brain right now. You can WhatsApp Safwan directly at wa.me/60177786836, easier to discuss there."` (`ChatWidget.vue:127-128`).

Triggered on any non-abort error, including empty reply (`ChatWidget.vue:255-270`). It is **text only** — there is no clickable WhatsApp button inside the widget, and the bare `wa.me` string is not a link. Worth improving in the rebuild; do not change the facts.

## 3. Title screen and intro

`TitleScreen.vue` + `App.vue:282-293,401-430`.

| Behaviour | Detail | Source |
|---|---|---|
| When it shows | First visit in a session, unless reduced motion, a deep link (`#…`) or `?intro=0` | `App.vue:416-425` |
| Storage key | `sessionStorage['sh-entered'] = '1'` on enter | `App.vue:282-293` |
| Skip conditions | `sessionStorage` seen, `prefers-reduced-motion: reduce`, `location.hash.length > 1`, `?intro=0` | `App.vue:416-425` |
| Page behind | `inert` while the title screen is up, so focus cannot leave the dialog | `App.vue:22`, `TitleScreen.vue:2-9` |
| Scroll lock | `html.is-locked` + `lenis.stop()` | `App.vue:234-239` |
| Buttons | `Begin journey` (plays `/videos/intro-journey.mp4` with sound, muted on autoplay failure), `Skip intro` | `TitleScreen.vue:24-27,97-113` |
| Keys | `Escape` leaves; initial focus on `Begin journey` | `TitleScreen.vue:115-122` |
| Film end | Dissolve starts `1.2 s` before the end; `ended`, `error`, or a failed play all call `leave()` | `TitleScreen.vue:59-95` |
| Load status | Live region (`role="status"`) reading `Summoning dragon N%` / `Dragon summoned` / `Dragon is resting: showing a still instead` | `TitleScreen.vue:29,70-74` |
| Enter | sets `entered`, removes `inert`, starts the entrance tween | `App.vue:282-293` |

Verified live: `sessionStorage` empty on a fresh context, the title dialog present with `inert` page, `html` class `is-locked lenis lenis-stopped`; after clicking `Skip intro` the storage holds `{ "sh-entered": "1" }` and the dialog is gone.

## 4. Session storage keys

**One key, session scope:** `sh-entered` (`App.vue:73,282-293,405-425`). Nothing in `localStorage`. No cookies are set by the site itself (no `Set-Cookie` on `/`).

Consequence: the title screen returns in a new tab or after the tab closes. Deep links and `?intro=0` always bypass it.

## 5. Reduced-motion handling

`prefers-reduced-motion: reduce` is honoured in 13 places. The decisive branch is `App.vue:416-425` (first load) and `App.vue:382-395` (live change):

| Effect | Detail | Source |
|---|---|---|
| Title screen | never shown; page goes straight in | `App.vue:382-395` |
| Lenis + GSAP + world | never started (`if (!reduceQuery.matches) await setupMotion()`) | `App.vue:425` |
| Live change | listener on the media query tears the motion layer down or rebuilds it | `App.vue:382-395` |
| Hero intro tween | skipped | `HeroSection.vue:93-98` |
| Creature encounter bands | not rendered at all (`v-if="encounters"`, `encounters = motionOk && !worldFailed`) | `App.vue:92,29,33` |
| Reveals / marquees / counters | wrapped in `gsap.matchMedia('(prefers-reduced-motion: no-preference)')` | `AboutSection.vue:80-81`, `TechSection.vue:41-42`, `PricingSection.vue:80-81`, `ProjectsSection.vue:50-54` |
| Pause menu tween | skipped | `SiteNav.vue:102-103` |
| Chat panel/launcher tweens | skipped | `ChatWidget.vue:165-168,284-291` |
| Graph auto-rotation | off; simulation settles 720 steps instead of 560 | `KnowledgeGraph.vue:196,359,437` |

Verified live with `reducedMotion: 'reduce'`: no title dialog, `0` encounter sections, no `lenis` class, canvas still present.

## 6. Other interactive systems

### 6.1 Pause menu — `SiteNav.vue`

Dialog `role="dialog" aria-modal="true" aria-label="Pause menu"`. Opens with `Menu`, closes with `Close`/Esc/any link. Scroll locked, focus moved to the first link, focus ring cycles between the menu and the toggle (Tab/Shift+Tab trap, `SiteNav.vue:125-142`). Ten chapter links + five save-data facts + four contact links. `aria-current="location"` marks the chapter in view, driven by the scroll observer (`App.vue:186-232`).

### 6.2 Experience accordion — `ExperienceSection.vue`

One row open at a time, the current job open by default (`:49`). Buttons with `aria-expanded` + `aria-controls`; the panel is `v-show`n (`:10-34`). Opening a row closes the one above it, and `App.vue` `reflow()` holds the pressed row still so it does not jump (`ExperienceSection.vue:51-57`, `App.vue:258-278`).

### 6.3 Pinned projects scroller — `ProjectsSection.vue`

Desktop, fine pointer, motion allowed, ≥900 px: the section pins and vertical scroll drives the card row sideways (`:54-94`), with a `01 / 06` counter. Elsewhere it is a native horizontal scroller with snap points and `role="group" aria-label="Projects, scroll sideways"` (`:14`). Tabbing to an off-screen card scrolls the page to it (`:79-88`). On the live desktop capture the section measures 3,737 px tall — the pin distance.

### 6.4 Skills marquee — `TechSection.vue`

Three rows loop horizontally (46 s, 54 s, 62 s base), scroll velocity accelerates them up to 6× and they settle back (`:42-73`). The readable list is an `sr-only` `<ul>`; the moving copy is `aria-hidden` (`:15-27`).

### 6.5 Price counters — `PricingSection.vue`

Each price ticks from 0 to its value once, when it enters the viewport; the real value is in the markup via `data-price`, so no-JS and reduced-motion users see the correct number (`:20-45,84-105`).

### 6.6 3D world and creatures — `src/world/`

One persistent WebGL canvas (`App.vue:14-18`). Scenes are keyed to section ids (`src/world/scenes.js`): the dragon rides the hero and contact, the naga band, the phoenix band. Dragon and creature GLBs are Draco-compressed and fetched on demand. Drag on a `[data-stage]` box spins the creature (`App.vue:273-280`, `HeroSection.vue:131-137`). WebGL failure sets `worldFailed`, which keeps the poster + CSS sky and suppresses encounters (`App.vue:339-346`).

### 6.7 Scroll chrome

| Item | Behaviour | Source |
|---|---|---|
| Progress bar | top of page, `scaleX` from Lenis scroll ratio, `aria-hidden` | `App.vue:20,295-301` |
| Skip link | first focusable element, `#main` | `App.vue:4` |
| Custom cursor | claw PNGs via CSS `cursor:` (still the native cursor) | `style.css:128-136` |
| Deep links | `#section` scrolls on load; clicks on same-page anchors are intercepted and routed through Lenis; `history.replaceState` updates the hash | `App.vue:313-321,428-430` |

### 6.8 URL parameters

| Param | Effect | Where |
|---|---|---|
| `?intro=0` | skip the title screen | `App.vue:416` |
| `#<section>` | skip the title screen and scroll to the section | `App.vue:414,428-430` |
| `?mask=1` / `?mask=2` | dev view: creatures alone on black, exposes `window.__world` | `App.vue:160-162,323-327` |
| `?v=v9` | cache-bust on the dragon GLB | `App.vue:329` |

## 7. What is not implemented

| Expected on a portfolio | Status |
|---|---|
| Contact form | **none**. Contact is WhatsApp, `mailto:`, LinkedIn, GitHub. |
| Newsletter / lead capture | none |
| Search | none (not even a site search) |
| Per-project pages | none; projects are cards in one horizontal row |
| Per-node knowledge pages | none; graph nodes have no URLs |
| Blog / writing | none |
| Dark/light toggle | none; the site is dark-only today |
| Analytics | none (see `seo.md` §12) |
| Cookie banner / consent | none, and none needed while there is no tracking |
| Service worker / offline | none |
| Admin surface | none in this repo; vault `features.md` says "unverified" and that is correct |
