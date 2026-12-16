// Prototype A — Orrery: a flat Cellarius plate. Rings with degree ticks, two-ink discs, a dive through the rings.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { C, REDUCED, FREEZE, AUTO, ROOT, firstSix, nextSix, ease, span, rng, hash, mountChrome, labelLayer, slam, pickNearest, onTap, makeRenderer } from '../shared/shared.js';
import { streakField, syncField } from '../shared/streaks.js';
import { makeTree } from '../shared/tree.js';

mountChrome({ letter: 'A', name: 'Orrery', idea: 'Cellarius plate · rings and degree ticks<br>two-ink discs · dive through the rings' });
const renderer = makeRenderer();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.1, 3000);
const VIEW = new THREE.Vector3(0, 34, 40);
camera.position.copy(VIEW);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, minDistance: 14, maxDistance: 160, enablePan: false, rotateSpeed: 0.55, maxPolarAngle: 1.35 });

// ---- background field, printed twice: blue plate and orange plate, slightly out of register
const R = rng(5);
const gauss = () => (R() + R() + R() - 1.5) / 1.5;
const bg = [];
for (let i = 0; i < 9000; i++) {
  const v = new THREE.Vector3(gauss(), gauss() * 0.35, gauss()).multiplyScalar(160);
  bg.push({ pos: [v.x, v.y - 10, v.z], color: C.paper.clone().multiplyScalar(0.5 + R() * 0.5), size: 0.15 + R() * R() * 0.7, seed: R() });
}
const plateBlue = streakField(bg.map((s) => ({ ...s, color: C.blue.clone().multiplyScalar(s.color.r) })), { twinkle: 0.3 });
const plateOrange = streakField(bg.map((s) => ({ ...s, color: C.orange.clone().multiplyScalar(s.color.r * 0.9) })), { twinkle: 0.3 });
plateBlue.material.uniforms.uOffsetPx.value.set(1.6, -1.2);
for (const p of [plateBlue, plateOrange]) { p.material.uniforms.uStretch.value = 70; scene.add(p); }

// ---- the orrery: rings around the current star
const orrery = new THREE.Group();
scene.add(orrery);
function ring(r, color, opacity, dashed = false) {
  const pts = [];
  for (let i = 0; i <= 256; i++) { const a = (i / 256) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const m = dashed ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 0.9, gapSize: 0.7, depthWrite: false })
    : new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const l = new THREE.Line(g, m);
  if (dashed) l.computeLineDistances();
  l.userData.base = opacity;
  return l;
}
function ticks(r) {
  const pts = [];
  for (let d = 0; d < 360; d += 5) {
    const a = (d / 180) * Math.PI, len = d % 30 === 0 ? 2.4 : d % 10 === 0 ? 1.3 : 0.7;
    pts.push(Math.cos(a) * r, 0, Math.sin(a) * r, Math.cos(a) * (r + len), 0, Math.sin(a) * (r + len));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: C.paper, transparent: true, opacity: 0.45, depthWrite: false }));
  l.userData.base = 0.45;
  return l;
}
const rings = [ring(17, C.orange, 0.55, true), ring(29, C.paper, 0.22), ring(42, C.paper, 0.35), ring(43.2, C.paper, 0.18), ticks(43.2), ring(62, C.blue, 0.4)];
rings.forEach((r) => orrery.add(r));

// ---- topics laid on the plate
const tree = makeTree(ROOT);
const RING = 17;
function spawn(node, titles) {
  const out = node.parent ? Math.atan2(node.pos.z - node.parent.pos.z, node.pos.x - node.parent.pos.x) : 0;
  const fan = node.parent ? (Math.PI * 2) * 0.62 : Math.PI * 2;
  const seed = hash(node.title);
  titles.forEach((t, i) => {
    const a = node.parent ? out - fan / 2 + (fan * (i + 0.5)) / titles.length : (i / titles.length) * Math.PI * 2 + 0.4;
    const r = RING * (0.94 + ((seed >> i) & 3) * 0.04);
    const p = new THREE.Vector3(Math.cos(a) * r, (((seed >> (i * 2)) & 7) - 3.5) * 0.35, Math.sin(a) * r).add(node.pos);
    tree.add(t, node, p, 220 + i * 80);
  });
}
spawn(tree.root, firstSix());
let current = tree.root;
let discs = [];
const edges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
scene.add(edges);
const labels = labelLayer((id) => dive(tree.nodes[id]));

function rebuild() {
  discs.forEach((d) => { scene.remove(d); d.geometry.dispose(); });
  const trail = new Set(tree.trail(current));
  const under = [], over = [];
  for (const n of tree.nodes) {
    const isCur = n === current, near = n.parent === current, onT = trail.has(n);
    const size = isCur ? 3.4 : near ? 2.1 : onT ? 1.6 : 1.1;
    const top = isCur ? C.orange : near ? C.paper : onT ? C.orange.clone().multiplyScalar(0.8) : C.paper.clone().multiplyScalar(0.45);
    under.push({ pos: [0, 0, 0], color: (isCur ? C.lime : C.blue).clone().multiplyScalar(near || isCur ? 1 : 0.5), size, seed: 0.5 });
    over.push({ pos: [0, 0, 0], color: top, size, seed: (n.id * 0.31) % 1 });
  }
  const a = streakField(under, { additive: false, twinkle: 0 });
  const b = streakField(over, { additive: false, twinkle: 0.1 });
  a.material.uniforms.uOffsetPx.value.set(3, -2.4);
  a.renderOrder = 5; b.renderOrder = 6;
  discs = [a, b];
  discs.forEach((d) => { d.material.uniforms.uStretch.value = 40; scene.add(d); });
  labels.clear();
  tree.nodes.forEach((n) => labels.set(n.id, n.title, n === current));
}
rebuild();

