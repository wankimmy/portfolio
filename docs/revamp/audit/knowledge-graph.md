# Knowledge graph — current state

Source of truth today: `src/lib/knowledgeData.js` (data) + `src/components/KnowledgeGraph.vue` (renderer and UI) + `src/lib/graphForce.js` (force layout) + `src/lib/brainShell.js` (the brain mesh). The live page renders the same data (the strings are all in the live bundle; see `content-inventory.md` §15).

Verified 2026-12-06 by importing the module in Node and by driving the live graph in Edge.

## 1. Shape of the data

| Measure | Value |
|---|---|
| Domains ("lobes") | 6 |
| Nodes | 60 |
| Edges | 125 |
| Edges with an unknown endpoint | 0 |
| Nodes with no edge | 0 |
| Max degree | 14 (`laravel`) |
| Next highest | `vue` 12, `agentic` 12, `docker` 10, `bosskuai` 10 |

Node record: `{ id, name, domain, level (0-100), size (1-3), years, usedIn: [names] }` (`knowledgeData.js:12-15`). Edge record: `[sourceId, targetId, weight 1-3]` (`knowledgeData.js:90-93`).

Two things in this file are **not** professional facts in the same sense as the page copy, and the rebuild must decide on each:

1. `level` and `years` are self-assessments ("Mastery Lv 95"). They have no source outside this file. The page shows them as "Lv" and "{n}+ years".
2. `usedIn` includes free-text project names not on the page ("This portfolio", "Everywhere", "Client work", "Govt projects", "Enterprise AI platforms", "AFED AI platform", "Laravel Horizon", "Product design", "Prototype"). Some name real work; some are labels. Do not invent project pages for them.

## 2. Domains

| key | Label | Colour | Rank | Region name | Blurb | Line |
|---|---|---|---|---|---|---|
| `frontend` | Frontend | `#4a90e2` | 0 | Occipital lobe | Vision. Everything people see and touch. | 4 |
| `backend` | Backend | `#d4af37` | 1 | Parietal lobe | Ties every signal together: systems, payments and data. | 5 |
| `ai` | AI & Agents | `#b48ee6` | 2 | Frontal lobe | Plans, decides and thinks ahead. The agents live here. | 6 |
| `iot` | IoT | `#4ec9b0` | 3 | Cerebellum | Movement and control: code that moves real things. | 7 |
| `devops` | DevOps | `#e2e8f0` | 4 | Temporal lobe | Memory: the databases and servers that keep everything stored and running. | 8 |
| `ventures` | Startups | `#e07a3a` | 5 | Brain stem | Drive: the instinct to keep building and shipping. | 9 |

## 3. Nodes

