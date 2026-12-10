# safwanhakim.com

Portfolio of Safwan Hakim, Software Tech Lead and Senior Full-Stack and AI Engineer.
React 19 + TypeScript (strict), Vite, Tailwind CSS 4, Zustand, GSAP ScrollTrigger + Lenis. Every page is
prerendered to static HTML and served by nginx, so the content is readable without JavaScript.

Design rules: `.bossku/DESIGN.md`. Revamp brief and audit: `docs/revamp/`.

## Commands

Node 24 or newer (the scripts in `scripts/` run with Node's built-in TypeScript support).

```bash
npm ci
npm run dev         # Vite dev server on :5173 (the chat goes through the dev proxy)
npm run lint        # ESLint (typescript-eslint, react-hooks, jsx-a11y)
npm run typecheck   # tsc --noEmit
npm test            # Vitest: graph validator, content invariants, chat prompt, Obsidian importer
npm run build       # client build + SSR build + prerender (/, /knowledge/<id>/, 404, sitemap.xml)
npm run e2e         # Playwright in the installed Microsoft Edge against `vite preview` (run build first)
```

`/knowledge/<id>/` pages are prerendered by `npm run build`: they only exist after a build, so test them with
`npm run build && npm run preview` (or the Docker image). `vite` dev serves only `/` — `/knowledge/laravel/`
is a 404 there, which is expected, not a bug.

Extra Playwright runs:

```bash
# against the production nginx image
docker build -f deploy/Dockerfile.git -t portfolio-revamp-check .
docker run --rm -d -p 8089:80 --name portfolio-revamp-check portfolio-revamp-check
NGINX_BASE_URL=http://127.0.0.1:8089 PREVIEW_URL=http://127.0.0.1:8089 npx playwright test e2e/nginx.spec.ts

# screenshots and motion evidence into docs/revamp/reports/foundation-shots/
SHOTS=1 npx playwright test e2e/screenshots.spec.ts e2e/motion-shots.spec.ts
```

`dist/` is tracked: run `npm run build` before committing source changes.

## Where things live

| Path | What |
|---|---|
| `src/content/*.ts` | every fact on the site (jobs, projects, services, prices, certificates, contacts) |
| `src/knowledge/graph.json` | the Knowledge Universe (60 nodes); `schema.ts`, `validate.ts` |
| `src/sections/`, `src/pages/` | page sections and the home, knowledge node and 404 pages |
| `src/motion/` | Lenis smooth scroll (`scroll.ts`, one shared loop) and per-section scroll motion |
| `src/seo/head.ts` | titles, descriptions, canonical, Open Graph, Twitter, JSON-LD, sitemap |
| `scripts/prerender.ts` | writes the static pages after the two Vite builds |
| `scripts/import-obsidian.ts` | merges `public: true` Obsidian notes into the graph (`docs/revamp/knowledge-publishing.md`) |
| `nginx.conf` | static site, real 404, security headers, the chat proxy |
| `server/` | the chat guard (njs in nginx, and the Vite dev proxy) |

## AI chat

The chat widget streams replies from [Ollama Cloud](https://ollama.com) (model `mimo-v2.6-flash`). The browser
only calls `/api/ollama/chat` and sends only the recent turns (`{messages}`). The system prompt, the model and the
API key are all added server side, so a direct call cannot bring its own prompt, model or options:

- `server/chat-guard.js` is the one guard for both servers: every message must be a `user` or `assistant` turn
  (any other role, or a last turn that is not a non-blank user message, is a 400), only role and content are kept,
  the last 12 turns stay (each cut to 2,000 code points), the server's system prompt goes first and a short server
  reminder goes right before the visitor's last turn. The model and the output cap (`num_predict` 500) are pinned.
  A bad body gets a 400 and never reaches Ollama.
- Prod: nginx runs the guard with njs (`nginx.conf`, `deploy/nginx-main.conf`), then an internal location adds the
  key via envsubst and streams the reply back. It passes none of the visitor's headers on and verifies
  ollama.com's certificate (a failed check is a 502). The per-visitor and site-wide rate limits, the Origin check,
  the 64k body cap and POST-only stay in front of it.
- Dev: `vite` and `vite preview` run the same guard (`server/dev-chat-proxy.ts`) and add the key from `.env`
  (`OLLAMA_API_KEY=...`, copy `.env.example`). Like nginx, they answer only the exact path, need a local or site
  Origin (`localhost`/`127.0.0.1` on 5173 or 4173), limit each address to 15 calls a minute and cap the body at
  64k. `docker compose` publishes the dev server on 127.0.0.1 only.

Without a key the widget shows a WhatsApp fallback. The assistant's facts are built from `src/content`
(`src/lib/chatPrompt.ts`), so it cannot say anything the site does not. `npm run build` writes that prompt and the reminder to
`server/system-prompt.js` for nginx (`scripts/build-chat-prompt.ts`); it is generated, never committed. The bot
answers only about Safwan, his work, services, prices and hiring, and declines code and tech tutorials.

## Deploy to the VPS

GitHub Actions builds the production Docker image for PRs and pushes to `main`.
Every passing `main` build deploys automatically (the `production` environment allows `main` only): the VPS
fast-forwards `/docker/portfolio/src` to the tested commit, builds the image and checks
container health. Actions then checks `https://safwanhakim.com/health`.
If the SSH connection drops, the server continues through the health check and
rolls back if needed. The server log is `/docker/portfolio/src/.git/portfolio-deploy.log`.

Keep `DEPLOY_HOST`, `DEPLOY_SSH_KEY` and `DEPLOY_KNOWN_HOSTS` in the GitHub `production`
environment. The VPS reads the runtime chat key from `/docker/portfolio/.env`.
To switch to a retained image, run `scripts/server-deploy.sh 'rollback <tag>'` from the VPS checkout.
For a manual upload if GitHub Actions is unavailable, use `scripts/deploy-vps.sh`
with an administrator SSH key after any CI deploy has finished.
