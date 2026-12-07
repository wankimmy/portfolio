# Magic layer performance report (Phase 5)

Measured 2026-12-06 on branch `revamp/magic-of-engineering` (uncommitted Phase 5 work). The dragon models in the
tree at the time were the parallel v3 remodel in progress (`public/models/dragon*.glb`), so the transfer sizes of
the 3D part will move with the final v3 export.

## Lighthouse

Production image built from this working tree (`docker build -f deploy/Dockerfile.git`, which also runs lint,
typecheck and the unit tests: 109 passed, 2 skipped), served by nginx in `docker run --rm`. Tool:
`npx -y lighthouse@13.7.0` (not a project dependency), default simulated throttling, Edge headless
(`CHROME_PATH=msedge.exe`, `--headless=new`). Every Lighthouse run is a first visit.

### Mobile `/`, final build (target: Perf >= 90, CLS <= 0.1, LCP <= 2.5 s)

| Run | Perf | A11y | Best practices | SEO | CLS | LCP | TBT | Transfer |
|---|---|---|---|---|---|---|---|---|
| 1 | 100 | 100 | 100 | 100 | 0.017 | 0.90 s | 49 ms | 279 KiB |
| 2 | 100 | 100 | 100 | 100 | 0.017 | 0.90 s | 52 ms | 279 KiB |
| 3 | 96 | 100 | 100 | 100 | 0.000 | 2.14 s | 66 ms | 279 KiB |

All three runs meet the target. Run 3's LCP of 2.14 s is a simulated-throttling outlier (same build, same bytes).

### How it got there

| Build | Mobile Perf (3 runs) | TBT | Transfer | What loaded at first visit |
|---|---|---|---|---|
| 1: intro on every first visit | 69 / 73 / 74 | 1.4-3.2 s | 1,636 KiB | three.js chunk, wizard, dragon, props, shader compiles |
| 2: phones wait for the first touch (owner decision A) | 89 / 84 / 89 | 440-490 ms | 279 KiB | nothing 3D, but the WebGL probe (`canUse3D()`) still ran during hydration: one 442 ms long task |
| 3: the probe also waits for the first touch | 100 / 100 / 96 | 49-66 ms | 279 KiB | nothing 3D |

The owner decision (2026-12-06): phones and touch screens (< 64rem or a coarse pointer) get no automatic intro.
The 3D layer loads on the first scroll, touch or key press, the dragon lands in the hero, and "Replay the magic"
plays the full summoning on demand. Desktop keeps the automatic intro.

### Desktop `/` (no target in the brief), final build

| Run | Perf | A11y | Best practices | SEO | CLS | LCP | TBT | Transfer |
|---|---|---|---|---|---|---|---|---|
| 1 | 89 | 100 | 100 | 100 | 0.003 | 0.37 s | 265 ms | 2,388 KiB |

Desktop first visits load the intro at `load` (three.js, the wizard and the dragon), so the blocking time is the
model decode and shader compile. Not a brief criterion; listed so the cost is visible.

## Runtime (desktop FPS, draw calls, heap)

Playwright in Edge headless against the production build (`vite preview`), returning visitor, dragon live in the
hero, then 9 s of scrolling from the top of the page down (160 px steps every 90 ms, so the dragon travels through
several sections). Real GPU (RTX 5060 Ti, ANGLE/D3D11). Headless rAF is not tied to a 60 Hz display, so FPS above
60 means "never the bottleneck". Mobile profile: 390x844, touch, CPU slowed 4x through CDP; the GPU is not
throttled, so treat it as a CPU-side estimate, not a phone measurement.

| Profile | FPS while scrolling | p95 frame | Longest frame | Draw calls (magic pass, max) | JS heap after GC |
|---|---|---|---|---|---|
| desktop 1440x900 | 171.6 | 5.7 ms | 77.8 ms | 6 | 13.1 MB |
| mobile 390x844, CPU 4x | 116.7 | 22.2 ms | 88.9 ms | 9 | 12.2 MB |

- Draw calls: the dragon (body, eyes), its contact shadow, the particle pools and, while flying, the portal. The
  graph's own views add their calls only while the graph is on screen (`graph-performance.md`).
- The longest frame (78-89 ms) is a single outlier per run; p95 stays at 5.7 ms (desktop). Not profiled: the
  cause is not verified (a guess is the first use of a clip or a particle shader during the first travel).
- Frames stop when nothing moves (demand frameloop); after 20 s without input the breathing idle runs at about
  30 fps; hidden tabs render nothing.

## Bundle

Production build (`npm run build`), JS chunks that the magic layer touches:

| Chunk | Minified | Gzip | Loaded |
|---|---|---|---|
| `index-*.js` (entry, now also MagicHost, intro overlay, pet button, magic store) | 351.9 kB | 104.5 kB | always (+1.6 kB gzip vs Phase 6) |
| `MagicScene-*.js` (rig, director, characters, effects) | 125.0 kB | 38.3 kB | with the canvas |
| `registry-*.js` (three.js, R3F, Drei) | 918.6 kB | 243.1 kB | with the canvas |

Models shipped (`scripts/prerender.ts` allowlist): dragon, dragon-mobile (phones and the low tier), wizard,
wizard-mobile, staff, spellbook. Everything else in `public/models` stays out of `dist/`.

## Commands

```
docker build -f deploy/Dockerfile.git -t portfolio-magic-check:v2 .
docker run --rm -d --name magic-check3 -p 18097:80 portfolio-magic-check:v2
CHROME_PATH="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  npx -y lighthouse@13.7.0 http://127.0.0.1:18097/ --chrome-flags="--headless=new" --output=json --output-path=lh-home-1.json
npx -y lighthouse@13.7.0 http://127.0.0.1:18097/ --preset=desktop --chrome-flags="--headless=new" ...
```

The FPS, draw-call and heap numbers came from a scratch Playwright spec (rAF timestamps, `window.__magic.calls`
behind `?debug=magic`, CDP `HeapProfiler.collectGarbage` + `Runtime.getHeapUsage`), deleted after the run.