| # | id | Label | Group | Level | Size | Years | Used in | Degree | Line |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `vue` | Vue.js | frontend | 95 | 3 | 8 | Festivent; Bossku Superpowers; Binaqi; This portfolio | 12 | 18 |
| 2 | `nuxt` | Nuxt | frontend | 88 | 2 | 5 | Binaqi | 5 | 19 |
| 3 | `react` | React | frontend | 82 | 2 | 6 | Putra AI; MakanBuddy; Client work | 3 | 20 |
| 4 | `typescript` | TypeScript | frontend | 86 | 2 | 5 | Binaqi; Bossku Superpowers | 8 | 21 |
| 5 | `javascript` | JavaScript | frontend | 94 | 2 | 10 | Everywhere | 5 | 22 |
| 6 | `tailwind` | Tailwind | frontend | 90 | 2 | 5 | Binaqi; MakanBuddy; This portfolio | 5 | 23 |
| 7 | `bootstrap` | Bootstrap | frontend | 88 | 1 | 8 | Festivent | 3 | 24 |
| 8 | `threejs` | Three.js | frontend | 74 | 2 | 3 | This portfolio | 2 | 25 |
| 9 | `gsap` | GSAP | frontend | 78 | 1 | 3 | This portfolio | 2 | 26 |
| 10 | `figma` | Figma | frontend | 80 | 1 | 5 | Product design | 2 | 27 |
| 11 | `wordpress` | WordPress | frontend | 76 | 1 | 6 | Client sites | 2 | 28 |
| 12 | `laravel` | Laravel | backend | 96 | 3 | 9 | Festivent; Putra AI; MakanBuddy; Client systems | 14 | 31 |
| 13 | `php` | PHP | backend | 92 | 3 | 10 | Bossku Superpowers; Festivent; Most client work | 6 | 32 |
| 14 | `nodejs` | Node.js | backend | 85 | 2 | 6 | Bossku Superpowers; IoT bridges | 6 | 33 |
| 15 | `python` | Python | backend | 80 | 2 | 5 | Bossku Superpowers; AI tooling | 5 | 34 |
| 16 | `yii2` | Yii2 | backend | 78 | 1 | 4 | Govt projects | 1 | 35 |
| 17 | `rest` | REST APIs | backend | 94 | 2 | 9 | Payments; Festivent; Putra AI | 5 | 36 |
| 18 | `payments` | Fintech / Fiuu | backend | 90 | 3 | 6 | Fiuu | 5 | 37 |
| 19 | `fpx` | FPX / e-wallets | backend | 88 | 2 | 6 | Fiuu; Client checkouts | 2 | 38 |
| 20 | `queues` | Queues & jobs | backend | 86 | 1 | 6 | Laravel Horizon; Redis | 2 | 39 |
| 21 | `architecture` | System design | backend | 90 | 2 | 8 | Enterprise AI platforms | 5 | 40 |
| 22 | `claudecode` | Claude Code | ai | 92 | 2 | 2 | Bossku Superpowers | 1 | 43 |
| 23 | `codex` | Codex | ai | 85 | 2 | 2 | Bossku Superpowers | 1 | 44 |
| 24 | `cursor` | Cursor | ai | 88 | 2 | 2 | Daily driver; Bossku Superpowers | 3 | 45 |
| 25 | `agentic` | Agent workflows | ai | 90 | 3 | 2 | Bossku Superpowers; AFED AI platform | 12 | 46 |
| 26 | `llm` | LLM APIs | ai | 87 | 2 | 3 | Internal tools; Chat widgets | 6 | 47 |
| 27 | `ollama` | Ollama / local LLM | ai | 80 | 2 | 2 | Bossku Superpowers; This chat widget | 4 | 48 |
| 28 | `rag` | RAG / memory | ai | 82 | 2 | 2 | Bossku Superpowers; Enterprise AI | 3 | 49 |
| 29 | `evals` | Evals & guardrails | ai | 78 | 1 | 2 | Agent platforms | 1 | 50 |
| 30 | `aicoach` | AI coaching | ai | 76 | 1 | 1 | Binaqi | 3 | 51 |
| 31 | `prompting` | Prompt systems | ai | 84 | 1 | 3 | Bossku Superpowers; Client bots | 2 | 52 |
| 32 | `nodered` | Node-RED | iot | 86 | 2 | 6 | MSU training; Workshops | 5 | 55 |
| 33 | `rpi` | Raspberry Pi | iot | 84 | 2 | 7 | Workshops; Prototypes | 4 | 56 |
| 34 | `mqtt` | MQTT | iot | 80 | 2 | 5 | Sensor pipelines | 3 | 57 |
| 35 | `arduino` | Arduino | iot | 76 | 1 | 6 | Prototypes | 2 | 58 |
| 36 | `sensors` | Sensor networks | iot | 78 | 1 | 5 | IoT dashboards | 3 | 59 |
| 37 | `iotdash` | IoT dashboards | iot | 80 | 1 | 5 | Client IoT | 3 | 60 |
| 38 | `training` | IoT training | iot | 82 | 1 | 5 | MSU; Workshops | 2 | 61 |
| 39 | `docker` | Docker | devops | 90 | 3 | 6 | Bossku Superpowers; Putra AI; Client deploys | 10 | 64 |
| 40 | `aws` | AWS | devops | 84 | 2 | 6 | Client deploys | 2 | 65 |
| 41 | `nginx` | Nginx | devops | 86 | 2 | 7 | All VPS work | 5 | 66 |
| 42 | `cloudflare` | Cloudflare | devops | 83 | 1 | 5 | Every launch | 4 | 67 |
| 43 | `hostinger` | Hostinger / VPS | devops | 85 | 2 | 7 | Festivent; Putra AI | 6 | 68 |
| 44 | `mysql` | MySQL | devops | 92 | 2 | 10 | Festivent | 6 | 69 |
| 45 | `postgres` | PostgreSQL | devops | 88 | 2 | 7 | Bossku Superpowers | 2 | 70 |
| 46 | `redis` | Redis | devops | 82 | 2 | 5 | Queues / cache | 4 | 71 |
| 47 | `mariadb` | MariaDB | devops | 84 | 1 | 7 | Legacy clients | 1 | 72 |
| 48 | `mongodb` | MongoDB | devops | 72 | 1 | 4 | Prototypes | 1 | 73 |
| 49 | `sqlite` | SQLite | devops | 78 | 1 | 6 | Local tools | 1 | 74 |
| 50 | `git` | Git | devops | 93 | 2 | 10 | Everywhere | 2 | 75 |
| 51 | `ci` | CI / CD | devops | 80 | 1 | 5 | Release pipelines | 2 | 76 |
| 52 | `security` | OWASP / AppSec | devops | 82 | 2 | 4 | Certifications; Client audits | 3 | 77 |
| 53 | `festivent` | Festivent | ventures | 92 | 3 | 3 | Event marketplace | 7 | 80 |
| 54 | `bosskuai` | Bossku Superpowers | ventures | 90 | 3 | 1 | AI co-founder toolkit | 10 | 81 |
| 55 | `binaqi` | Binaqi | ventures | 88 | 3 | 1 | Islamic habits | 6 | 82 |
| 56 | `putraai` | Putra AI | ventures | 84 | 2 | 2 | B2B mini SaaS | 5 | 83 |
| 57 | `marketplace` | Marketplace UX | ventures | 86 | 1 | 3 | Festivent | 3 | 84 |
| 58 | `saas` | SaaS product | ventures | 85 | 1 | 3 | Putra AI; Binaqi | 4 | 85 |
| 59 | `leadership` | Eng. leadership | ventures | 88 | 2 | 6 | Fiuu; Teams | 5 | 86 |
| 60 | `scoping` | Product scoping | ventures | 87 | 1 | 7 | Client quests | 3 | 87 |

