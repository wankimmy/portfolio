// Tiny static file server for the verification harness (no dependencies).
// Serves the repo root so the page can import /node_modules/three and load /public/models/*.glb.
//   node art/harness/serve.mjs [port]   ->  http://127.0.0.1:<port>/art/harness/index.html?model=dragon
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp',
  '.wasm': 'application/wasm', '.css': 'text/css',
};

const FALLBACK_MODULES = path.resolve(ROOT, '..', 'sepang-rush', 'node_modules');

export function startServer(port = 0) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const rel = decodeURIComponent(url.pathname);
    let file = path.normalize(path.join(ROOT, rel));
    // When this repo has no `three` installed, fall back to the sibling sepang-rush checkout.
    if (rel.startsWith('/node_modules/') && !fs.existsSync(file)) {
      const alt = path.normalize(path.join(FALLBACK_MODULES, rel.slice('/node_modules/'.length)));
      if (alt.startsWith(FALLBACK_MODULES + path.sep) && fs.existsSync(alt)) file = alt;
    }
    // Separator-suffixed prefixes, so an encoded `..\` cannot reach sibling folders such as ../portfolio-video.
    const inRoot = file.startsWith(ROOT + path.sep) || file.startsWith(FALLBACK_MODULES + path.sep);
    if (!inRoot || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await startServer(Number(process.argv[2] || 5199));
  console.log(`harness: http://127.0.0.1:${server.address().port}/art/harness/index.html?model=dragon`);
}
