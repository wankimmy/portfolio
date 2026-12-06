# src/three: the one persistent WebGL canvas

Every 3D feature on the site (the Knowledge Universe graph now, the wizard and the dragon later) draws into
**one** canvas. Never add a second `<Canvas>`: each one is a new WebGL context, a new render loop and a new
copy of the GPU state.

| File | Job |
|---|---|
| `CanvasHost.tsx` | Main chunk. Decides when the canvas exists, loads `PersistentCanvas` lazily, catches errors. |
| `PersistentCanvas.tsx` | Lazy chunk (with three.js, R3F, Drei). The `<Canvas>`, `ClearPass`, `ScrollSync`, `FpsMonitor`, `<View.Port />`. |
| `capability.ts` | `canUse3D()`: WebGL present and the visitor does not save data (`Save-Data`, `prefers-reduced-data`). |
| `registry.ts` | `setViewVisible(key, on)` / `anyViewVisible()`: which views are on screen. Plain module state. |
| `../store/quality.ts` | Quality tier, DPR cap, canvas status, `want()`. Main chunk, no three.js. |

## When the canvas loads

- Only on the home page (`App.tsx` mounts `CanvasHost` for `route.kind === 'home'`).
- Only on demand: a feature calls `useQuality.getState().want()` (the graph does it when its stage comes within
  900 px of the viewport), and never before `load` plus an idle callback. A visitor who never scrolls near 3D
  content never downloads three.js. Idle-loading it on every visit cost up to ~700 ms of Lighthouse blocking
  time on mobile (docs/revamp/reports/graph-performance.md).
- The magic layer (`src/magic/`, Phase 5) is the other client. `MagicHost` (main chunk) asks for the canvas:
  on desktop at `load` when the first-visit intro waits, else at `load` plus idle; on phones and touch screens
  (< 64rem or a coarse pointer) only after the first scroll, touch or key press, and the WebGL probe waits for that
  too (owner decision 2026-12-06: Lighthouse mobile went from 69-74 to 96-100). Save-Data, a low tier or no WebGL:
  the static hero image, nothing 3D downloads.
- `canUse3D()` false: status `unavailable`. Load or render error: status `error` (ErrorBoundary, WebGL
  context lost). In both cases the canvas unmounts and features show their DOM fallback.
- Status flow: `idle` -> `loading` -> `ready`, or `unavailable` / `error`. Features read `useQuality((s) => s.canvas)`.

## The View.Port contract

- The canvas is `position: fixed; inset: 0; pointer-events: none`, transparent (`alpha`, clear colour alpha 0),
  `z-index: 20` (`.persistent-canvas` in styles.css). Events come from `#root` (`eventSource`), so DOM stays
  clickable and 3D still gets pointer data.
- A feature renders a Drei `<View>` inside its own DOM box (the box is the "stage"). The view tunnels its scene
  into `<View.Port />` and is drawn with a scissor at the box's screen rectangle.
- Drei's `View` sets its own tracking element, renders a `div` and ignores the `track` prop: style that `div`
  (`className="absolute inset-0"`, `pointerEvents: 'none'`) instead of passing `track`.
- Views turn off R3F's automatic render (their `useFrame` runs at priority 1). `ClearPass` (priority 0) clears the
  whole canvas once per frame first, so a view that moved leaves no trail.
- Picking is screen-space in the graph (projected node positions, `src/graph/bridge.ts`), not raycasting
  through the shared canvas, so DOM layers above the canvas never fight it.

### Layering (z-index)

The canvas sits between a feature's background and its controls:

| Layer | z-index |
|---|---|
| Stage background (`[data-graph-bg]`, frost) | auto, under the canvas |
| Persistent canvas | 20 |
| Graph shell: controls, DOM labels, tooltip, search results (`[data-graph-shell]`) | 22 |
| Chat launcher | 30 |
| Mobile detail sheet (`[data-graph-sheet]`) | 35 |
| Site header | 40 |
| Fullscreen: frost backdrop 43, canvas 44 (`html.graph-fullscreen`), shell 45, sheet 48 | 43-48 |
| First-visit intro: white layer 60, canvas 61 (`html.magic-intro`), intro controls 62 | 60-62 |

The magic layer is not a Drei view: `MagicScene` renders its own scene as one more full-viewport pass after the
views (useFrame priority 2, `autoClear` off, scissor off, depth cleared), with an orthographic camera in CSS
pixels. The dragon's place comes from the live `[data-stage]` box rectangles every frame, so it never needs its
own DOM box. Its clicks are a raycast from a window `pointerdown` listener, only inside the dragon's screen box and
never on links, buttons or inputs.