## 4. Edges

|---|---|---|---|---|
| 1 | Vue.js (`vue`) | Nuxt (`nuxt`) | 3 | 96 |
| 2 | Vue.js (`vue`) | Tailwind (`tailwind`) | 2 | 96 |
| 3 | Vue.js (`vue`) | TypeScript (`typescript`) | 2 | 96 |
| 4 | Vue.js (`vue`) | JavaScript (`javascript`) | 3 | 96 |
| 5 | Nuxt (`nuxt`) | Tailwind (`tailwind`) | 2 | 97 |
| 6 | Nuxt (`nuxt`) | TypeScript (`typescript`) | 2 | 97 |
| 7 | React (`react`) | TypeScript (`typescript`) | 2 | 97 |
| 8 | React (`react`) | Tailwind (`tailwind`) | 1 | 97 |
| 9 | JavaScript (`javascript`) | TypeScript (`typescript`) | 2 | 98 |
| 10 | Bootstrap (`bootstrap`) | JavaScript (`javascript`) | 2 | 98 |
| 11 | Three.js (`threejs`) | Vue.js (`vue`) | 2 | 98 |
| 12 | GSAP (`gsap`) | Vue.js (`vue`) | 2 | 99 |
| 13 | GSAP (`gsap`) | Three.js (`threejs`) | 1 | 99 |
| 14 | Figma (`figma`) | Tailwind (`tailwind`) | 1 | 99 |
| 15 | Figma (`figma`) | Vue.js (`vue`) | 1 | 99 |
| 16 | WordPress (`wordpress`) | PHP (`php`) | 2 | 100 |
| 17 | WordPress (`wordpress`) | JavaScript (`javascript`) | 1 | 100 |
| 18 | Laravel (`laravel`) | PHP (`php`) | 3 | 103 |
| 19 | Laravel (`laravel`) | MySQL (`mysql`) | 3 | 103 |
| 20 | Laravel (`laravel`) | Redis (`redis`) | 2 | 103 |
| 21 | Laravel (`laravel`) | REST APIs (`rest`) | 3 | 103 |
| 22 | Laravel (`laravel`) | Queues & jobs (`queues`) | 2 | 104 |
| 23 | PHP (`php`) | Yii2 (`yii2`) | 1 | 104 |
| 24 | PHP (`php`) | REST APIs (`rest`) | 2 | 104 |
| 25 | Node.js (`nodejs`) | JavaScript (`javascript`) | 2 | 104 |
| 26 | Node.js (`nodejs`) | TypeScript (`typescript`) | 1 | 105 |
| 27 | Python (`python`) | LLM APIs (`llm`) | 2 | 105 |
| 28 | REST APIs (`rest`) | Fintech / Fiuu (`payments`) | 2 | 105 |
| 29 | Fintech / Fiuu (`payments`) | Laravel (`laravel`) | 2 | 105 |
| 30 | Fintech / Fiuu (`payments`) | FPX / e-wallets (`fpx`) | 3 | 106 |
| 31 | FPX / e-wallets (`fpx`) | REST APIs (`rest`) | 2 | 106 |
| 32 | Queues & jobs (`queues`) | Redis (`redis`) | 3 | 106 |
| 33 | System design (`architecture`) | Laravel (`laravel`) | 2 | 106 |
| 34 | System design (`architecture`) | REST APIs (`rest`) | 2 | 107 |
| 35 | System design (`architecture`) | Docker (`docker`) | 1 | 107 |
| 36 | Vue.js (`vue`) | Laravel (`laravel`) | 3 | 110 |
| 37 | Nuxt (`nuxt`) | Laravel (`laravel`) | 1 | 110 |
| 38 | React (`react`) | Node.js (`nodejs`) | 1 | 110 |
| 39 | Bootstrap (`bootstrap`) | Laravel (`laravel`) | 2 | 110 |
| 40 | Claude Code (`claudecode`) | Agent workflows (`agentic`) | 3 | 113 |
| 41 | Codex (`codex`) | Agent workflows (`agentic`) | 2 | 113 |
| 42 | Cursor (`cursor`) | Agent workflows (`agentic`) | 3 | 113 |
| 43 | LLM APIs (`llm`) | Agent workflows (`agentic`) | 3 | 114 |
| 44 | Ollama / local LLM (`ollama`) | LLM APIs (`llm`) | 3 | 114 |
| 45 | Ollama / local LLM (`ollama`) | Agent workflows (`agentic`) | 2 | 114 |
| 46 | RAG / memory (`rag`) | Agent workflows (`agentic`) | 2 | 114 |
| 47 | RAG / memory (`rag`) | LLM APIs (`llm`) | 2 | 115 |
| 48 | Evals & guardrails (`evals`) | Agent workflows (`agentic`) | 2 | 115 |
| 49 | Prompt systems (`prompting`) | LLM APIs (`llm`) | 2 | 115 |
| 50 | Prompt systems (`prompting`) | Agent workflows (`agentic`) | 2 | 115 |
| 51 | AI coaching (`aicoach`) | LLM APIs (`llm`) | 2 | 116 |
| 52 | AI coaching (`aicoach`) | Agent workflows (`agentic`) | 1 | 116 |
| 53 | Python (`python`) | Agent workflows (`agentic`) | 2 | 116 |
| 54 | Python (`python`) | Ollama / local LLM (`ollama`) | 1 | 116 |
| 55 | Agent workflows (`agentic`) | Node.js (`nodejs`) | 2 | 117 |
| 56 | Cursor (`cursor`) | TypeScript (`typescript`) | 1 | 117 |
| 57 | Node-RED (`nodered`) | MQTT (`mqtt`) | 3 | 120 |
| 58 | Raspberry Pi (`rpi`) | MQTT (`mqtt`) | 2 | 120 |
| 59 | Raspberry Pi (`rpi`) | Node-RED (`nodered`) | 2 | 120 |
| 60 | Arduino (`arduino`) | Sensor networks (`sensors`) | 2 | 120 |
| 61 | MQTT (`mqtt`) | Sensor networks (`sensors`) | 3 | 121 |
| 62 | Sensor networks (`sensors`) | IoT dashboards (`iotdash`) | 2 | 121 |
| 63 | Node-RED (`nodered`) | IoT dashboards (`iotdash`) | 2 | 121 |
| 64 | IoT training (`training`) | Node-RED (`nodered`) | 2 | 122 |
| 65 | IoT training (`training`) | Raspberry Pi (`rpi`) | 2 | 122 |
| 66 | Arduino (`arduino`) | Raspberry Pi (`rpi`) | 1 | 122 |
| 67 | Node-RED (`nodered`) | Node.js (`nodejs`) | 2 | 123 |
| 68 | IoT dashboards (`iotdash`) | Vue.js (`vue`) | 1 | 123 |
| 69 | Docker (`docker`) | AWS (`aws`) | 2 | 126 |
| 70 | Docker (`docker`) | Nginx (`nginx`) | 2 | 126 |
| 71 | Docker (`docker`) | CI / CD (`ci`) | 2 | 126 |
| 72 | AWS (`aws`) | Cloudflare (`cloudflare`) | 1 | 126 |
| 73 | Nginx (`nginx`) | Cloudflare (`cloudflare`) | 2 | 127 |
| 74 | Nginx (`nginx`) | Hostinger / VPS (`hostinger`) | 2 | 127 |
| 75 | Hostinger / VPS (`hostinger`) | Cloudflare (`cloudflare`) | 1 | 127 |
| 76 | MySQL (`mysql`) | PostgreSQL (`postgres`) | 2 | 128 |
| 77 | MySQL (`mysql`) | MariaDB (`mariadb`) | 2 | 128 |
| 78 | Redis (`redis`) | PostgreSQL (`postgres`) | 1 | 128 |
| 79 | Redis (`redis`) | MySQL (`mysql`) | 1 | 128 |
| 80 | MongoDB (`mongodb`) | Node.js (`nodejs`) | 1 | 129 |
| 81 | SQLite (`sqlite`) | Python (`python`) | 1 | 129 |
| 82 | Git (`git`) | Docker (`docker`) | 2 | 129 |
| 83 | Git (`git`) | CI / CD (`ci`) | 2 | 129 |
| 84 | OWASP / AppSec (`security`) | Laravel (`laravel`) | 2 | 130 |
| 85 | OWASP / AppSec (`security`) | Nginx (`nginx`) | 1 | 130 |
| 86 | OWASP / AppSec (`security`) | Cloudflare (`cloudflare`) | 1 | 130 |
| 87 | Docker (`docker`) | Laravel (`laravel`) | 2 | 131 |
| 88 | Docker (`docker`) | PHP (`php`) | 1 | 131 |
| 89 | Hostinger / VPS (`hostinger`) | MySQL (`mysql`) | 2 | 131 |
| 90 | Hostinger / VPS (`hostinger`) | Nginx (`nginx`) | 2 | 131 |
| 91 | Festivent (`festivent`) | Laravel (`laravel`) | 3 | 134 |
| 92 | Festivent (`festivent`) | Bootstrap (`bootstrap`) | 2 | 134 |
| 93 | Festivent (`festivent`) | MySQL (`mysql`) | 2 | 134 |
| 94 | Festivent (`festivent`) | Hostinger / VPS (`hostinger`) | 2 | 135 |
| 95 | Festivent (`festivent`) | Marketplace UX (`marketplace`) | 3 | 135 |
| 96 | Festivent (`festivent`) | Fintech / Fiuu (`payments`) | 1 | 135 |
| 97 | Bossku Superpowers (`bosskuai`) | Agent workflows (`agentic`) | 3 | 136 |
| 98 | Bossku Superpowers (`bosskuai`) | PHP (`php`) | 2 | 136 |
| 99 | Bossku Superpowers (`bosskuai`) | Python (`python`) | 2 | 136 |
| 100 | Bossku Superpowers (`bosskuai`) | Vue.js (`vue`) | 2 | 137 |
| 101 | Bossku Superpowers (`bosskuai`) | TypeScript (`typescript`) | 1 | 137 |
| 102 | Bossku Superpowers (`bosskuai`) | Docker (`docker`) | 2 | 137 |
| 103 | Bossku Superpowers (`bosskuai`) | Ollama / local LLM (`ollama`) | 2 | 138 |
| 104 | Bossku Superpowers (`bosskuai`) | RAG / memory (`rag`) | 2 | 138 |
| 105 | Bossku Superpowers (`bosskuai`) | Cursor (`cursor`) | 2 | 138 |
| 106 | Binaqi (`binaqi`) | Nuxt (`nuxt`) | 3 | 139 |
| 107 | Binaqi (`binaqi`) | Vue.js (`vue`) | 2 | 139 |
| 108 | Binaqi (`binaqi`) | TypeScript (`typescript`) | 2 | 139 |
| 109 | Binaqi (`binaqi`) | Tailwind (`tailwind`) | 2 | 140 |
| 110 | Binaqi (`binaqi`) | AI coaching (`aicoach`) | 3 | 140 |
| 111 | Binaqi (`binaqi`) | SaaS product (`saas`) | 2 | 140 |
| 112 | Putra AI (`putraai`) | Laravel (`laravel`) | 2 | 141 |
| 113 | Putra AI (`putraai`) | Docker (`docker`) | 2 | 141 |
| 114 | Putra AI (`putraai`) | Hostinger / VPS (`hostinger`) | 2 | 141 |
| 115 | Putra AI (`putraai`) | SaaS product (`saas`) | 3 | 142 |
| 116 | Putra AI (`putraai`) | System design (`architecture`) | 1 | 142 |
| 117 | Eng. leadership (`leadership`) | System design (`architecture`) | 2 | 145 |
| 118 | Eng. leadership (`leadership`) | Product scoping (`scoping`) | 2 | 145 |
| 119 | Eng. leadership (`leadership`) | Fintech / Fiuu (`payments`) | 1 | 145 |
| 120 | Product scoping (`scoping`) | SaaS product (`saas`) | 1 | 146 |
| 121 | Product scoping (`scoping`) | Marketplace UX (`marketplace`) | 1 | 146 |
| 122 | Marketplace UX (`marketplace`) | Vue.js (`vue`) | 1 | 146 |
| 123 | SaaS product (`saas`) | Docker (`docker`) | 1 | 147 |
| 124 | Festivent (`festivent`) | Eng. leadership (`leadership`) | 1 | 147 |
| 125 | Bossku Superpowers (`bosskuai`) | Eng. leadership (`leadership`) | 1 | 147 |

