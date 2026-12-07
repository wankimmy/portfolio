# Links and contact — safwanhakim.com

Every outbound link on the live page, where it appears, and its status. Checked 2026-12-06 with `curl` following redirects (`-L`), desktop Chrome user-agent; LinkedIn returns 999 to non-browser clients, so it was also opened in Edge via Playwright.

No forms were submitted and no messages were sent. `wa.me` was fetched (a GET to the page, which does **not** send a message) and the redirect target recorded.

## 1. Contact channels

| Channel | Value | Where it appears | Status |
|---|---|---|---|
| WhatsApp | `https://wa.me/60177786836` | Pause menu (`SiteNav.vue:64`); chat fallback text (`ChatWidget.vue:128`) | **200** → `https://api.whatsapp.com/send/?phone=60177786836&text&type=phone_number&app_absent=0` (`text/html`) |
| WhatsApp, prefilled "quest" | `...?text=Hi Safwan, I have a quest for you!` | Hero `Start a quest` (`HeroSection.vue:32`) | 200 (same target) |
| WhatsApp, prefilled project | `...?text=Hi Safwan, I have a project in mind!` | Footer `WhatsApp me` (`SiteFooter.vue:15`) | 200 (same target) |
| WhatsApp, prefilled plan ×3 | `...?text=Hi Safwan, I'm interested in the {Starter Website / Business Web App / Custom System / MVP} package from your portfolio.` | Pricing CTAs (`PricingSection.vue:27`) | 200 (same target) |
| WhatsApp, prefilled care plan | `...?text=Hi Safwan, I'm interested in the Care Plan from your portfolio.` | Pricing `Ask about care` (`PricingSection.vue:49`) | 200 (same target) |
| Email | `putrafyp@gmail.com` (`mailto:`) | Pause menu (`SiteNav.vue:65`), footer `Email instead` (`SiteFooter.vue:21`), `<noscript>` block (`index.html:41`) | Not testable by HTTP; `mailto:` is client-side. Address string verified identical in all three places and in `content.js:10`. |
| LinkedIn | `https://www.linkedin.com/in/safwan-hakim/` | Pause menu (`SiteNav.vue:67`), footer (`SiteFooter.vue:29`), `<noscript>` (`index.html:42`) | **999**, and Edge is redirected to `https://www.linkedin.com/authwall?...` (`Sign Up | LinkedIn`). So: the URL resolves on linkedin.com but **the profile itself could not be confirmed** as logged-out traffic is walled. **unverified**. |
| GitHub (profile) | `https://github.com/wankimmy` | Pause menu (`SiteNav.vue:69`), footer (`SiteFooter.vue:31`), `<noscript>` (`index.html:43`) | **200** |

## 2. Project links

| Project | Link on the page | Status | Notes |
|---|---|---|---|
| Binaqi | `https://binaqi.com/` | **200** `text/html` | |
| Festivent | `https://festivent.com.my/home` | **200**, redirects to `https://festivent.com.my/` | The shown URL text is `festivent.com.my`; the href carries `/home` which is not the canonical path. |
| Bossku Superpowers | `https://github.com/wankimmy/Bossku-Superpowers` | **200** | |
| Putra AI | `https://putra.ai/` | **200** | |
| My Fresh Storage | `https://www.myfreshstorage.com.my/` | **200** | `www` host; shown text omits `www`. |
| MakanBuddy | `https://makanbuddy.com/` | **200** | |

Each card carries the link twice: the image anchor (`tabindex="-1" aria-hidden="true"`, `ProjectsSection.vue:17`) and the `Visit {url}` text link (`ProjectsSection.vue:26`).

## 3. Downloads

| File | Link | Status | Size / type |
|---|---|---|---|
| Condition Zebra credential | `/assets/R001174-Safwan-Hakim-Bin-Yacob.pdf` | **200** | 207,857 B, `application/pdf` |
| OWASP credential | `/assets/Safwan_Hakim_owasp.pdf` | **200** | 1,358,420 B, `application/pdf` |
| IoT Security e-cert | `/assets/E-cert_IoT_Security_Safwan_Hakim.pdf` | **200** | 206,617 B, `application/pdf` |
| Industry 4.0 e-cert | `/assets/IR4.0_E-Cert_Safwan_Hakim_Bin_Yacob.pdf` | **200** | 207,486 B, `application/pdf` |

All four open in a new tab (`target="_blank" rel="noopener noreferrer"`, `CertificatesSection.vue:14`). Full URLs are `https://safwanhakim.com/assets/...`.

Added in the revamp (2026-12-07, redesign stage 2a, fix round 3), not on the audited site: the footer's "Credits"
link to `/third-party-notices.txt`, the licence notices of the icons the site draws (Lucide ISC, Feather MIT,
Simple Icons CC0). A plain text file served from `public/`, opened in the same tab.

