// Prototype C — Grain Light: topics as riso-stippled spheres, engraved orbits, a plunge with radial zoom blur.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { C, REDUCED, FREEZE, AUTO, ROOT, firstSix, nextSix, ease, span, rng, hash, mountChrome, labelLayer, slam, pickNearest, onTap, makeRenderer } from '../shared/shared.js';
import { streakField, syncField, conePositions } from '../shared/streaks.js';
import { makeTree, growDir } from '../shared/tree.js';

mountChrome({ letter: 'C', name: 'Grain Light', idea: 'Riso-stippled spheres · engraved orbits<br>plunge into the planet · zoom blur' });
const renderer = makeRenderer();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 4000);
camera.position.set(18, 16, 42);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, minDistance: 10, maxDistance: 180, enablePan: false, rotateSpeed: 0.55 });

// ---- riso grain shading: light decides how many grains of ink land on the paper
const grainVert = /* glsl */ `
  varying vec3 vN; varying vec3 vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const grainFrag = /* glsl */ `
  uniform vec3 uInk, uInk2, uGround; uniform float uDensity, uCell, uAlpha;
  varying vec3 vN; varying vec3 vV;
  float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 L = normalize(vec3(-0.55, 0.65, 0.55));
    vec3 N = normalize(vN);
    float diff = max(dot(N, L), 0.0);
    float rim = pow(1.0 - max(dot(N, vV), 0.0), 2.5);
    float light = clamp(diff * 0.95 + rim * 0.45, 0.0, 1.0) * uDensity;
    vec2 cell = floor(gl_FragCoord.xy / uCell);
    float n1 = h(cell), n2 = h(cell + 17.3);
    vec3 col = uGround;
    if (light * 0.75 + 0.06 > n2) col = uInk2;     // second ink fills the body
    if (light > n1 * 1.05) col = uInk;              // first ink catches the light
    gl_FragColor = vec4(col, uAlpha);
    #include <colorspace_fragment>
  }`;
function grainMaterial(ink, ink2, density = 1) {
  return new THREE.ShaderMaterial({ vertexShader: grainVert, fragmentShader: grainFrag, transparent: true,
    uniforms: { uInk: { value: ink.clone() }, uInk2: { value: ink2.clone() }, uGround: { value: C.ink.clone() }, uDensity: { value: density }, uCell: { value: 1.6 }, uAlpha: { value: 1 } } });
}
const sphereGeo = new THREE.SphereGeometry(1, 64, 48);

// a giant body far off, half in shadow, like a plate's corner planet
const giant = new THREE.Mesh(sphereGeo, grainMaterial(C.paper.clone().multiplyScalar(0.55), C.ink.clone().lerp(C.paper, 0.05), 0.32));
giant.scale.setScalar(150);
giant.position.set(-260, -90, -420);
scene.add(giant);

// stipple stars
const R = rng(3);
const gauss = () => (R() + R() + R() - 1.5) / 1.5;
const stars = [];
for (let i = 0; i < 8000; i++) {
  const v = new THREE.Vector3(gauss(), gauss() * 0.5, gauss()).multiplyScalar(220);
  stars.push({ pos: [v.x, v.y, v.z], color: (R() < 0.85 ? C.paper : C.orange).clone().multiplyScalar(0.35 + R() * 0.65), size: 0.12 + R() * R() * 0.45, seed: R() });
}
const field = streakField(stars, { twinkle: 0.35 });
field.material.uniforms.uStretch.value = 50;
scene.add(field);

// ---- topics
const tree = makeTree(ROOT);
conePositions(tree.root.pos, growDir(tree.root), 6, hash(ROOT), 16, Math.PI / 2).forEach((p, i) => tree.add(firstSix()[i], tree.root, p, 250 + i * 80));
let current = tree.root;
const bodies = new Map();
const orbits = new THREE.Group();
scene.add(orbits);
const labels = labelLayer((id) => dive(tree.nodes[id]));

function look(n) {
  const trail = new Set(tree.trail(current));
  if (n === current) return { ink: C.orange, ink2: C.blue, r: 2.6, d: 1.05 };
  if (n.parent === current) return { ink: n.id % 3 === 0 ? C.lime : C.paper, ink2: C.blue, r: 1.5, d: 1 };
  if (trail.has(n)) return { ink: C.orange, ink2: C.ink.clone().lerp(C.orange, 0.25), r: 1.3, d: 0.8 };
  return { ink: C.paper.clone().multiplyScalar(0.7), ink2: C.ink.clone().lerp(C.blue, 0.3), r: 1.0, d: 0.55 };
}
function rebuild() {
  for (const n of tree.nodes) {
    let m = bodies.get(n.id);
    const L = look(n);
    if (!m) { m = new THREE.Mesh(sphereGeo, grainMaterial(L.ink, L.ink2, L.d)); scene.add(m); bodies.set(n.id, m); }
    m.material.uniforms.uInk.value.copy(L.ink);
    m.material.uniforms.uInk2.value.copy(L.ink2);
    m.material.uniforms.uDensity.value = L.d;
    m.userData.r = L.r;
  }
  // engraved orbits: each child's orbit around its parent
  orbits.clear();
  const trail = new Set(tree.trail(current));
  for (const n of tree.nodes) {
    if (!n.parent) continue;
    const radius = n.pos.distanceTo(n.parent.pos);
    const u = n.pos.clone().sub(n.parent.pos).normalize();
    const nrm = new THREE.Vector3().crossVectors(u, growDir(n.parent)).normalize();
    if (nrm.lengthSq() < 0.01) nrm.set(0, 1, 0);
    const v2 = new THREE.Vector3().crossVectors(nrm, u).normalize();
    const g = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 161 }, (_, i) => { const a = (i / 160) * Math.PI * 2; return u.clone().multiplyScalar(Math.cos(a) * radius).addScaledVector(v2, Math.sin(a) * radius); }));
    const on = trail.has(n), near = n.parent === current;
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: on ? C.orange : C.paper, transparent: true, opacity: on ? 0.6 : near ? 0.16 : 0.06, depthWrite: false }));
    l.position.copy(n.parent.pos);
    l.userData.base = l.material.opacity;
    if (near || on) orbits.add(l);
  }
  labels.clear();
  tree.nodes.forEach((n) => labels.set(n.id, n.title, n === current));
}
rebuild();

// ---- post: radial zoom blur toward the dive target
const rt = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
const post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { tScene: { value: rt.texture }, uCentre: { value: new THREE.Vector2(0.5, 0.5) }, uAmount: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tScene; uniform vec2 uCentre; uniform float uAmount; varying vec2 vUv;
    void main() {
      vec2 d = (vUv - uCentre);
      vec3 acc = vec3(0.0); float wsum = 0.0;
      for (int i = 0; i < 18; i++) {
        float k = float(i) / 17.0;
        float w = 1.0 - k * 0.6;
        acc += texture2D(tScene, vUv - d * k * uAmount * 0.55).rgb * w; wsum += w;
      }
      gl_FragColor = vec4(acc / wsum, 1.0);
      #include <colorspace_fragment>
    }`,
  depthTest: false, depthWrite: false,
}));
const postScene = new THREE.Scene();
postScene.add(post);
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function sizeRT() { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); rt.setSize(s.x, s.y); }
sizeRT();

