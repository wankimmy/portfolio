// Look-at rig proof for the dragon (Edge via Playwright, channel msedge): measures the bind-pose local
// axes of neck, head, eye_L and eye_R in three.js, checks them against dragon.lookAt.axes in
// art/manifest/animations.json, and renders 9 head-plus-eye poses at the limits from SitIdle to
// art/renders/strips/<model>-LookAtRig.png.
//   node art/harness/render-lookat.mjs [dragon|dragon-mobile]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const pwPath = [path.join(ROOT, 'node_modules', 'playwright'), path.resolve(ROOT, '..', 'sepang-rush', 'node_modules', 'playwright')].find((p) => fs.existsSync(p));
const playwright = require(pwPath);
const model = process.argv[2] || 'dragon';
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'art', 'manifest', 'animations.json'), 'utf8'));
const look = manifest.dragon.lookAt;
const L = look.limits_deg;

const Y = L.head_neck.yaw, UP = L.head_neck.up, DN = L.head_neck.down, E = L.eyes.yaw, EP = L.eyes.pitch;
// yaw + = toward the dragon's left (+X); seen from the front three-quarter that is the viewer's right.
const poses = [
  { label: 'up-right (dragon)', yaw: -Y, pitch: UP, eyeYaw: -E, eyePitch: EP },
  { label: 'up', yaw: 0, pitch: UP, eyeYaw: 0, eyePitch: EP },
  { label: 'up-left (dragon)', yaw: Y, pitch: UP, eyeYaw: E, eyePitch: EP },
  { label: `right ${Y}°`, yaw: -Y, pitch: 0, eyeYaw: -E, eyePitch: 0 },
  { label: 'centre (SitIdle)', yaw: 0, pitch: 0, eyeYaw: 0, eyePitch: 0 },
  { label: `left ${Y}°`, yaw: Y, pitch: 0, eyeYaw: E, eyePitch: 0 },
  { label: 'down-right (dragon)', yaw: -Y, pitch: -DN, eyeYaw: -E, eyePitch: -EP },
  { label: `down ${DN}°`, yaw: 0, pitch: -DN, eyeYaw: 0, eyePitch: -EP },
  { label: 'down-left (dragon)', yaw: Y, pitch: -DN, eyeYaw: E, eyePitch: -EP },
];

const server = await startServer(0);
const browser = await playwright.chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = [];
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.on('pageerror', (e) => bad.push(`page error: ${e.message}`));
  await page.goto(`http://127.0.0.1:${server.address().port}/art/harness/index.html?model=${model}&still=1`);
  await page.waitForFunction(() => window.harnessReady || window.harnessError, null, { timeout: 120000 });
  const res = await page.evaluate((args) => window.harness.renderPoses(args), {
    poses, split: look.split, title: `${model} · look-at limits from SitIdle (neck ${look.split.neck * 100}% / head ${look.split.head * 100}%, eyes ±${E}°)`,
  });
  const file = path.join(ROOT, 'art', 'renders', 'strips', `${model}-LookAtRig.png`);
  fs.writeFileSync(file, Buffer.from(res.png.split(',')[1], 'base64'));
  console.log(`measured bind-pose axes (three.js: +Y up, +Z forward, +X the dragon's left):`);
  for (const [b, a] of Object.entries(res.axes)) {
    console.log(`  ${b.padEnd(6)} up ${a.up.axis} (${a.up.dot})  forward ${a.forward.axis} (${a.forward.dot})  left ${a.left.axis} (${a.left.dot})`);
    const doc = look.axes && look.axes[b];
    if (!doc) bad.push(`manifest dragon.lookAt.axes.${b} missing`);
    else if (doc.up !== a.up.axis || doc.forward !== a.forward.axis) bad.push(`${b}: manifest says up ${doc.up} forward ${doc.forward}, measured up ${a.up.axis} forward ${a.forward.axis}`);
    if (a.up.dot < 0.9 || a.forward.dot < 0.9) bad.push(`${b}: local axes are not close to world up/forward (dots ${a.up.dot}, ${a.forward.dot})`);
  }
  console.log(`strip ${path.relative(ROOT, file)}`);
} finally {
  await browser.close();
  server.close();
}
console.log(bad.length ? `PROBLEMS:\n  ${bad.join('\n  ')}` : 'look-at axes match the manifest');
process.exit(bad.length ? 1 : 0);
