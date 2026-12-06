# Performance baseline — live home page

Target: `https://safwanhakim.com/` (and `/?intro=0`, the same document). Measured 2026-12-06.

## 1. Method (two independent measurements, both recorded)

### A. Real browser, real network — Playwright + Microsoft Edge

- `playwright` 1.62.1 borrowed from `../sepang-rush`, launched with `channel: 'msedge'` (Edge 158). No bundled browser.
- Viewports: desktop 1440×900, mobile 390×844 (`isMobile`, `hasTouch`), `deviceScaleFactor: 1`.
- Cold context (fresh profile, no cache), no CPU or network throttling — this is a real desktop/mobile-class machine on a normal connection.
- LCP/CLS collected with `PerformanceObserver` on `largest-contentful-paint` and `layout-shift` (buffered), installed via `addInitScript` so nothing is missed before hydration.
- Transfer sizes from `PerformanceResourceTiming.transferSize` (compressed bytes on the wire) and `encodedBodySize`.
- Waited 10 s after `load` so the lazy GLB fetches land.

### B. Lighthouse 13.7.0, headless Edge, mobile emulation

```
CHROME_PATH="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  npx --yes lighthouse "https://safwanhakim.com/?intro=0" \
  --chrome-flags="--headless=new --no-sandbox" \
  --only-categories=performance --output=json --output-path=./lh.json
```

Lighthouse's default mobile emulation: 412 px viewport, 4× CPU slowdown, 1.638 Mbps down / 150 ms RTT. Exit code 0, report written. UA in the report: `HeadlessChrome/158.0.0.0 … Edg/158.0.0.0`.

Both are reported because they answer different questions: A is what a visitor on this machine gets; B is the standard throttled-mobile score used to compare before/after.

## 2. Core metrics

| Metric | A — desktop Edge, unthrottled | A — mobile viewport, unthrottled | B — Lighthouse mobile-emulated |
|---|---|---|---|
| LCP | **504 ms** (`IMG.hero__poster`) | **316 ms** (`IMG.hero__poster`) | **3.0 s** (score 0.79) |
| CLS | **0.0042** | **0** | **0.002** (score 1.0) |
| TTFB | 224 ms (first run; 109–138 ms on repeat) | 138 ms | 99 ms (server response 10 ms) |
| FCP | 504 ms | 288 ms | 1.7 s |
| TBT | not measured (no throttle) | not measured | **2,770 ms** (score 0.03) |
| Speed Index | — | — | 2.6 s |
| Time to Interactive | — | — | 13.6 s |
| Performance score | — | — | **0.64** |
| DOM nodes | 850 | 849 | — |
| Requests | 27 | 25 | 42 |
| Total transfer | **5,397 KB** | **3,510 KB** | 3,508 KB |

LCP breakdown from Lighthouse: TTFB 99 ms, resource load delay 154 ms, resource load 12 ms, element render delay 191 ms.

CLS is effectively zero. The single desktop shift (0.0042) is attributed by Lighthouse to `div.hero__inner` moving when `poppins-latin-500-italic.woff2` swaps in — a web-font shift, already tiny.

## 3. Transfer size — what actually costs bytes

### First visit, desktop (unthrottled Edge, incl. 3D)

| Category | Transfer | Share |
|---|---|---|
| 3D models (`/models/*.glb`) | **4,900 KB** | 91% |
| Scripts (`/assets/*.js`) | **351 KB** | 6.5% |
| Fonts (5 × Poppins woff2) | 41 KB | 0.8% |
| Hero poster | 72 KB | 1.3% |
| CSS | 11 KB | 0.2% |
| Document | 1.4 KB | — |
| **Total** | **5,397 KB** | |

Model files, per response (`Content-Length`, verified with `HEAD`):

| File | Bytes | When |
|---|---|---|
| `/models/dragon-hero.glb?v=v9` | 2,868,936 | straight after load |
| `/models/creature-kaiju.glb` | 1,148,824 | after the first scroll (encounter band) |
| `/models/creature-phoenix.glb` | 1,377,580 | after the first scroll (encounter band) |
| **Total desktop** | **5,395,340** | |

Mobile (`lite` variant, chosen by `matchMedia('(max-width: 820px), (pointer: coarse)')`, `App.vue:323`):