// ---- the dive: plunge into the planet, emerge on its far side with its children
let warp = null;
const dir = new THREE.Vector3();
function dive(node) {
  if (warp || node === current) return;
  const offset = camera.position.clone().sub(controls.target).normalize();
  warp = { node, t0: performance.now(), dur: REDUCED ? 1 : 2600, startPos: camera.position.clone(), startTarget: controls.target.clone(),
    endTarget: node.pos.clone(), skim: node.pos.clone().add(offset.clone().multiplyScalar(2.2)), endPos: node.pos.clone().add(offset.multiplyScalar(40)), slammed: false, spawned: false };
  controls.enabled = false;
}
function spawnChildren() {
  const node = warp.node;
  current = node;
  if (!node.children.length) conePositions(node.pos, growDir(node), 6, hash(node.title), 15, 1.0).forEach((p, i) => tree.add(nextSix()[i], node, p, 60 + i * 80));
  rebuild();
}
const v = new THREE.Vector3();
function runWarp(now) {
  const t = FREEZE ?? Math.min(1, (now - warp.t0) / warp.dur);
  if (REDUCED) { spawnChildren(); camera.position.copy(warp.endPos); controls.target.copy(warp.endTarget); slam(warp.node.title); controls.enabled = true; warp = null; return 0; }
  controls.target.lerpVectors(warp.startTarget, warp.endTarget, ease.inOutCubic(span(t, 0, 0.45)));
  if (t < 0.66) camera.position.lerpVectors(warp.startPos, warp.skim, ease.inCubic(span(t, 0.08, 0.66)));      // plunge, accelerating
  else camera.position.lerpVectors(warp.skim, warp.endPos, ease.outExpo(span(t, 0.66, 1)));                     // burst back out
  if (!warp.spawned && t >= 0.66) { warp.spawned = true; spawnChildren(); }
  dir.subVectors(warp.endTarget, camera.position).normalize();
  const w = t < 0.66 ? ease.inCubic(span(t, 0.15, 0.62)) : 1 - ease.outCubic(span(t, 0.66, 0.9));
  camera.lookAt(controls.target);
  camera.fov = 48 + 30 * w;
  camera.updateProjectionMatrix();
  v.copy(warp.endTarget).project(camera);
  post.material.uniforms.uCentre.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
  post.material.uniforms.uAmount.value = w;
  if (!warp.slammed && t > 0.5) { warp.slammed = true; slam(warp.node.title); }
  if (t >= 1 && FREEZE === null) { controls.enabled = true; warp = null; }
  return w;
}

onTap(renderer.domElement, (x, y) => {
  const n = pickNearest(camera, tree.nodes.map((n) => ({ pos: n.shown, node: n })), x, y, 44);
  if (n) dive(n.node);
});
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); sizeRT(); });
if (AUTO) setTimeout(() => dive(tree.root.children[2]), 1400);

const clock = new THREE.Clock();
const camRight = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const now = performance.now(), time = clock.getElapsedTime();
  let w = 0;
  if (warp) w = runWarp(now);
  else controls.update();
  tree.tick(now, 1000, REDUCED);
  for (const n of tree.nodes) {
    const m = bodies.get(n.id);
    m.position.copy(n.shown);
    m.scale.setScalar(m.userData.r * (n.fly ?? 1) + 0.001);
    m.rotation.y = time * 0.1;
  }
  syncField(field, renderer, REDUCED ? 0 : time);
  field.material.uniforms.uWarp.value = w * 0.6;
  field.material.uniforms.uDir.value.copy(dir);
  orbits.children.forEach((l) => (l.material.opacity = l.userData.base * (1 - w)));
  camRight.setFromMatrixColumn(camera.matrixWorld, 0);
  const trail = new Set(tree.trail(current));
  labels.update(camera, tree.nodes.map((n) => ({ id: n.id, pos: n.shown.clone().addScaledVector(camRight, bodies.get(n.id).userData.r * (n.fly ?? 1) * 1.12), alpha: (1 - Math.min(1, w * 3)) * (n === current || n.parent === current ? (n.fly ?? 1) : trail.has(n) ? 0.7 : 0.3) })));
  if (w > 0.001) {
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  } else renderer.render(scene, camera);
});
