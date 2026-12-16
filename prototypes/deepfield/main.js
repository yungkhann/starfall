// Prototype B — Deep Field: a spiral galaxy of grain, hyperspace streaks, a paper flash.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { C, REDUCED, FREEZE, AUTO, ROOT, firstSix, nextSix, ease, span, rng, hash, mountChrome, labelLayer, slam, pickNearest, onTap, makeRenderer } from '../shared/shared.js';
import { streakField, syncField, conePositions } from '../shared/streaks.js';
import { makeTree, growDir } from '../shared/tree.js';

mountChrome({ letter: 'B', name: 'Deep Field', idea: 'Spiral galaxy of grain<br>hyperspace streaks · paper flash' });
const renderer = makeRenderer();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 3000);
camera.position.set(26, 30, 46);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, minDistance: 10, maxDistance: 220, enablePan: false, rotateSpeed: 0.6 });

// ---- the galaxy: three arms of fine grain, the topic tree sits in one arm
const R = rng(11);
const gauss = () => (R() + R() + R() - 1.5) / 1.5;
const field = [];
const centre = new THREE.Vector3(-70, -10, -40);
for (let i = 0; i < 26000; i++) {
  const arm = i % 3;
  const r = Math.pow(R(), 1.5) * 170 + 3;
  const th = arm * ((Math.PI * 2) / 3) + r * 0.04 + gauss() * 0.32 * (1.15 - r / 200);
  const x = Math.cos(th) * r + gauss() * (3 + r * 0.06);
  const z = Math.sin(th) * r + gauss() * (3 + r * 0.06);
  const y = gauss() * (2 + 9 * Math.exp(-r / 25));
  const pick = R();
  const core = Math.exp(-r / 22);
  const col = (core > 0.45 ? C.orange.clone().lerp(C.paper, R() * 0.6) : pick < 0.58 ? C.blue.clone() : pick < 0.93 ? C.paper.clone() : pick < 0.97 ? C.orange.clone() : C.lime.clone())
    .multiplyScalar(0.45 + R() * 0.7 + core * 0.5);
  field.push({ pos: [x + centre.x, y + centre.y, z + centre.z], color: col, size: 0.22 + R() * R() * 0.9, seed: R() });
}
// a local cloud around the topics, so streaks pass close to the camera
for (let i = 0; i < 7000; i++) {
  const v = new THREE.Vector3(gauss(), gauss() * 0.6, gauss()).multiplyScalar(70);
  const pick = R();
  const col = (pick < 0.5 ? C.blue.clone() : pick < 0.9 ? C.paper.clone() : C.orange.clone()).multiplyScalar(0.3 + R() * 0.6);
  field.push({ pos: [v.x, v.y, v.z], color: col, size: 0.12 + R() * R() * 0.5, seed: R() });
}
const galaxy = streakField(field, { twinkle: 0.3 });
galaxy.material.uniforms.uStretch.value = 110;
scene.add(galaxy);

// ---- the topics
const tree = makeTree(ROOT);
conePositions(tree.root.pos, growDir(tree.root), 6, hash(ROOT), 17, Math.PI / 2).forEach((p, i) => tree.add(firstSix()[i], tree.root, p, 300 + i * 70));
let current = tree.root;
let topicMesh = null;
const edges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false }));
scene.add(edges);

function rebuildTopics() {
  if (topicMesh) { scene.remove(topicMesh); topicMesh.geometry.dispose(); }
  const onTrail = new Set(tree.trail(current));
  const stars = [];
  for (const n of tree.nodes) {
    const isCur = n === current, trail = onTrail.has(n), near = n.parent === current;
    const col = isCur ? C.orange : trail ? C.orange.clone().lerp(C.paper, 0.3) : near ? C.lime : C.paper.clone().multiplyScalar(0.55);
    stars.push({ pos: [0, 0, 0], color: col, size: isCur ? 3.6 : near ? 2.3 : 1.4, seed: (n.id * 0.37) % 1 });
    stars.push({ pos: [0, 0, 0], color: col.clone().multiplyScalar(0.16), size: isCur ? 18 : near ? 9 : 5, seed: (n.id * 0.37) % 1 }); // halo
  }
  topicMesh = streakField(stars, { twinkle: 0.12 });
  topicMesh.material.uniforms.uStretch.value = 60;
  scene.add(topicMesh);
  labels.clear();
  tree.nodes.forEach((n) => labels.set(n.id, n.title, n === current));
}

const labels = labelLayer((id) => dive(tree.nodes[id]));
rebuildTopics();