## 5. What the graph UI lets a visitor do

Verified by driving the live page in Edge (`#star-map`), plus reading `KnowledgeGraph.vue`.

| Interaction | What happens | Source |
|---|---|---|
| Look at it | The brain sways slowly about the side view while nothing is hovered, focused or dragging | `KnowledgeGraph.vue:170,437-440` |
| Hover a node | Unrelated nodes dim, tooltip shows `{name}` and `{domain label} · Lv {level}` | `KnowledgeGraph.vue:58-66,545-570` |
| Click a node | Camera flies to it; right-hand panel opens with kicker (domain label), title (node name), `Mastery Lv {level}`, `Years {years}+`, `Used in: …`, then `- {neighbour name}` lines | `KnowledgeGraph.vue:85-111,881-893,941-958` |
| Click a brain region (canvas) | Zooms to that lobe; region panel shows region name, blurb, and chips of its nodes sorted by level | `KnowledgeGraph.vue:69-83,652-677,955-962` |
| Click a legend chip (`Frontend` … `Startups`) | Same as clicking the region; `aria-pressed` reflects the state | `KnowledgeGraph.vue:10-23,675-681` |
| Click a node chip inside a region panel | Focuses that node, and the panel grows a `← {region}` back button | `KnowledgeGraph.vue:76-82,86-88` |
| Drag a node | Pins it and moves it in a plane facing the camera; the force simulation reacts | `KnowledgeGraph.vue:778-817` |
| Drag empty space | Orbits the camera (yaw/pitch), auto-rotate pauses while dragging | `KnowledgeGraph.vue:810-830` |
| Pinch (touch) | Zoom, clamped 0.45×–2.4× | `KnowledgeGraph.vue:189-195,704-720` |
| Wheel | **Not handled** — there is no `wheel` listener, so the page scrolls and the graph does not zoom | grep: no `wheel` in the component |
| Esc | Closes the node/region panel and returns the camera home | `KnowledgeGraph.vue:690-692,899-907` |
| Close button (`×`) | Same as Esc | `KnowledgeGraph.vue:70,89` |
| Nothing focused | Panel is absent; the legend stays | template `v-if` |

