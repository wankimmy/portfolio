# SEO and GEO audit — safwanhakim.com

Checked 2026-12-06 against the live site and the repo. Live document: 2,752 bytes uncompressed, 1,423 bytes gzip; `Last-Modified: Fri, 04 Dec 2026 14:33:58 GMT`.

## 1. Summary

| Item | Present? | Where |
|---|---|---|
| `<title>` | yes | `index.html:7` (live identical) |
| Meta description | yes | `index.html:8-11` |
| Canonical | yes | `index.html:13` |
| Open Graph | partial (5 tags) | `index.html:15-22` |
| Twitter card | 1 tag only, no title/description/image | `index.html:23` |
| JSON-LD / structured data | **none** | verified: `document.querySelectorAll('script[type="application/ld+json"]').length === 0` |
| `robots.txt` | **none** (SPA shell returned) | `public/` has no `robots.txt` |
| `sitemap.xml` | **none** (SPA shell returned) | `public/` has no sitemap |
| Web app manifest | **none** | no `manifest` link, no `manifest.json` |
| Favicon | yes, SVG | `index.html:5` → `/logo.svg` |
| Analytics / tracking | **none found** | no vendor script in HTML or bundle |
| `<html lang>` | `en` | `index.html:2` |
| Theme colour | `#070a12` (dark navy) | `index.html:12` |
| `noscript` fallback with real content | yes | `index.html:30-46` |

## 2. Title

`Safwan Hakim | Software Tech Lead, Full-Stack and AI Engineer`

Source `index.html:7`. Live `<title>` is byte-identical.

## 3. Meta description

```
Safwan Hakim is a software tech lead and senior full-stack and AI engineer in Selangor, Malaysia. Nine years across fintech, ERP, e-commerce and property. Available for client work.
```

Source `index.html:8-11`. Live identical. 181 characters.

## 4. Canonical

```html
<link rel="canonical" href="https://safwanhakim.com/" />
```

`index.html:13`. Live identical.

## 5. Open Graph — full list, quoted

```html
<meta property="og:type" content="website" />
<meta property="og:url" content="https://safwanhakim.com/" />
<meta property="og:title" content="Safwan Hakim | Software Tech Lead, Full-Stack and AI Engineer" />
<meta property="og:description" content="Nine years of quests across fintech, ERP, e-commerce and property. Web apps, payments, AI chatbots and DevOps for clients." />
<meta property="og:image" content="https://safwanhakim.com/images/og-cover.jpg" />
```

`index.html:15-22`. Live identical.

Gaps: no `og:site_name`, no `og:locale`, no `og:image:width` / `og:image:height` / `og:image:alt`. The image itself is present and valid: `https://safwanhakim.com/images/og-cover.jpg`, 200, `image/jpeg`, 101,146 bytes, 1200×630 (1.91:1).

Note `og:description` still uses the retired RPG phrase "Nine years of quests". The meta description does not.

## 6. Twitter card

```html
<meta name="twitter:card" content="summary_large_image" />
```

`index.html:23`. That is the only Twitter tag. No `twitter:title`, `twitter:description`, `twitter:image`, `twitter:site`. Twitter/X falls back to the OG tags, so the card still renders, but the tags are incomplete.

## 7. JSON-LD / structured data

**None.** Zero `<script type="application/ld+json">` elements in the served HTML, and none injected at runtime (checked after 4 s of hydration). No microdata (`itemscope`/`itemprop`) and no RDFa either.

So today the site declares nothing machine-readable about: the person, the job title, the employer, the education, the services, the prices, the projects, or the certifications. Everything a search or answer engine can learn comes from prose.

## 8. robots.txt

**Absent.** `https://safwanhakim.com/robots.txt` returns **200 `text/html`**, 2,752 bytes, byte-identical to `/` (the SPA shell). `public/robots.txt` does not exist. The nginx `try_files $uri $uri/ /index.html` (`nginx.conf:97`) and the `.htaccess` rewrite to `/index.html` (`public/.htaccess`) serve the app for any unknown path, including `/robots.txt`.

Consequence: a crawler that reads the body finds HTML, not directives. There is no `Sitemap:` line and no crawl rules — which currently means "crawl everything", the permissive default, but it is accidental, not declared.

## 9. Sitemap

**Absent.** `/sitemap.xml` and `/sitemap_index.xml` both return the shell (200, `text/html`, 2,752 B). No sitemap file in `public/`, and no sitemap reference anywhere in the source. Live and source agree.

## 10. Indexed routes

One public URL: `/`. Every internal anchor is a fragment (`/#about`, `/#projects`, …), which search engines treat as the same document `https://safwanhakim.com/`.

| Path | Response | Body |
|---|---|---|
| `/` | 200 `text/html` | app shell |
| `/?intro=0` | 200 `text/html` | app shell (used for this audit) |
| `/about`, `/projects/binaqi`, `/nonexistent-page` | 200 `text/html` | **app shell, not 404** |
| `/robots.txt`, `/sitemap.xml`, `/manifest.json` | 200 `text/html` | **app shell** |
| `/favicon.ico` | 404 | — |
| `/.env`, `/api/ollama/chat.php` | 404 | blocked by `nginx.conf:36` (`location ~ (^|/)\.|\.php$ { return 404; }`) |