function syncTopics() {
  const a = topicMesh.geometry.getAttribute('aPos');
  tree.nodes.forEach((n, i) => {
    a.setXYZ(i * 2, n.shown.x, n.shown.y, n.shown.z);
    a.setXYZ(i * 2 + 1, n.shown.x, n.shown.y, n.shown.z);
  });
  a.needsUpdate = true;
  const onTrail = new Set(tree.trail(current));
  const pts = [], cols = [];
  for (const n of tree.nodes) {
    if (!n.parent) continue;
    pts.push(n.parent.shown.x, n.parent.shown.y, n.parent.shown.z, n.shown.x, n.shown.y, n.shown.z);
    const c = onTrail.has(n) ? C.orange : C.blue.clone().multiplyScalar(0.7);
    cols.push(c.r, c.g, c.b, c.r, c.g, c.b);
  }
  edges.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  edges.geometry.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
}

// ---- the flash
const flash = document.createElement('div');
Object.assign(flash.style, { position: 'fixed', inset: 0, background: '#f2ebdd', opacity: 0, pointerEvents: 'none', zIndex: 33 });
document.body.append(flash);

// ---- the dive
let warp = null;
function dive(node) {
  if (warp || node === current) return;
  const startPos = camera.position.clone(), startTarget = controls.target.clone();
  const offset = startPos.clone().sub(startTarget).normalize().multiplyScalar(40);
  warp = { node, t0: performance.now(), dur: REDUCED ? 1 : 2300, startPos, startTarget, endTarget: node.pos.clone(), endPos: node.pos.clone().add(offset), slammed: false };
  controls.enabled = false;
}

function finishDive() {
  const node = warp.node;
  current = node;
  if (!node.children.length) {
    conePositions(node.pos, growDir(node), 6, hash(node.title), 16, 1.0).forEach((p, i) => tree.add(nextSix()[i] ?? `Star ${i}`, node, p, 120 + i * 70));
  }
  rebuildTopics();
  controls.enabled = true;
  warp = null;
}

const dir = new THREE.Vector3();
function runWarp(now) {
  const t = FREEZE ?? Math.min(1, (now - warp.t0) / warp.dur);
  if (REDUCED) { camera.position.copy(warp.endPos); controls.target.copy(warp.endTarget); slam(warp.node.title); finishDive(); return 0; }
  const travel = ease.inOutQuint(span(t, 0.1, 0.8));
  const recoil = Math.sin(span(t, 0, 0.22) * Math.PI) * 0.1;
  dir.subVectors(warp.endPos, warp.startPos).normalize();
  camera.position.lerpVectors(warp.startPos, warp.endPos, travel).addScaledVector(dir, -recoil * 14);
  controls.target.lerpVectors(warp.startTarget, warp.endTarget, ease.inOutCubic(span(t, 0, 0.55)));
  const w = Math.pow(Math.sin(span(t, 0.14, 0.84) * Math.PI), 0.8);
  camera.lookAt(controls.target);
  camera.fov = 52 + 46 * w;
  camera.updateProjectionMatrix();
  flash.style.opacity = (Math.max(0, 1 - Math.abs(t - 0.66) / 0.045) * 0.92).toFixed(3);
  if (!warp.slammed && t > 0.56) { warp.slammed = true; slam(warp.node.title); }
  if (t >= 1 && FREEZE === null) finishDive();
  return w;
}

// ---- input
onTap(renderer.domElement, (x, y) => {
  const n = pickNearest(camera, tree.nodes.map((n) => ({ ...n, pos: n.shown, node: n })), x, y);
  if (n) dive(n.node);
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
if (AUTO) setTimeout(() => dive(tree.root.children[2]), 1400);

// ---- frame
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const time = clock.getElapsedTime();
  let w = 0;
  if (warp) w = runWarp(now);
  else controls.update();
  tree.tick(now, 900, REDUCED);
  syncTopics();
  for (const m of [galaxy, topicMesh]) {
    syncField(m, renderer, REDUCED ? 0 : time);
    m.material.uniforms.uWarp.value = w;
    m.material.uniforms.uDir.value.copy(dir);
  }
  edges.material.opacity = 0.8 * (1 - w);
  const onTrail = new Set(tree.trail(current));
  labels.update(camera, tree.nodes.map((n) => ({ id: n.id, pos: n.shown, alpha: (1 - Math.min(1, w * 3)) * (n === current || n.parent === current ? (n.fly ?? 1) : onTrail.has(n) ? 0.75 : 0.32) })));
  renderer.render(scene, camera);
});
