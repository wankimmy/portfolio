# Foundation Lighthouse, motion and layout report (Phase 4)

Measured 2026-12-06 against the production nginx image built from this branch
(`docker build -f deploy/Dockerfile.git`, served on `http://127.0.0.1:8091`), so nginx headers, CSP and
compression are the real ones. Tool: `npx -y lighthouse@13.7.0` (not a project dependency), mobile form factor,
default simulated throttling, Microsoft Edge 158 headless (`CHROME_PATH=msedge.exe`, `--headless=new`).

## Lighthouse (mobile)

Targets: Performance ≥ 90, Accessibility ≥ 95, SEO 100, CLS ≤ 0.1.

| Page | Run | Perf | A11y | Best practices | SEO | CLS | LCP | TBT | FCP |
|---|---|---|---|---|---|---|---|---|---|
| `/` | 1 | 97 | 100 | 100 | 100 | 0.000 | 2.2 s | 60 ms | 2.2 s |
| `/` | 2 | 100 | 100 | 100 | 100 | 0.017 | 0.9 s | 70 ms | 0.9 s |
| `/` | 3 | 96 | 100 | 100 | 100 | 0.017 | 2.2 s | 90 ms | 2.2 s |
| `/knowledge/laravel/` | 1 | 100 | 100 | 100 | 100 | 0.000 | 0.8 s | 0 ms | 0.8 s |

All targets met on every run. No failing binary audit on either page.

Notes:
- The home LCP element is text (the `h1` "Safwan Hakim" or the role line under it), never an image. Its real render
  delay in the trace is 230-390 ms (TTFB 5-6 ms). The 0.9 s vs 2.2 s swing is Lighthouse's simulated (Lantern)
  estimate of the one render-blocking stylesheet (`index-*.css`, 7.4 KB gz) plus the two preloaded Poppins files,
  and it changes between identical runs. Perf stays 96-100.
- The small CLS (0.017) on some runs is the font swap; the metric-matched `Poppins Fallback` keeps it far under 0.1.
- An earlier run (before the last fixes) had A11y 96: the Knowledge graph stage started at opacity 0.4, which made
  the chips fail contrast mid-animation. The stage now animates scale and clip-path only; A11y is 100.

## Scroll frame timing (scope addition: "scroll FPS")

Source: `docs/revamp/reports/foundation-shots/motion/fps.json`, written by `e2e/motion-shots.spec.ts`
(`SHOTS=1`). It wheels from the top to the bottom of the home page with Lenis and every ScrollTrigger running and
records `requestAnimationFrame` intervals.

| Viewport | Frames | Average FPS | p95 frame | Frames over 25 ms | Scrolled |
|---|---|---|---|---|---|
| desktop 1440x900 | 1068 | 168.4 | 5.7 ms | 10 | 10,794 px |
| mobile 390x844 | 1069 | 178.8 | 5.7 ms | 1 | 10,794 px |

Caveat: headless Edge has no vsync and no CPU throttling, so these numbers are an upper bound on a fast desktop,
not a phone measurement. They show the motion layer adds no heavy per-frame work (p95 5.7 ms is well inside a
16.7 ms 60 Hz frame); they do not prove 60 fps on a low-end phone. Not checked: a real device or a throttled CPU.

## Layout check

`node C:/Users/Admin/Documents/Safwan/Bossku-AI/scripts/layout-check.mjs http://127.0.0.1:8091/ --wait 0` (exit 0):

- At every width the only entry is the skip link (`a.sr-only`): "clipped_text" and, at 390/768 px, "overlap" with
  the header name. Both are false positives: the skip link is visually hidden on purpose (`sr-only`) and only
  appears on keyboard focus. No page overflow, no other overlap, no clipped text.
- With motion running (default wait), the check also lists `element_overflow` on elements that sit at a GSAP start
  transform (for example cards offset sideways before they scroll in). These are transform start states, not
  layout; `e2e/motion.spec.ts` proves the page never scrolls sideways at 320/390/768/1024/1440/1920 px at five
  scroll positions with motion on.

## Commands

```bash
npm run build                                  # exit 0, 62 pages, sitemap with 61 urls
docker build -f deploy/Dockerfile.git -t portfolio-revamp-check .               # exit 0
docker run --rm -d -p 8091:80 --name portfolio-revamp-check-3 portfolio-revamp-check
CHROME_PATH="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  npx -y lighthouse@13.7.0 http://127.0.0.1:8091/ --chrome-flags="--headless=new" --output=json --output-path=lh.json
PREVIEW_URL=http://127.0.0.1:8091 SHOTS=1 npx playwright test e2e/motion-shots.spec.ts   # writes fps.json
node C:/Users/Admin/Documents/Safwan/Bossku-AI/scripts/layout-check.mjs http://127.0.0.1:8091/ --wait 0
```
