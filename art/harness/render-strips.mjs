// Load GLBs in Microsoft Edge (Playwright, channel msedge), print each clip list and stats, and render
// a contact strip per clip (6 frames, three-quarter + side rows) to art/renders/strips/<model>-<clip>.png.
//   node art/harness/render-strips.mjs dragon dragon-mobile --strips=dragon [--clips=Walk,Run] [--expect=a,b,...]
// Playwright is borrowed from ../sepang-rush/node_modules when this repo has none.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
let playwright;
for (const p of [path.join(ROOT, 'node_modules', 'playwright'), path.resolve(ROOT, '..', 'sepang-rush', 'node_modules', 'playwright')]) {
  if (fs.existsSync(p)) { playwright = require(p); break; }
}
if (!playwright) throw new Error('playwright not found');

const args = process.argv.slice(2);
const opt = (k) => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1];
const models = args.filter((a) => !a.startsWith('--'));
const stripModels = (opt('strips') || '').split(',').filter(Boolean);
const onlyClips = (opt('clips') || '').split(',').filter(Boolean);
const expect = (opt('expect') || '').split(',').filter(Boolean);
const outDir = path.join(ROOT, 'art', 'renders', 'strips');
fs.mkdirSync(outDir, { recursive: true });

const server = await startServer(0);
const base = `http://127.0.0.1:${server.address().port}/art/harness/index.html`;
const browser = await playwright.chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = false;
try {
  for (const model of models) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    page.on('pageerror', (e) => { console.error(`[${model}] page error: ${e.message}`); failed = true; });
    await page.goto(`${base}?model=${model}&still=1`);
    await page.waitForFunction(() => window.harnessReady || window.harnessError, null, { timeout: 120000 });
    const err = await page.evaluate(() => window.harnessError);
    if (err) throw new Error(`${model}: ${err}`);
    const { clips, stats } = await page.evaluate(() => ({ clips: window.harness.clips, stats: window.harness.stats }));
    const names = clips.map((c) => c.name);
    console.log(`\n== ${model}.glb: ${clips.length} clips ==`);
    console.log(names.join(', '));
    console.log(`stats: ${JSON.stringify({ ...stats, bones: stats.bones.length, boneNames: stats.bones })}`);
    if (expect.length) {
      const same = [...names].sort().join() === [...expect].sort().join() && names.length === expect.length;
      const missing = expect.filter((n) => !names.includes(n));
      const extra = names.filter((n) => !expect.includes(n));
      console.log(`clip list equals the ${expect.length} required names: ${same ? 'YES' : 'NO'}${missing.length ? ` missing=${missing}` : ''}${extra.length ? ` extra=${extra}` : ''}`);
      if (!same) failed = true;
    }
    if (stripModels.includes(model)) {
      const report = {};
      for (const c of clips) {
        if (onlyClips.length && !onlyClips.includes(c.name)) continue;
        const res = await page.evaluate((n) => window.harness.renderStrip(n), c.name);
        const file = path.join(outDir, `${model}-${c.name}.png`);
        fs.writeFileSync(file, Buffer.from(res.png.split(',')[1], 'base64'));
        report[c.name] = res.metrics;
        const ys = res.metrics.map((m) => (m.minY * 1000).toFixed(1)).join(' ');
        console.log(`strip ${path.relative(ROOT, file)}  lowest y per frame (mm): ${ys}`);
      }
      if (!onlyClips.length) fs.writeFileSync(path.join(outDir, `${model}-floor-report.json`), JSON.stringify(report, null, 1));
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);