**A stage must not create a stacking context** (no `transform`, `filter`, `clip-path`, `opacity < 1`,
`will-change` on the stage element itself): that traps its controls under the canvas. Animate the background
layer instead (`src/motion/sections.ts` reveals `[data-graph-bg]`, not `[data-graph-stage]`).

## Frameloop policy

- `frameloop="demand"`: nothing renders unless something calls `invalidate()`.
- A feature invalidates only while it moves: camera flights, damping, physics ticks, auto-rotate, its reveal,
  hover changes. The graph's rule is in `GraphScene.tsx` (the last line of its `useFrame`).
- `ScrollSync` requests one frame per native scroll or resize event, and only while `anyViewVisible()` is true,
  so views stay glued to their DOM boxes during scroll (Lenis scrolls the window, so it fires these events).
- Features report visibility with `setViewVisible(key, on)` from an IntersectionObserver. Off-screen means no
  frames at all.
- The magic pass registers as the `magic` view and asks for the next frame only while something moves (the dragon
  in view, a travel, particles, the intro). After 20 s without input, with the dragon only breathing, it asks
  through an 18 ms timeout (about 30 fps). Hidden tabs get no frames (rAF stops); a long gap is clamped to 1/20 s
  so animations never jump.
- Auto-rotate stops when the tab is hidden, the view is off screen, the visitor hovers, drags or selects, and
  under `prefers-reduced-motion` (where the control is not shown).

## Quality hooks (`src/store/quality.ts`)

- `initialTier({ memory, cores, width })`: `low` at <= 2 GB or <= 2 cores, `medium` at <= 4 GB, <= 4 cores or
  width < 768 px, `high` otherwise.
- `dprFor(tier, devicePixelRatio)`: DPR capped at 2 / 1.5 / 1.
- `FpsProbe`: `FpsMonitor` feeds frame deltas; 90 continuous frames averaging under 40 fps call `degrade()`,
  which lowers the tier one step (the canvas DPR follows). A gap over 250 ms resets the window, because demand
  rendering idles between interactions.
- `want()`: a feature asks for the canvas (see "When the canvas loads").
- `setCanvas(status)`: owned by `CanvasHost` / `PersistentCanvas`; features only read it.

## Adding a 3D feature

1. Give it a DOM stage box with no stacking context and a background layer under the canvas.
2. Call `want()` when the stage nears the viewport; render its `<View>` only when `canvas === 'ready'`.
3. Report visibility with `setViewVisible('<key>', on)`.
4. Invalidate only while something moves. Respect `prefers-reduced-motion`.
5. Provide a DOM fallback for `unavailable` and `error`, and an accessible non-3D path.
6. Keep its three.js imports in lazy chunks; `tests/graph-ui.test.ts` checks that the entry chunk never imports
   the three.js chunk.
7. Keep the stage mounted across visual states. Fullscreen is a class and a scroll lock on the shell, never a
   portal or a different parent: rendering the same tree in two places makes React unmount and remount it, which
   costs a scene, a force-graph engine and an OrbitControls generation per toggle (measured: heap 11.1 -> 17.1 MB
   and 366 -> 680 `JSEventListeners` over five fullscreen round trips, before the fix; +0.9 MB and +1 listener
   after it, all within noise). `e2e/graph.spec.ts` guards this with a DOM mark on the shell, the viewport and the
   label pool, plus CDP listener counts after `HeapProfiler.collectGarbage`.

## Package pins (`three-forcegraph`, `d3-force-3d`)

`r3f-forcegraph@1.1.1` declares `three-forcegraph: "1"`, so every install would drift to whatever "1" resolves to
next; `overrides` in `package.json` pins `three-forcegraph` and its layout engine `d3-force-3d`, and
`dependencies` pins `d3-force-3d` too so `npm ls` shows one copy of each and no second three.js graph engine.
The graph is laid out ahead of time (`scripts/build-graph-layout.ts` writes `src/knowledge/graph.layout.json`) and
`src/graph/forces.ts` replaces the engine's own forces, so an engine change is a silent visual regression that
only the e2e picking and label tests would catch. The pins were `1.43.6` / `3.0.6` with no stated reason; both were
raised to `1.43.7` / `3.0.8` (the same dependency sets, `d3-force-3d: "2 - 3"`) and kept because lint, typecheck,
vitest, the production build, `e2e/graph.spec.ts` (18 tests) and the Docker build stayed green. Raise them the same
way: bump both, read `npm ls`, then run the whole pass signal.
