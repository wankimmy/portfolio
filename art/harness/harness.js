// Character verification harness (three.js, same light set-up as the site: white, soft key, fill, rim,
// contact shadow). Query: ?model=dragon&clip=Walk&t=0.5   (model = file name in /public/models)
// Playwright drives window.harness.renderStrip(clip) to make contact strips; see render-strips.mjs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const q = new URLSearchParams(location.search);
const modelName = q.get('model') || 'dragon';
const src = q.get('src') || `/public/models/${modelName}.glb`;
const info = document.getElementById('info');
const canvas = document.getElementById('view');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0xffffff, 1);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xffffff);
scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ee, 1.35));
const key = new THREE.DirectionalLight(0xffffff, 2.1);
key.position.set(-1.2, 2.2, 1.6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = key.shadow.camera.bottom = -0.8;
key.shadow.camera.right = key.shadow.camera.top = 0.8;
key.shadow.radius = 6;
key.shadow.bias = -0.0005;
scene.add(key);
const fill = new THREE.DirectionalLight(0xf2f6ff, 0.55);
fill.position.set(1.6, 0.8, 1.2);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xe8f1ff, 1.1);
rim.position.set(0.6, 1.4, -1.8);
scene.add(rim);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.16 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 20);
// Per-character framing (the wizard is about 1.0 m tall, the dragon about 0.55 m).
const baseName = modelName.replace(/-mobile$/, '');
const FRAME = { wizard: { y: 0.52, dist: 2.9 } }[baseName] || { y: 0.3, dist: 2.2 };
function aim(yawDeg, elevDeg = 8, dist = FRAME.dist, target = new THREE.Vector3(0, FRAME.y, 0)) {
  const y = THREE.MathUtils.degToRad(yawDeg), e = THREE.MathUtils.degToRad(elevDeg);
  camera.position.set(Math.sin(y) * Math.cos(e) * dist, target.y + Math.sin(e) * dist, Math.cos(y) * Math.cos(e) * dist);
  camera.lookAt(target);
}

let root, mixer, clips = [], skinned = [];
const v = new THREE.Vector3();

function show(name, t) {
  const clip = clips.find((c) => c.name === name);
  if (!clip) throw new Error(`no clip ${name}`);
  mixer.stopAllAction();
  const action = mixer.clipAction(clip);
  action.reset();
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  action.time = Math.min(Math.max(t, 0), clip.duration);
  mixer.update(0);
  syncProps(name, t);
  root.updateMatrixWorld(true);
  return clip;
}

// Props attached at the character's sockets (prop origin and axes = socket origin and axes).
// clipFor maps a character clip to [prop clip, start time in s, or 'end' to hold the last frame].
const PROPS = {
  wizard: [
    { socket: 'staff_socket', model: 'staff' },
    { socket: 'book_socket', model: 'spellbook',
      clipFor: { ReadBook: ['Open', 'end'], TurnPage: ['TurnPage', 10 / 30], CloseBook: ['Close', 3 / 30] } },
  ],
};
const props = [];

async function attachProps(loader) {
  for (const p of PROPS[baseName] || []) {
    const socket = root.getObjectByName(p.socket);
    if (!socket) throw new Error(`socket ${p.socket} missing`);
    const gltf = await loader.loadAsync(`/public/models/${p.model}.glb`);
    gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    socket.add(gltf.scene);
    const pm = gltf.animations.length ? new THREE.AnimationMixer(gltf.scene) : null;
    props.push({ ...p, scene: gltf.scene, mixer: pm, clips: gltf.animations });
  }
}

function syncProps(name, t) {
  for (const p of props) {
    if (!p.mixer) continue;
    p.mixer.stopAllAction();
    const spec = p.clipFor && p.clipFor[name];
    if (!spec) { p.mixer.update(0); continue; }   // rest pose (book closed)
    const clip = p.clips.find((c) => c.name === spec[0]);
    const a = p.mixer.clipAction(clip);
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.play();
    a.time = spec[1] === 'end' ? clip.duration : Math.min(Math.max(t - spec[1], 0), clip.duration);
    p.mixer.update(0);
  }
}

function minY() {
  let lo = Infinity;
  for (const m of skinned) {
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      m.getVertexPosition(i, v);
      v.applyMatrix4(m.matrixWorld);
      if (v.y < lo) lo = v.y;
    }
  }
  return lo;
}