## 4. Internal anchors

| Anchor | Where | Target |
|---|---|---|
| `#main` | Skip link (`App.vue:4`) | `<main id="main">` |
| `#home` | Nav brand (`SiteNav.vue:3`), pause menu, footer `Back to top` | hero section |
| `#about` `#tech` `#experience` `#projects` `#services` `#pricing` `#certificates` `#star-map` `#contact` | Pause menu (`SiteNav.vue:40-51`, driven by `content.js:365-376`) | matching section ids |
| `#projects` | Hero `View completed quests` (`HeroSection.vue:38`) | projects section |

All ten pause-menu anchors resolve to an element that exists on the live page (verified in the DOM dump: every id is present). Note `#star-map` is the menu label for the graph; there is no `#skill-graph` id.

## 5. Asset links referenced by SEO / UI

| Asset | URL | Status | Size |
|---|---|---|---|
| OG image | `https://safwanhakim.com/images/og-cover.jpg` | **200** `image/jpeg` | 101,146 B, 1200×630 |
| Favicon | `https://safwanhakim.com/logo.svg` | **200** `image/svg+xml` | 9,576 B, viewBox `0 0 106.008 104.687` |
| `favicon.ico` | `https://safwanhakim.com/favicon.ico` | **404** | Not referenced by any tag. `link rel="icon"` points at `logo.svg` (`index.html:5`). |
| Intro film | `https://safwanhakim.com/videos/intro-journey.mp4` | **200** `video/mp4` | 1,858,240 B |
| Hero poster | `https://safwanhakim.com/images/hero-dragon-poster.webp` | **200** | 71,650 B transferred |
| 3D dragon | `https://safwanhakim.com/models/dragon-hero.glb?v=v9` | **200** `model/gltf-binary` | 2,868,936 B |
| 3D dragon (lite) | `https://safwanhakim.com/models/dragon-hero-lite.glb` | **200** | 1,261,984 B |
| Phoenix | `/models/creature-phoenix.glb` | **200** | 1,377,580 B |
| Phoenix (lite) | `/models/creature-phoenix-lite.glb` | **200** | 1,036,464 B |
| Naga/kaiju sculpt | `/models/creature-kaiju.glb` | **200** | 1,148,824 B |
| Naga/kaiju (lite) | `/models/creature-kaiju-lite.glb` | **200** | 823,880 B |

## 6. Broken or at-risk links

| Finding | Evidence | Severity for the rebuild |
|---|---|---|
| `favicon.ico` → 404 | `curl -I` returns 404 | Low: not referenced. Browsers that request it silently fall back to `logo.svg` via `rel="icon"`. |
| `robots.txt`, `sitemap.xml`, `sitemap_index.xml`, `manifest.json`, `site.webmanifest` all return the **SPA shell** (200 `text/html`, 2,752 B) instead of 404 or the real file | `curl` + `Content-Type: text/html` match the index document byte-for-byte | **High**: a crawler asking for `robots.txt` gets HTML, and any `sitemap.xml` lookup resolves to HTML. This is the nginx `try_files $uri $uri/ /index.html` fallback (`nginx.conf:97`) plus the `.htaccess` rewrite (`public/.htaccess`). Both files simply do not exist in `public/`. |
| Any unknown path (`/nonexistent-page`, `/about`, `/projects/binaqi`) returns the home page with **200**, not 404 | `curl` | Medium for SEO: duplicate-URL surface. Single-page by design, but there are no per-page routes today. |
| LinkedIn 999 + authwall | `curl`; Edge redirected to `/authwall` | Cannot confirm the profile exists or is public. Not a 404, but not proof either. **unverified** — check while signed in before the rebuild ships. |
| `festivent.com.my/home` redirects to `/` | `curl -L` | Low: href should be the canonical `/`. |

Every outbound link a visitor can click resolves without a 404. The one exception is LinkedIn: the URL resolves to linkedin.com but the profile itself is behind an auth wall, so it is **unverified**, not broken.

## 7. Commands run

```text
curl -sS -o body.tmp -L --max-time 40 -A "<Chrome UA>" -w "%{http_code}\t%{url_effective}\t%{content_type}\t%{size_download}" <url>
```

Every URL shown in §1–§5 was checked and each `curl` call exited 0; the only non-200 responses were LinkedIn (999) and `favicon.ico` (404). `curl` printed `(23) client returned ERROR on write` only when output was piped to `/dev/null` — a Windows pipe artefact, not an HTTP error; every reported status came from the run writing to a file.

Playwright (Edge, `channel: 'msedge'`) was used to collect the on-page link list and to retry LinkedIn through a real browser.
