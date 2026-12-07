# Phase 6 worker report: 3D Knowledge Universe

Task task_c6abaa5a462c, dispatch ctx_fdbf62197b8a. Branch `revamp/magic-of-engineering`, uncommitted, on top of
7baf7ef1 (the coordinator committed the dragon work during the task). Model: Claude Opus 5.5 throughout, no
subagents.

## Outcome

The graph is live on the home page (`#star-map`): one persistent R3F canvas, a Drei View, r3f-forcegraph on a
precomputed layout, clay spheres and ice crystals, DOM labels, and every listed interaction. Owner decisions 1-2
and review findings #4, #5, #6 and #15 are applied. Every check is green (commands below).

## Edge removal (owner decision 1)

- Edges: 124 unique (125 legacy rows) -> 95. The 29 removed pairs live in `REMOVED_EDGES` (schema.ts), and the
  validator rejects each one in either direction (`removed by the owner on 2026-12-06`) plus any `ungrounded`
  edge or no-reason wording.
- Orphans left (reported, not hidden): **figma, aicoach, mongodb, sqlite**. Listed in `KNOWN_ORPHANS`; a stale
  entry is an error. Their pages say "No connections with a stated reason yet."

## Review findings

- #4: no public page renders filler. `graph-data` edges (25) stay as links but their provenance sentence is
  never shown (`publicEdgeNote`, schema.ts). The validator rejects filler in summaries and shown sentences
  (`FILLER_WORDING`), and `tests/graph-ui.test.ts` greps every prerendered `dist/index.html` and
  `dist/knowledge/*/index.html`: 0 of 61 pages match. The aicoach summary is now "AI coaching as a topic. No
  project or role on this site covers it yet."
- #5: the bossku-superpowers claims on php, vue, typescript and docker and binaqi on aicoach are gone, in
  relatedProjectIds and usedIn.
- #6: all 14 pairs removed. The validator (with `projects`, used by vite.config.ts and tests) checks every
  relatedProjectIds entry, and every usedIn entry that names a project, against the project card: tech[] match,
  the project's own node, or a verbatim quote in `PROJECT_LINK_EVIDENCE` (marketplace, agentic, prompting, rag;
  quotes are verified). Alias map: only `Fiuu -> payments`. Laravel->PHP and Nuxt->Vue are deliberately NOT
  aliases: your list removes php-festivent and vue-binaqi, and those aliases would have allowed both.
  Strictness also removed ollama->bossku-superpowers and saas->binaqi/putra-ai (not on the card), plus the
  matching usedIn names.
  - **Nodes left with no project links** (they had some before): typescript, php, nodejs, rest, ollama, saas.