function sync() {
  for (const d of discs) {
    const at = d.geometry.getAttribute('aPos');
    tree.nodes.forEach((n, i) => at.setXYZ(i, n.shown.x, n.shown.y, n.shown.z));
    at.needsUpdate = true;
  }
  const trail = new Set(tree.trail(current));
  const pts = [], cols = [];
  for (const n of tree.nodes) {
    if (!n.parent) continue;
    pts.push(n.parent.shown.x, n.parent.shown.y, n.parent.shown.z, n.shown.x, n.shown.y, n.shown.z);
    const c = trail.has(n) ? C.orange : C.paper.clone().multiplyScalar(0.28);
    cols.push(c.r, c.g, c.b, c.r, c.g, c.b);
  }
  edges.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  edges.geometry.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
}

// ---- the dive
let warp = null;
const dir = new THREE.Vector3();
function dive(node) {
  if (warp || node === current) return;
  const offset = camera.position.clone().sub(controls.target);
  warp = { node, t0: performance.now(), dur: REDUCED ? 1 : 2400, startPos: camera.position.clone(), startTarget: controls.target.clone(),
    endTarget: node.pos.clone(), endPos: node.pos.clone().add(offset), ringFrom: orrery.position.clone(), slammed: false };
  controls.enabled = false;
}
function finish() {
  current = warp.node;
  if (!current.children.length) spawn(current, nextSix());
  orrery.position.copy(current.pos);
  rebuild();
  controls.enabled = true;
  warp = null;
}
function runWarp(now) {
  const t = FREEZE ?? Math.min(1, (now - warp.t0) / warp.dur);
  if (REDUCED) { camera.position.copy(warp.endPos); controls.target.copy(warp.endTarget); slam(warp.node.title); finish(); return 0; }
  // spin up, then dive down through the plate along an arc
  const travel = ease.inOutQuint(span(t, 0.12, 0.82));
  dir.subVectors(warp.endTarget, warp.startTarget).normalize();
  const arc = Math.sin(travel * Math.PI) * -14;
  camera.position.lerpVectors(warp.startPos, warp.endPos, travel);
  camera.position.y += arc;
  controls.target.lerpVectors(warp.startTarget, warp.endTarget, ease.inOutCubic(span(t, 0.05, 0.7)));
  const w = Math.pow(Math.sin(span(t, 0.16, 0.86) * Math.PI), 0.9);
  camera.lookAt(controls.target);
  camera.fov = 46 + 40 * w;
  camera.updateProjectionMatrix();
  orrery.rotation.y = -ease.inCubic(span(t, 0, 0.5)) * 1.6 - ease.outCubic(span(t, 0.5, 1)) * 0.6;
  const grow = 1 + ease.inCubic(span(t, 0.15, 0.68)) * 9;           // the rings rush past
  const back = span(t, 0.72, 1);                                   // and a new plate draws in
  if (t < 0.72) { orrery.scale.setScalar(grow); orrery.position.copy(warp.ringFrom); }
  else { orrery.scale.setScalar(0.35 + 0.65 * ease.outExpo(back)); orrery.position.copy(warp.endTarget); }
  const fade = t < 0.72 ? 1 - span(t, 0.45, 0.7) : ease.outCubic(back);
  rings.forEach((r) => (r.material.opacity = r.userData.base * fade));
  if (!warp.slammed && t > 0.55) { warp.slammed = true; slam(warp.node.title); }
  if (t >= 1 && FREEZE === null) { orrery.rotation.y = 0; finish(); }
  return w;
}

onTap(renderer.domElement, (x, y) => {
  const n = pickNearest(camera, tree.nodes.map((n) => ({ pos: n.shown, node: n })), x, y);
  if (n) dive(n.node);
});
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
if (AUTO) setTimeout(() => dive(tree.root.children[2]), 1400);

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const now = performance.now(), time = clock.getElapsedTime();
  let w = 0;
  if (warp) w = runWarp(now);
  else { controls.update(); orrery.rotation.y += REDUCED ? 0 : 0.0006; }
  tree.tick(now, 1000, REDUCED);
  sync();
  for (const m of [plateBlue, plateOrange, ...discs]) {
    syncField(m, renderer, REDUCED ? 0 : time);
    m.material.uniforms.uWarp.value = w;
    m.material.uniforms.uDir.value.copy(dir);
  }
  edges.material.opacity = 1 - w;
  plateBlue.material.uniforms.uOpacity.value = 1 - Math.min(1, w * 2.5); // two inks never overlap into purple
  const trail = new Set(tree.trail(current));
  labels.update(camera, tree.nodes.map((n) => ({ id: n.id, pos: n.shown, alpha: (1 - Math.min(1, w * 3)) * (n === current || n.parent === current ? (n.fly ?? 1) : trail.has(n) ? 0.7 : 0.3) })));
  renderer.render(scene, camera);
});
