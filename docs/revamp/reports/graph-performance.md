# Knowledge Universe performance report (Phase 6)

Measured 2026-12-06 on branch `revamp/magic-of-engineering` (uncommitted Phase 6 work on top of 7baf7ef1).

## How it was measured

- Graph metrics: `scripts/graph-perf.ts` (dev only) against a perf build (`npm run build:perf`, which is the
  production build plus the `?synthetic=N` switch; the synthetic generator never reaches `dist/`, checked by
  `tests/graph-ui.test.ts`). Served with `vite preview --outDir dist-perf`.
- Browser: Microsoft Edge 158 headless (Playwright `channel: 'msedge'`). Real GPU through ANGLE/D3D11 (RTX 5060 Ti
  desktop). Headless rAF is not tied to a 60 Hz display, so FPS above 60 means "never the bottleneck".
- Mobile profile: 390x844, touch, CPU slowed 4x through CDP (`Emulation.setCPUThrottlingRate`). The GPU is not
  throttled, so treat mobile FPS as a CPU-side estimate, not a phone measurement.
- Metrics:
  - **Time to stable**: from the data digest to the force engine stopping (`onEngineStop`). The real graph
    starts from the precomputed layout (`src/knowledge/graph.layout.json`), so it only runs 80 cooldown ticks.
    The synthetic sets have no precomputed layout and settle at runtime (up to 420 ticks / 30 s cap).
  - **Load to stable**: from navigation start to the same point, including the lazy chunks.
  - **FPS**: rAF rate over 5 s while auto-rotate renders every frame (the worst steady case; at rest the demand
    frameloop renders nothing).
  - **Draw calls / triangles**: `renderer.info` for one frame.
  - **JS heap**: `Runtime.getHeapUsage` after a forced GC.

## Results

| Profile | Set | Nodes / links | Time to stable | Load to stable | FPS (auto-rotate) | Draw calls | Triangles | JS heap |
|---|---|---|---|---|---|---|---|---|
| desktop 1440x900 | real | 60 / 95 | 516 ms | 1.7 s | 180 | 155 | 51,456 | 10.5 MB |
| desktop 1440x900 | synthetic | 100 / 152 | 2.3 s | 2.9 s | 180 | 252 | 84,816 | 10.8 MB |
| desktop 1440x900 | synthetic | 500 / 791 | 2.4 s | 3.0 s | 180 | 1,288 | 431,608 | 14.2 MB |
| desktop 1440x900 | synthetic | 1,000 / 1,594 | 3.7 s | 4.3 s | 179.5 | 2,586 | 853,760 | 17.3 MB |
| mobile 390x844, CPU 4x | real | 60 / 95 | 633 ms | 2.3 s | 180 | 155 | 51,456 | 10.4 MB |
| mobile 390x844, CPU 4x | synthetic | 100 / 152 | 2.6 s | 4.4 s | 180 | 251 | 83,864 | 10.7 MB |
| mobile 390x844, CPU 4x | synthetic | 500 / 791 | 11.1 s | 12.8 s | 96.7 | 1,289 | 432,560 | 14.3 MB |
| mobile 390x844, CPU 4x | synthetic | 1,000 / 1,594 | 19.6 s | 21.3 s | 40.1 | 2,585 | 852,808 | 17.1 MB |

Reading:
- The real graph (60 nodes) is far from any limit: stable in about half a second, 155 draw calls, about 10 MB of
  heap.
- Draw calls grow about 2.6 per node (one mesh per node plus one line per link). At 500+ nodes on a slow CPU
  that is the cost that shows (97 fps at 500, 40 fps at 1,000). The `FpsProbe` lowers the quality tier (DPR)
  when 90 frames average under 40 fps.
- Runtime settling for large unlaid-out sets is the slow part on mobile (11-20 s at 4x CPU). Rendering stays
  usable meanwhile (the camera frames the graph once it settles).
- **Scaling path, not needed for 60 nodes:** run `npm run graph:layout` so a bigger graph also starts settled
  (as the real one does), and switch nodes to one `InstancedMesh` per category/shape and links to one
  `LineSegments` buffer, which takes draw calls from ~2.6 per node to under 20 in total.

The perf build also logged React error #418 (hydration mismatch) on every run. It comes from the perf build
not being prerendered (`build:perf` skips `scripts/prerender.ts`), so the client hydrates an empty shell. The
production build is prerendered and the e2e suite checks it for page errors.

## Bundle

Production build (`npm run build`), JS chunks:

| Chunk | Minified | Gzip | Loaded |
|---|---|---|---|
| `index-*.js` (entry: React, site, graph shell, store, URL sync) | 346.0 kB | 102.9 kB | always |
| `registry-*.js` (three.js, R3F, Drei, three-forcegraph, d3-force-3d) | 918.1 kB | 242.8 kB | on demand |
| `GraphView-*.js` (scene, model, layout JSON) | 183.1 kB | 59.9 kB | on demand |
| `search-*.js` (Fuse.js) | 26.8 kB | 9.7 kB | first search |
| `PersistentCanvas-*.js` | 6.6 kB | 2.6 kB | on demand |

"On demand" = the graph stage comes within 900 px of the viewport, after `load` plus an idle callback
(`src/three/CanvasHost.tsx`). The entry chunk never imports the three.js chunk (`tests/graph-ui.test.ts`).

## Lighthouse (mobile)

Production image built from this working tree with the committed Dockerfile (`git show
HEAD:deploy/Dockerfile.git`; the working-tree Dockerfile was being changed by another worker at the time), served
by nginx on `127.0.0.1:18094`. Tool: `npx -y lighthouse@13.7.0` (not a project dependency), mobile form factor,
default simulated throttling, Edge 158 headless (`CHROME_PATH=msedge.exe`, `--headless=new`).

| Page | Run | Perf | A11y | Best practices | SEO | CLS | LCP | TBT | Transfer |
|---|---|---|---|---|---|---|---|---|---|
| `/` | 1 | 100 | 100 | 100 | 100 | 0.017 | 0.9 s | 60 ms | 276 KiB |
| `/` | 2 | 99 | 100 | 100 | 100 | 0.017 | 0.9 s | 100 ms | 276 KiB |
| `/` | 3 | 100 | 100 | 100 | 100 | 0.017 | 0.9 s | 91 ms | 276 KiB |
| `/?node=docker` | 1 | 99 | 100 | 100 | 100 | 0.017 | 1.0 s | 115 ms | 276 KiB |
| `/?node=docker` | 2 | 100 | 100 | 100 | 100 | 0.017 | 0.9 s | 58 ms | 276 KiB |
| `/knowledge/docker/` | 1 | 100 | 100 | 100 | 100 | 0.000 | 0.8 s | 0 ms | 233 KiB |

Before the on-demand change the canvas loaded in an idle callback after `load` on every home visit: home runs
scored 95 / 82 / 99 (TBT up to 746 ms, 564 KiB transferred) and `/?node=docker` 83 (TBT 710 ms), with a
`valid-source-maps` notice for the big chunk. Loading three.js only when the graph is near fixed all of it.