- #15: paragraph keys are index-based in KnowledgeNodePage.tsx and DetailPanel.tsx.
- `scripts/import-obsidian.ts` (the other worker's file) still calls `validateGraph(graph, { projectIds })`
  without `projects`, so imports skip the project-backing check. Adding `projects` there is a one-line follow-up.

## Versions (exact, package.json)

three 0.187.0, @react-three/fiber 9.8.2, @react-three/drei 10.7.9, r3f-forcegraph 1.1.1, three-forcegraph
1.43.6 (override), d3-force-3d 3.0.6 (override + direct), fuse.js 7.5.0, @types/three 0.187.0 (dev).

## Commands (final pass, all on the final tree)

| Command | Exit | Result |
|---|---|---|
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | clean |
| `npx vitest run` | 0 | 6 files, 92 tests passed (includes the other worker's foundation.test.tsx) |
| `npm run build` | 0 | prerendered 62 pages, sitemap with 61 urls |
| `PREVIEW_URL=http://127.0.0.1:4175 npx playwright test` (Edge) | 0 | 45 passed, 14 skipped (nginx and SHOTS-gated specs) |
| `npx playwright test e2e/graph.spec.ts --repeat-each=2` | 0 | 26/26 (flake check) |
| `SHOTS=1 npx playwright test e2e/graph-shots.spec.ts` | 0 | 2 passed, 12 shots |
| `docker build -f deploy/Dockerfile.git .` (working tree) | 0 | 3D chunks in the image, 0 filler pages |
| `docker build` with `git show HEAD:deploy/Dockerfile.git` | 0 | used for Lighthouse |
| `npm audit` | 0 | 0 vulnerabilities |
| OSV querybatch (8 new packages) / CISA KEV | - | no advisories / no matches |

The working-tree Dockerfile failed once mid-task (ENOENT `docs/revamp/audit/content-inventory.md`), while the
other worker's edit was in progress. It passed on the final run.

## Performance and Lighthouse

`docs/revamp/reports/graph-performance.md`. Real graph: stable in 516 ms, 155 draw calls, 10.5 MB heap.
1,000 synthetic nodes: 3.7 s to stable, 2,586 draw calls, 180 fps desktop, 40 fps at 4x CPU. Lighthouse mobile
(nginx image): home 100 / 99 / 100, `/?node=docker` 99 / 100, a node page 100, with A11y, BP and SEO at 100.
This needed one fix: the canvas now loads on demand (graph within 900 px), not on idle for every visit. That
took home TBT from up to 746 ms to 60-100 ms and transfer from 564 to 276 KiB.

## Screenshots

`docs/revamp/reports/graph-shots/` (1.4 MB): desktop 1440x900 overview, hover, selected-panel, search, filter,
explore; mobile 390x844 overview, selected-sheet, search, filter, explore, sheet-docker. Reviewed. Fixed
afterwards: graph too small, clusters overlapping, nodes filling the lens after a fly-in, search results
wrapping, mobile overview cropped, mobile toolbar overflowing, the sheet hiding the selected node.

## Deviations from the brief

1. URL scheme `/?node=<id>#star-map` (aliases `#knowledge?node=` and `#star-map?node=` are rewritten). A query
   never collides with Lenis's in-page anchor handling.
2. `/knowledge/<id>/` pages stay real pages (SEO and no-JS) and link to the graph ("See it in the Knowledge
   Universe"). They do not auto-redirect.
3. CanvasHost mounts on the home page only, and loads on demand instead of on idle (Lighthouse).
4. Crystals are a procedural octahedron, not `ice-crystal.glb`, so no model ships (NOT_SHIPPED_YET stays).
5. Labels are DOM (pooled spans) with screen-space picking, not raycasting through the shared canvas.
6. The stage reveal animates `[data-graph-bg]`, because a transform on the stage traps its controls under the
   canvas.
7. Browser back/forward walks selections. The panel's Back walks the in-panel trail, which history navigation
   does not rebuild.
8. `tests/content.test.tsx` proficiency regex now skips "95 connections" (a count, not a score).

## Files (mine)

New: `src/graph/*` (bridge, DetailPanel, forces, GraphScene, GraphView, KnowledgeGraph, labels, model, palette,
search, SearchBox, state, store, url, useUrlSync), `src/three/*` (CanvasHost, PersistentCanvas, capability,
registry, README.md), `src/store/quality.ts`, `src/components/ErrorBoundary.tsx`, `src/types/d3-force-3d.d.ts`,
`src/knowledge/graph.layout.json`, `scripts/build-graph-layout.ts`, `scripts/synthetic-graph.ts`,
`scripts/graph-perf.ts`, `tests/graph-ui.test.ts`, `e2e/graph.spec.ts`, `e2e/graph-shots.spec.ts`,
`docs/revamp/reports/graph-performance.md`, `docs/revamp/reports/graph-shots/`, this report.
Modified: `package.json`/`package-lock.json` (deps, overrides, two scripts), `src/knowledge/graph.json`,
`schema.ts`, `validate.ts`, `src/pages/KnowledgeNodePage.tsx`, `src/sections/Knowledge.tsx`, `src/App.tsx`,
`src/components/Icon.tsx`, `src/motion/sections.ts`, `src/styles.css`, `vite.config.ts`, `eslint.config.js`
and `.gitignore` (dist-perf), `tests/graph.test.ts`, `tests/content.test.tsx`, `e2e/site.spec.ts`.
I did not touch any file on the other worker's list or the dragon worker's list.

## For the coordinator

- **dist/ is tracked in git (98 files, since e834e533).** Every local build rewrites it, so it now holds this
  task's build. Before committing, decide whether to commit a fresh build or restore it
  (`git checkout -- dist` and remove the new hashed assets).
- The cleanup guard blocked `docker stop`, so these are still running (both `--rm`):
  `docker stop portfolio-graph-lh portfolio-graph-lh2`, then
  `docker rmi portfolio-graph-check:local 74125fcdbcb0`.
- I left PID 26396 (port 4174) and PID 3736 (port 4173, the other worker's preview) alone.

## Weakest part

Picking is screen-space against projected node centres, with an 8 px slack (22 px on touch). Dense overlaps at
overview zoom pick the front-most nearby node, not necessarily the one under the cursor's exact pixel. Labels
and zoom help, but a 1,000-node graph would need instancing plus GPU picking. The second risk is the e2e zoom
assertion: it reads label positions and assumes the first label is still placed after zooming. If it is not,
that check is skipped silently.