Not present, and worth noting for the rebuild's brief (§15 asks for deep links, search, filters, accessible alternative navigation):

- **No deep links.** Nothing reads or writes `location.hash` per node; a visitor cannot link to a node, and no node has a URL.
- **No search box, no filter beyond the six lobes.**
- **No text alternative for the graph.** The only DOM text is the `aria-hidden` node labels (`KnowledgeGraph.vue:48`) and the legend; a screen-reader user gets the section heading, six legend buttons, six region buttons (`aria-label="Zoom into the {region}: {label}"`), and whatever panel they open by keyboard — but there are no keyboard controls to move between nodes. Nodes are reachable only through a lobe's chip list.
- **No indexable per-node HTML.** All 60 nodes exist only inside canvas + `aria-hidden` spans.

## 6. Rendering notes that affect the rebuild

- 3D via `three` only; no `react-force-graph` / `r3f-forcegraph` today. A custom force layout in `src/lib/graphForce.js`.
- The renderer is initialised lazily by `IntersectionObserver` at 15% visibility (`KnowledgeGraph.vue:925-940`), and the scene stops rendering while off stage (`App.vue:96-110`).
- The star map owns a second WebGL canvas, separate from the dragon world. On entering `star-map`, the world canvas is hidden (`App.vue:96-110`).
- Reduced motion: auto-rotation off and the force simulation settles in 720 steps instead of 560 (`KnowledgeGraph.vue:196,359,437`).
- Node radius is `(0.22 + degree/maxDegree * 0.38)` scaled by 2.35; colour comes from the domain (`KnowledgeGraph.vue:196,365-380`).
- Device pixel ratio capped at 1.8 (`KnowledgeGraph.vue:338`).

## 7. Data quality flags

| Flag | Detail |
|---|---|
| Duplicate concept names | `Fintech / Fiuu` (backend) and `Festivent` (ventures) are separate node families from the projects section — a visitor reading both will see Fiuu as a skill and Fiuu as an employer. Keep the distinction deliberate. |
| `Bossku Superpowers` appears twice | Node `bosskuai` (ventures, level 90) and project 6.3. Same entity, two places. |
| `Binaqi`, `Festivent`, `Putra AI` likewise | Node + project card. |
| `usedIn` free text | See §1. |
| Mixed truth value | `level`/`years` are self-rated; `usedIn` names are evidence-ish. If the rebuild publishes these as structured claims, they need the owner's sign-off. |
| No schema | Plain JS arrays; nothing validates ids, no `zod`-style contract. The new typed JSON should add one (brief §15). |