| File | Bytes |
|---|---|
| `dragon-hero-lite.glb?v=v9` | 1,261,984 |
| `creature-kaiju-lite.glb` | 823,880 |
| `creature-phoenix-lite.glb` | 1,036,464 |
| **Total mobile** | **3,122,328** |

The site streams all three models on the first visit, on both form factors. Nothing is deferred until the section is near.

### JS bundles (live, gzip on the wire)

| File | Transfer | Decoded (local `dist/` build) |
|---|---|---|
| `assets/three-Tr_4n3Es.js` | **230,360** | 750,262 |
| `assets/index-xeuZssQ_.js` | **84,998** | 202,998 (local `index-CafwoH9R.js`) |
| `assets/gsap-CplhQMPm.js` | **53,009** | 118,598 |
| `assets/phoenix-BxYLnCbe.js` | 11,778 | 25,448 |
| `assets/naga-BltqJjtc.js` | 13,117 | 28,725 |
| `assets/dragon-CRQ0aVc8.js` | 4,146 | 7,729 |
| `assets/flame-DSKAACuy.js` | 3,415 | 6,775 |
| `assets/dragonFire-lkb9qOSf.js` | 3,030 | 5,611 |
| **JS total** | **≈404 KB** | ≈1.15 MB |
| `assets/index-C5UiFdZI.css` | 11,241 | 38,596 |

Lighthouse's bootup attribution: `gsap-CplhQMPm.js` **5,620 ms** of main-thread time, `three-Tr_4n3Es.js` 423 ms, document 133 ms, "unattributable" 1,901 ms. GSAP dominates the mobile TBT — SplitText + ScrollTrigger + the per-section matchMedia tweens, not the WebGL work.

Lighthouse also reports **136 KiB of unused JavaScript** (score 0) and zero third-party weight (no third-party requests at all; see `seo.md` §12).

## 4. Caching and compression (what the server does today)

| Resource | Header |
|---|---|
| `/` (document) | `cache-control: no-cache`, gzip |
| `/assets/*` (hashed) | `public, max-age=31536000, immutable` (`nginx.conf:41-44`) — served by this deploy |
| `*.glb` | `public, max-age=604800` (`nginx.conf:47-52`) |
| images / fonts / pdf / wasm | `public, max-age=604800` (`nginx.conf:56-60`) |
| gzip | on, `gzip_min_length 1024`, includes `model/gltf-binary` and `application/wasm` (`nginx.conf:26-29`) |

Note: gzip is enabled for GLB mime type, but GLB is already binary and the measured transfer equals the file size, so no meaningful saving there.

## 5. Assets that are not on the critical path but exist

| Asset | Size | Loaded? |
|---|---|---|
| `/videos/intro-journey.mp4` | 1,858,240 | only on `Begin journey` (`preload="none"`) |
| `/images/og-cover.jpg` | 101,146 | never in page |
| 6 project screenshots (webp) | 39–86 KB each, 365 KB total | lazy, on scroll |
| `/draco/draco_decoder.wasm` | 73,629 (transfer) | on first model parse |

## 6. Baseline verdict for the rebuild

| Budget area | Today | Constraint in `MASTER_BRIEF.md` §23 |
|---|---|---|
| LCP (mobile-emulated) | 3.0 s | must beat; the hero poster is the LCP element and already `fetchpriority="high"` |
| CLS | ≤0.004 | already excellent; keep it |
| TBT (mobile-emulated) | **2,770 ms** | the real problem: GSAP bootup on a 4× throttled CPU |
| Total transfer, first visit | 5.4 MB desktop / 3.5 MB mobile | dominated by three GLBs loaded up front |
| JS | ~404 KB gzip | three.js is 57% of it |
| 3D models | 5.15 MiB desktop | Draco-compressed already; the lite variants exist but are only used under 820 px / coarse pointer |

Weakest part: the models. Three GLBs are fetched on every first visit, unconditionally, before the visitor has scrolled past the hero. A rebuilt site that keeps this pattern inherits a 3–5 MB first load regardless of how good the React code is. Measure the same three metrics after the rebuild with the same two methods; the comparison is only valid if the method is identical.
