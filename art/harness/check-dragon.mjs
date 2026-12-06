// Frame-by-frame checks of the exported dragon clips in Edge (Playwright, channel msedge):
//  - floor: lowest skinned vertex at every frame of the ground clips stays within ±3 mm of y = 0
//  - loops: first and last frame match (bones and morphs)
//  - chains: TakeOff->Fly, Fly->Land, Land->Idle, StandToSit->SitIdle->SitToStand->Idle,
//            SleepEnter->SleepIdle->WakeUp->Idle end and start poses match
//  - snapping: largest per-frame bone rotation step (degrees) per clip
//   node art/harness/check-dragon.mjs [dragon|dragon-mobile]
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

const server = await startServer(0);
const browser = await playwright.chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/art/harness/index.html?model=${model}&still=1`);
await page.waitForFunction(() => window.harnessReady, null, { timeout: 120000 });
const report = await page.evaluate(() => {
  const H = window.harness;
  const FPS = 30;
  const AIR = { TakeOff: [0.42, 99], Fly: [0, 99], Glide: [0, 99], Land: [0, 0.66], Celebrate: [0.36, 0.9] };
  const LOOPS = ['Idle', 'Walk', 'Run', 'Fly', 'Glide', 'SitIdle', 'SleepIdle', 'ReadBook'];
  const CHAINS = [['TakeOff', 'end', 'Fly', 'start'], ['Fly', 'start', 'Land', 'start'], ['Land', 'end', 'Idle', 'start'],
    ['StandToSit', 'end', 'SitIdle', 'start'], ['SitIdle', 'start', 'SitToStand', 'start'], ['SitToStand', 'end', 'Idle', 'start'],
    ['SleepEnter', 'end', 'SleepIdle', 'start'], ['SleepIdle', 'start', 'WakeUp', 'start'], ['WakeUp', 'end', 'Idle', 'start'],
    ['LookAround', 'end', 'Idle', 'start'], ['Yawn', 'end', 'Idle', 'start'], ['Stretch', 'end', 'Idle', 'start'],
    ['IceBreath', 'end', 'Idle', 'start'], ['Sneeze', 'end', 'Idle', 'start'], ['Celebrate', 'end', 'Idle', 'start'],
    ['HeadTilt', 'end', 'Idle', 'start'], ['Peek', 'end', 'Idle', 'start'], ['Wave', 'end', 'Idle', 'start']];
  const bones = [];
  const meshes = [];
  window.__root.traverse((o) => { if (o.isBone) bones.push(o); if (o.isMesh && o.morphTargetInfluences) meshes.push(o); });
  const snap = () => ({
    q: bones.map((b) => b.quaternion.clone()), p: bones.map((b) => b.position.clone()), s: bones.map((b) => b.scale.clone()),
    m: meshes.flatMap((m) => [...m.morphTargetInfluences]),
  });
  const diff = (a, b) => {
    let ang = 0, pos = 0, mor = 0, who = '';
    a.q.forEach((q, i) => { const d = THREEangle(q, b.q[i]); if (d > ang) { ang = d; who = bones[i].name; } });
    a.p.forEach((p, i) => { pos = Math.max(pos, p.distanceTo(b.p[i])); });
    a.m.forEach((v, i) => { mor = Math.max(mor, Math.abs(v - b.m[i])); });
    return { maxDeg: +ang.toFixed(3), worstBone: who, maxPosMm: +(pos * 1000).toFixed(3), maxMorph: +mor.toFixed(3) };
  };
  function THREEangle(q1, q2) { const d = Math.min(1, Math.abs(q1.dot(q2))); return 2 * Math.acos(d) * 180 / Math.PI; }
  const at = (name, where) => { const c = H.clips.find((x) => x.name === name); H.show(name, where === 'start' ? 0 : c.duration); return snap(); };
  const out = { floor: {}, loops: {}, chains: [], snapping: {} };
  for (const c of H.clips) {
    const n = Math.round(c.duration * FPS);
    let lo = Infinity, hi = -Infinity, prev = null, step = 0, stepBone = '', stepT = 0;
    for (let f = 0; f <= n; f++) {
      const t = Math.min(c.duration, f / FPS);
      H.show(c.name, t);
      const s = snap();
      if (prev) s.q.forEach((q, i) => { const d = THREEangle(q, prev.q[i]); if (d > step) { step = d; stepBone = bones[i].name; stepT = t; } });
      prev = s;
      const air = AIR[c.name] && t >= AIR[c.name][0] && t <= AIR[c.name][1];
      if (!air) { const y = H.minY(); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    }
    if (lo !== Infinity) out.floor[c.name] = { lowestMm: +(lo * 1000).toFixed(2), highestLowestMm: +(hi * 1000).toFixed(2), ok: lo > -0.003 && hi < 0.003 };
    out.snapping[c.name] = { maxStepDegPerFrame: +step.toFixed(2), bone: stepBone, t: +stepT.toFixed(3) };
  }
  for (const name of LOOPS) out.loops[name] = diff(at(name, 'start'), at(name, 'end'));
  for (const [a, wa, b, wb] of CHAINS) out.chains.push({ from: `${a}.${wa}`, to: `${b}.${wb}`, ...diff(at(a, wa), at(b, wb)) });
  return out;
});
await browser.close();
server.close();
const file = path.join(ROOT, 'art', 'renders', 'strips', `${model}-checks.json`);
fs.writeFileSync(file, JSON.stringify(report, null, 1));
const bad = [];
for (const [k, v] of Object.entries(report.floor)) if (!v.ok) bad.push(`floor ${k} ${v.lowestMm}..${v.highestLowestMm} mm`);
for (const [k, v] of Object.entries(report.loops)) if (v.maxDeg > 0.5 || v.maxMorph > 0.01) bad.push(`loop ${k} ${v.maxDeg} deg (${v.worstBone})`);
for (const c of report.chains) if (c.maxDeg > 1.0 || c.maxPosMm > 1 || c.maxMorph > 0.02) bad.push(`chain ${c.from}->${c.to} ${c.maxDeg} deg ${c.worstBone} ${c.maxPosMm} mm morph ${c.maxMorph}`);
console.log(`floor (ground frames, mm):`);
for (const [k, v] of Object.entries(report.floor)) console.log(`  ${k.padEnd(13)} ${String(v.lowestMm).padStart(7)} .. ${String(v.highestLowestMm).padStart(6)}  ${v.ok ? 'ok' : 'FAIL'}`);
console.log(`loops (first vs last frame): ${Object.entries(report.loops).map(([k, v]) => `${k} ${v.maxDeg}°/${v.maxMorph}`).join(', ')}`);
console.log(`chains:`);
for (const c of report.chains) console.log(`  ${c.from.padEnd(17)} -> ${c.to.padEnd(17)} ${c.maxDeg}° (${c.worstBone}) ${c.maxPosMm} mm morph ${c.maxMorph}`);
console.log(`largest per-frame rotation step:`);
for (const [k, v] of Object.entries(report.snapping)) console.log(`  ${k.padEnd(13)} ${String(v.maxStepDegPerFrame).padStart(6)}° ${v.bone} @${v.t}s`);
console.log(bad.length ? `PROBLEMS:\n  ${bad.join('\n  ')}` : 'all checks passed');
console.log(`report: ${path.relative(ROOT, file)}`);
process.exit(bad.length ? 1 : 0);