function renderStrip(name, n = 6, cellW = 300, cellH = 330) {
  const clip = clips.find((c) => c.name === name);
  const views = [[30, 8], [90, 4]];   // three-quarter front, side
  const W = cellW * n, H = cellH * views.length;
  renderer.setSize(W, H, false);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  camera.aspect = cellW / cellH;
  camera.updateProjectionMatrix();
  renderer.setScissorTest(true);
  const metrics = [];
  for (let i = 0; i < n; i++) {
    const t = clip.duration * i / (n - 1);
    show(name, t);
    metrics.push({ t: +t.toFixed(3), minY: +minY().toFixed(4) });
    views.forEach(([yaw, el], r) => {
      aim(yaw, el);
      const y = H - (r + 1) * cellH;
      renderer.setViewport(i * cellW, y, cellW, cellH);
      renderer.setScissor(i * cellW, y, cellW, cellH);
      renderer.render(scene, camera);
    });
  }
  renderer.setScissorTest(false);
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H + 28;
  const g = out.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(canvas, 0, 28);
  g.fillStyle = '#17233d';
  g.font = '600 15px Poppins, Arial, sans-serif';
  g.fillText(`${modelName} · ${name} · ${clip.duration.toFixed(2)} s`, 10, 19);
  g.font = '12px Arial, sans-serif';
  metrics.forEach((m, i) => {
    g.fillStyle = Math.abs(m.minY) > 0.003 ? '#c0392b' : '#64748b';
    g.fillText(`t=${m.t.toFixed(2)}s  lowest y=${(m.minY * 1000).toFixed(1)} mm`, i * cellW + 8, H + 22);
  });
  return { png: out.toDataURL('image/png'), metrics, duration: clip.duration };
}

function resize() {
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  camera.aspect = canvas.clientWidth / canvas.clientHeight;
  camera.updateProjectionMatrix();
}

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
loader.load(src, async (gltf) => {
  root = gltf.scene;
  root.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; }
    if (o.isSkinnedMesh) skinned.push(o);
  });
  scene.add(root);
  clips = gltf.animations;
  mixer = new THREE.AnimationMixer(root);
  const stats = { meshes: 0, triangles: 0, materials: new Set(), bones: new Set(), morphs: [] };
  root.traverse((o) => {
    if (o.isMesh) {
      stats.meshes++;
      const g = o.geometry;
      stats.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => stats.materials.add(m.name));
      if (o.morphTargetDictionary) stats.morphs.push(...Object.keys(o.morphTargetDictionary));
    }
    if (o.isSkinnedMesh) o.skeleton.bones.forEach((b) => stats.bones.add(b.name));
  });
  window.__root = root;
  window.harness = {
    clips: clips.map((c) => ({ name: c.name, duration: +c.duration.toFixed(4) })),
    stats: { meshes: stats.meshes, triangles: stats.triangles, materials: [...stats.materials],
      bones: [...stats.bones], morphs: [...new Set(stats.morphs)] },
    show, minY, renderStrip,
  };
  try {
    await attachProps(loader);
    window.harness.props = props.map((p) => ({ socket: p.socket, model: p.model, clips: p.clips.map((c) => c.name) }));
  } catch (e) {
    info.textContent = `props failed: ${e}`;
    window.harnessError = String(e);
    return;
  }
  const want = q.get('clip');
  const t = q.get('t');
  info.innerHTML = `${src}: ${clips.length} clips, ${stats.triangles} triangles, ${stats.bones.size} bones\n` +
    clips.map((c) => `<a href="?model=${modelName}&clip=${c.name}">${c.name}</a>`).join('');
  resize();
  // optional framing overrides: &yaw=30&elev=8&dist=2.2&ty=0.3
  aim(+(q.get('yaw') ?? 30), +(q.get('elev') ?? 8), +(q.get('dist') ?? 2.2), new THREE.Vector3(0, +(q.get('ty') ?? 0.3), 0));
  if (want && t !== null) {
    show(want, parseFloat(t));
    renderer.render(scene, camera);
  } else if (!q.has('still')) {
    const clock = new THREE.Clock();
    if (want) { const a = mixer.clipAction(clips.find((c) => c.name === want)); a.play(); }
    renderer.setAnimationLoop(() => { mixer.update(clock.getDelta()); renderer.render(scene, camera); });
  }
  window.harnessReady = true;
}, undefined, (err) => { info.textContent = `failed: ${err}`; window.harnessError = String(err); });
addEventListener('resize', resize);