Catch-all 200s are a duplicate-URL risk and prevent a clean "not found". There are no separate pages to index today, so the rebuild gains real SEO only by adding real routes (project pages, knowledge pages) as the brief asks in §25.

## 11. Favicon and manifest

- Favicon: `<link rel="icon" type="image/svg+xml" href="/logo.svg" />` (`index.html:5`). `/logo.svg` → 200, `image/svg+xml`, 9,576 B, `viewBox="0 0 106.008 104.687"`, fill `#ff4a3f` (red-orange sigil). Content is the site's diamond-in-circle sigil.
- `/favicon.ico` → 404. Not referenced. Browsers requesting it get nothing, then use the SVG.
- No Apple touch icon, no `mask-icon`, no manifest, no `theme-color` per colour-scheme. `theme-color` is `#070a12`, which matches the dark sky but **not** the clay-white palette the rebuild targets (`MASTER_BRIEF.md` §5).

## 12. Analytics and tracking

**None found.** Checked:

- All `<script>` tags in the served HTML: one module script (`/assets/index-xeuZssQ_.js`). No inline analytics.
- The live JS bundle: `gtag`, `googletagmanager`, `google-analytics`, `plausible`, `umami`, `fbq`, `facebook.net`, `clarity`, `hotjar`, `vercel/insights`, `cloudflareinsights`, `segment` — **0 occurrences each**.
- No `<iframe>` to a tag manager, no pixel `<img>`.
- The repo: `index.html`, `src/`, `public/` have no analytics include. The only mentions of "analytics" are prose inside job duties (`content.js:110`, `content.js:272`).

`Facebook Pixel` and `Google Analytics` appear only as technologies the owner *set up for clients* (`content.js:110`). The portfolio site itself has no tracking. Privacy posture: clean; nothing to migrate, nothing to re-consent.

## 13. Headings and semantic structure

Live heading order (from the DOM):

| Level | Text |
|---|---|
| H1 | `Safwan Hakim World builder.` — one H1, correct |
| H2 | §About, §Skills, §Experience, §Projects, §Services, §Pricing, §Certificates, §Graph, §Contact (9 H2s) |
| H3 | card and row titles inside each section |

The two encounter bands have **no heading element** — their name is a `<p class="encounter__name">` (`EncounterPlate.vue:15`). Fine for a decorative band, but the creature names never enter the heading outline.

Landmarks: `<header class="nav">`, `<main id="main" tabindex="-1">`, `<footer id="contact">`, `<nav aria-label="Chapters">`, dialogs with `role="dialog"` + `aria-label`. A "Skip to content" link is the first focusable element (`App.vue:4`).

## 14. Image alt text and lazy loading

| Image | Alt | Loading |
|---|---|---|
| `hero-dragon-poster.webp` | `""` (decorative) | eager, `fetchpriority="high"` |
| 6 project screenshots | descriptive, one sentence each (quoted in `content-inventory.md` §6) | `lazy`, `decoding="async"` |

No `<img>` on the page is missing an `alt` attribute. Project images report `naturalWidth: 0` until scrolled into view (lazy) — expected, not broken.

## 15. `<noscript>` fallback

`index.html:30-46` renders name, a one-paragraph professional summary, and four contact links (WhatsApp, email, LinkedIn, GitHub) without JavaScript. This is the only crawlable-content safety net beyond the Vue app; the rest of the content requires JS. Search engines render JS, so this is not fatal today, but `MASTER_BRIEF.md` §25 requires that the important professional information exist as crawlable semantic HTML — a stronger bar than today.

## 16. Response headers relevant to SEO / security

From `HEAD /`:

```
cache-control: no-cache
content-encoding: gzip
content-type: text/html
server: nginx
strict-transport-security: max-age=31536000
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN
referrer-policy: strict-origin-when-cross-origin
vary: Accept-Encoding
```

No `Content-Security-Policy`, no `Permissions-Policy`. `/assets/*` and model files are cached (`public, max-age=604800` for `.glb` and images; `immutable` for hashed `/assets/`, `nginx.conf:41-52`).

## 17. Verdict for migration

Preserve as-is: title, meta description, canonical, all five OG tags, the OG image, `lang="en"`, skip link, one-H1 structure, descriptive alt text, project links.

Must fix during the rebuild: add JSON-LD (`Person`, `WebSite`, `ProfilePage`, `BreadcrumbList`, `CreativeWork` for projects — brief §25); ship a real `robots.txt` and `sitemap.xml` (and make missing files 404, not the shell); add the missing Twitter tags and `og:image:alt`; reword `og:description` off the RPG voice; replace `theme-color` with the new palette; add per-project and per-knowledge-node routes so there is more than one indexable URL.
