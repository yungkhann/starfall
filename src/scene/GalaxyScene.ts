import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { childRing, LAYOUT, layoutGalaxy, type Vec3 } from '../layout/galaxy';
import { inOutCubic, outCubic, outExpo, span } from '../lib/ease';
import { childrenOf, has, trail, type Hole } from '../model/hole';
import { LabelLayer, type LabelRole, type LabelSpot } from './labels';
import { COLOR, createDegreeRing, createOrbits, createReticle, createSky, degreeRingGeometry, orbitGeometry, type Orbit } from './parts';
import { createGrainSpheres, flagInks, setInks, type GrainSpheres } from './shaders/grainSpheres';
import { ZoomBlur } from './shaders/zoomBlur';
import { WARP_MS, warpFrame } from './warp';

export type SceneEvents = { onPick(id: string | null): void; onWarp(e: 'slam' | 'spawn' | 'done'): void };
export type SceneView = { selectedId: string | null; loadingId: string | null; animateNew: boolean };

type Role = 'current' | 'near' | 'trail' | 'far';

/** How each kind of star is printed. The current star never takes blue: blue and orange blur into purple. */
const LOOK: Record<Role, { r: number; ink: THREE.Color; ink2: THREE.Color; density: number }> = {
  current: { r: 2.6, ink: COLOR.orange, ink2: COLOR.ink.clone().lerp(COLOR.orange, 0.42), density: 1.05 },
  near: { r: 1.5, ink: COLOR.paper, ink2: COLOR.blue, density: 1 },
  trail: { r: 1.3, ink: COLOR.orange, ink2: COLOR.ink.clone().lerp(COLOR.orange, 0.25), density: 0.8 },
  far: { r: 1.0, ink: COLOR.paper.clone().multiplyScalar(0.7), ink2: COLOR.ink.clone().lerp(COLOR.blue, 0.3), density: 0.55 },
};

const FLY_MS = 900;
const STAGGER_MS = 70;
const FOV = 48;
const LANDING_VIEW = new THREE.Vector3(0, 34, 92);
/** How far, in radians, the settled view leans off a star's ring axis. */
const OPEN_TILT = 0.68;

const v3 = (a: Vec3) => new THREE.Vector3(a[0], a[1], a[2]);

type Warp = {
  id: string; t0: number; dur: number;
  startPos: THREE.Vector3; startTarget: THREE.Vector3; skim: THREE.Vector3; endPos: THREE.Vector3; endTarget: THREE.Vector3;
  emitted: Set<'slam' | 'spawn' | 'done'>;
};

export class GalaxyScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 5000);
  private readonly controls: OrbitControls;
  private readonly sky = createSky();
  private readonly giant: GrainSpheres;
  private spheres: GrainSpheres;
  private readonly orbits = createOrbits();
  private readonly degree = createDegreeRing();
  private readonly reticle = createReticle();
  private readonly blur = new ZoomBlur();
  private readonly labels: LabelLayer;
  private readonly raycaster = new THREE.Raycaster();
  private readonly resizeObserver: ResizeObserver;

  private hole: Hole | null = null;
  private view: SceneView = { selectedId: null, loadingId: null, animateNew: false };
  private positions: Record<string, Vec3> = {};
  private ids: string[] = [];
  private roles = new Map<string, Role>();
  private born = new Map<string, number>();
  private shown = new Map<string, THREE.Vector3>();
  private hoveredId: string | null = null;
  private ringFor: string | null = null;
  private ringBorn = 0;
  private orbitsBorn = 0;
  private warp: Warp | null = null;
  private glide: { from: THREE.Vector3; to: THREE.Vector3; t0: number } | null = null;
  private reduced: boolean;
  private pixelRatio: number;
  private frameTimes: number[] = [];
  private last = performance.now();
  private pointer: { x: number; y: number; moved: boolean } | null = null;
  /** The current picture shift in pixels (see applyShift). */
  private shift = new THREE.Vector2(-0.21 * window.innerWidth, 0);
  /** Dev only: pins the running warp at one moment, for screenshots. */
  private freezeT: number | null = null;
  private down: { x: number; y: number; t: number } | null = null;
  private readonly events: SceneEvents;
  private readonly host: HTMLElement;

  constructor(host: HTMLElement, labelHost: HTMLElement, events: SceneEvents, opts: { reducedMotion: boolean }) {
    this.host = host;
    this.events = events;
    this.reduced = opts.reducedMotion;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setClearColor(COLOR.ink, 1);
    const canvas = this.renderer.domElement;
    canvas.className = 'galaxy-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    host.append(canvas);

    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.07, enablePan: false, minDistance: 6, maxDistance: 260, rotateSpeed: 0.55, zoomSpeed: 0.8, autoRotateSpeed: 0.25 });
    this.camera.position.copy(LANDING_VIEW);

    this.giant = createGrainSpheres(1, COLOR.ink, [64, 48]);
    this.setGiantDensity(0.28);
    this.giant.count = 1;
    this.giant.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(262, -440, -383), new THREE.Quaternion(), new THREE.Vector3(200, 200, 200)));
    this.giant.frustumCulled = false;

    this.spheres = createGrainSpheres(512, COLOR.ink);
    this.spheres.frustumCulled = false;
    this.reticle.visible = false;
    this.scene.add(this.sky, this.giant, this.orbits, this.degree.holder, this.spheres, this.reticle);

    this.labels = new LabelLayer(labelHost, (id) => this.events.onPick(id), (id) => this.setHovered(id));
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.showLandingChart();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.resize();
    this.renderer.setAnimationLoop(this.frame);
    if (import.meta.env.DEV) {
      const w = window as unknown as { __rhStats: () => unknown; __rhWarpAt: (t: number | null) => void };
      w.__rhStats = () => this.stats();
      w.__rhWarpAt = (t) => { this.freezeT = t; };
    }
  }

  // ---- public API -------------------------------------------------------

  setHole(hole: Hole | null, view: SceneView) {
    const first = !this.hole && !!hole;
    const prev = this.hole;
    this.hole = hole;
    this.view = view;
    if (!hole) {
      this.ids = [];
      this.positions = {};
      this.shown.clear();
      this.born.clear();
      this.spheres.count = 0;
      this.orbits.geometry.dispose();
      this.orbits.geometry = new THREE.BufferGeometry();
      this.ringFor = null;
      this.labels.sync([]);
      this.warp = null;
      this.glide = null;
      this.controls.enabled = true;
      this.controls.target.set(0, 0, 0);
      this.camera.position.copy(LANDING_VIEW).setLength(this.landingDistance());
      this.camera.fov = FOV;
      this.camera.updateProjectionMatrix();
      this.showLandingChart();
      this.giant.visible = this.camera.aspect >= 0.8;
      return;
    }
    if (!prev) { this.setGiantDensity(0.12, 0.14); this.giant.visible = true; }
    if (!prev || prev.nextSeq !== hole.nextSeq || prev.rootId !== hole.rootId) this.positions = layoutGalaxy(hole);
    const now = performance.now();
    const ids = Object.values(hole.stars).sort((a, b) => a.seq - b.seq).map((s) => s.id);
    const known = new Set(this.ids);
    const fresh = prev && prev.rootId === hole.rootId ? ids.filter((id) => !known.has(id)) : [];
    fresh.forEach((id, i) => {
      if (view.animateNew && !this.reduced) this.born.set(id, now + i * STAGGER_MS);
      const parent = hole.stars[id].parentId;
      this.shown.set(id, parent && this.shown.has(parent) ? this.shown.get(parent)!.clone() : v3(this.positions[id]));
    });
    if (fresh.length) this.orbitsBorn = now;
    for (const id of ids) if (!this.shown.has(id)) this.shown.set(id, v3(this.positions[id]));
    this.ids = ids;
    this.ensureCapacity(ids.length);

    const onTrail = new Set(trail(hole));
    const near = new Set(childrenOf(hole, hole.currentId));
    this.roles.clear();
    ids.forEach((id, i) => {
      const role: Role = id === hole.currentId ? 'current' : near.has(id) ? 'near' : onTrail.has(id) ? 'trail' : 'far';
      this.roles.set(id, role);
      const look = LOOK[role];
      setInks(this.spheres, i, look.ink, look.ink2, look.density);
    });
    flagInks(this.spheres);
    this.spheres.count = ids.length;

    if (this.ringFor !== hole.currentId || fresh.length) {
      if (this.ringFor !== hole.currentId) this.ringBorn = now;
      this.ringFor = hole.currentId;
      const ring = childRing(hole, this.positions, hole.currentId);
      this.degree.ring.geometry.dispose();
      this.degree.ring.geometry = degreeRingGeometry(ring.radius + 2.2);
      this.degree.holder.position.copy(v3(ring.centre));
      this.degree.holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v3(ring.normal));
    }
    this.rebuildOrbits();
    this.syncLabels();
    // a restored map opens on its current star; a new one keeps the landing view for its first warp
    if (first && !this.warp && !view.animateNew) this.placeCameraAt(hole.currentId, true);
  }

  /** Glides the view to a star (used when one is selected). */
  focus(id: string) {
    if (!this.hole || !has(this.hole.stars, id) || this.warp) return;
    const to = v3(this.positions[id]);
    if (this.reduced) { this.shiftView(to); return; }
    this.glide = { from: this.controls.target.clone(), to, t0: performance.now() };
  }

  warpTo(id: string) {
    if (this.warp || !this.hole || !has(this.hole.stars, id)) return;
    const endTarget = v3(this.positions[id]);
    const startPos = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    const fromTarget = startPos.clone().sub(endTarget).normalize();
    const viewDir = startPos.clone().sub(startTarget).normalize();
    if (startTarget.distanceTo(endTarget) < 1e-3) viewDir.copy(fromTarget);
    const radius = LOOK.current.r;
    this.glide = null;
    this.warp = {
      id, t0: performance.now(), dur: this.reduced ? 1 : WARP_MS, startPos, startTarget, endTarget,
      skim: endTarget.clone().addScaledVector(fromTarget, radius * 1.7),
      endPos: endTarget.clone().addScaledVector(this.openView(id, viewDir), this.viewDistance()),
      emitted: new Set(),
    };
    this.controls.enabled = false;
    this.controls.autoRotate = false;
  }

  focusLabel(id: string) {
    this.labels.focus(id);
  }

  setReducedMotion(v: boolean) {
    this.reduced = v;
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.controls.dispose();
    this.labels.dispose();
    this.blur.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
    });
    this.renderer.dispose();
    canvas.remove();
  }

  // ---- internals --------------------------------------------------------

  private ensureCapacity(n: number) {
    if (n <= this.spheres.instanceMatrix.count) return;
    const bigger = createGrainSpheres(Math.max(n, this.spheres.instanceMatrix.count * 2), COLOR.ink);
    bigger.frustumCulled = false;
    this.scene.remove(this.spheres);
    this.spheres.geometry.dispose();
    this.spheres.material.dispose();
    this.spheres.dispose();
    this.spheres = bigger;
    this.scene.add(bigger);
  }

  /** The giant is a backdrop: full on the landing, quieter once there are stars to read. */
  private setGiantDensity(d: number, brightness = 0.55) {
    setInks(this.giant, 0, COLOR.paper.clone().multiplyScalar(brightness), COLOR.ink.clone().lerp(COLOR.paper, 0.05), d);
    flagInks(this.giant);
  }

  private showLandingChart() {
    this.setGiantDensity(0.28);
    this.ringFor = null;
    this.ringBorn = performance.now();
    this.degree.ring.geometry.dispose();
    this.degree.ring.geometry = degreeRingGeometry(LAYOUT.ringRadius + 2.2);
    this.degree.holder.position.set(0, 0, 0);
    this.degree.holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v3(LAYOUT.rootAxis).normalize());
  }

  /**
   * Shifts the picture, in pixels, so what matters sits in the free part of the screen:
   * the landing chart right of the copy, a selected star beside the card (above the sheet on a phone).
   */
  private applyShift(dt: number) {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    const phone = w <= 640;
    let tx = 0, ty = 0;
    if (!this.hole) { if (phone) ty = 0.2 * h; else tx = -0.21 * w; }
    else if (this.view.selectedId && !this.warp) { if (phone) ty = 0.28 * h; else tx = Math.min(206, w * 0.16); }
    const k = this.reduced ? 1 : Math.min(1, dt / 420);
    this.shift.x += (tx - this.shift.x) * k;
    this.shift.y += (ty - this.shift.y) * k;
    if (Math.abs(this.shift.x - tx) < 0.5) this.shift.x = tx;
    if (Math.abs(this.shift.y - ty) < 0.5) this.shift.y = ty;
    if (this.shift.x === 0 && this.shift.y === 0) { if (this.camera.view?.enabled) this.camera.clearViewOffset(); }
    else this.camera.setViewOffset(w, h, this.shift.x, this.shift.y, w, h);
  }

  private viewDistance() {
    const aspect = this.camera.aspect || 1;
    const tanHalf = Math.tan((FOV / 2) * (Math.PI / 180));
    return Math.max(46, 19.5 / (tanHalf * aspect));
  }

  private placeCameraAt(id: string, keepAngle: boolean) {
    const target = v3(this.positions[id] ?? [0, 0, 0]);
    const dir = keepAngle ? this.openView(id, new THREE.Vector3(0.35, 0.2, 1)) : this.camera.position.clone().sub(this.controls.target).normalize();
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(dir, this.viewDistance());
    this.controls.enabled = true;
    this.controls.autoRotate = false;
    this.controls.update();
  }

  /**
   * A view direction OPEN_TILT off the axis of a star's ring, leaning the way the camera came from:
   * the neighbours spread open instead of edge-on, and the star it grew from (on that axis) stays
   * clear of it rather than hiding right behind it.
   */
  private openView(id: string, approach: THREE.Vector3) {
    const a = approach.clone().normalize();
    if (!this.hole) return a;
    const n = v3(childRing(this.hole, this.positions, id).normal).normalize();
    if (n.dot(a) < 0) n.negate();
    const side = a.clone().addScaledVector(n, -a.dot(n));
    if (side.lengthSq() < 1e-6) side.set(0, 1, 0).addScaledVector(n, -n.y);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0).addScaledVector(n, -n.x);
    side.normalize();
    return n.multiplyScalar(Math.cos(OPEN_TILT)).addScaledVector(side, Math.sin(OPEN_TILT)).normalize();
  }

  private shiftView(to: THREE.Vector3) {
    const delta = to.clone().sub(this.controls.target);
    this.controls.target.add(delta);
    this.camera.position.add(delta);
  }

  private rebuildOrbits() {
    const hole = this.hole;
    if (!hole) return;
    const show = new Set([...trail(hole), ...childrenOf(hole, hole.currentId)]);
    if (this.view.selectedId) show.add(this.view.selectedId);
    const orbits: Orbit[] = [];
    for (const id of show) {
      const star = hole.stars[id];
      if (!star?.parentId) continue;
      const role = this.roles.get(id);
      const color = role === 'trail' || role === 'current' ? COLOR.orange.clone().multiplyScalar(0.75) : COLOR.paper.clone().multiplyScalar(id === this.view.selectedId ? 0.4 : 0.16);
      orbits.push({ star: this.positions[id], ring: childRing(hole, this.positions, star.parentId), color });
    }
    this.orbits.geometry.dispose();
    this.orbits.geometry = orbitGeometry(orbits);
  }

  private labelRole(id: string): LabelRole {
    if (id === this.view.selectedId) return 'selected';
    return this.roles.get(id) ?? 'far';
  }

  private syncLabels() {
    const hole = this.hole;
    if (!hole) return this.labels.sync([]);
    const want = new Set<string>([hole.currentId, ...childrenOf(hole, hole.currentId), ...trail(hole)]);
    // a picked star shows its own neighbours too, so a branch off an earlier step can be read and reached
    if (this.view.selectedId && has(hole.stars, this.view.selectedId)) {
      want.add(this.view.selectedId);
      for (const id of childrenOf(hole, this.view.selectedId)) want.add(id);
    }
    if (this.hoveredId && has(hole.stars, this.hoveredId)) want.add(this.hoveredId);
    this.labels.sync([...want].filter((id) => has(hole.stars, id)).map((id) => ({ id, title: hole.stars[id].title, role: this.labelRole(id), loading: id === this.view.loadingId })));
  }

  private setHovered(id: string | null) {
    if (id === this.hoveredId) return;
    this.hoveredId = id;
    this.renderer.domElement.style.cursor = id ? 'pointer' : '';
    this.syncLabels();
  }

  private resize() {
    const w = this.host.clientWidth || window.innerWidth, h = this.host.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.blur.setSize(size.x, size.y);
    if (!this.hole) this.camera.position.setLength(this.landingDistance());
    // on a narrow screen the giant would sit behind the landing copy
    this.giant.visible = !!this.hole || this.camera.aspect >= 0.8;
  }

  /** Far enough back that the landing chart fits a narrow screen too. */
  private landingDistance() {
    return LANDING_VIEW.length() * Math.max(1, 0.85 / (this.camera.aspect || 1));
  }

  private pick(x: number, y: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    this.spheres.boundingSphere = null;
    const hit = this.raycaster.intersectObject(this.spheres, false)[0];
    if (hit?.instanceId !== undefined && hit.instanceId < this.ids.length) return this.ids[hit.instanceId];
    // a near miss still counts on small stars: within 18 px of a star's centre
    let best: string | null = null, bestD = 18;
    const v = new THREE.Vector3();
    for (const id of this.ids) {
      v.copy(this.shown.get(id)!).project(this.camera);
      if (v.z > 1) continue;
      const d = Math.hypot(((v.x + 1) / 2) * rect.width - (x - rect.left), ((1 - v.y) / 2) * rect.height - (y - rect.top));
      if (d < bestD) { bestD = d; best = id; }
    }
    return best;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
    this.glide = null;
  };

  private onPointerUp = (e: PointerEvent) => {
    const d = this.down;
    this.down = null;
    if (!d || this.warp || !this.hole) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 600) return;
    this.events.onPick(this.pick(e.clientX, e.clientY));
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    this.pointer = { x: e.clientX, y: e.clientY, moved: true };
  };

  private onPointerLeave = () => {
    this.pointer = null;
    this.setHovered(null);
  };

  private runWarp(now: number) {
    const w = this.warp!;
    const t = this.freezeT ?? Math.min(1, (now - w.t0) / w.dur);
    const f = warpFrame(t);
    this.controls.target.lerpVectors(w.startTarget, w.endTarget, inOutCubic(span(t, 0, 0.45)));
    if (!f.spawn) this.camera.position.lerpVectors(w.startPos, w.skim, f.travel);
    else this.camera.position.lerpVectors(w.skim, w.endPos, f.burst);
    this.camera.lookAt(this.controls.target);
    this.camera.fov = f.fov;
    this.camera.updateProjectionMatrix();
    const toTarget = w.endTarget.clone().sub(this.camera.position);
    if (toTarget.lengthSq() > 1e-6) this.sky.material.uniforms.uDir.value.copy(toTarget.normalize());
    for (const e of ['slam', 'spawn', 'done'] as const) {
      if (f[e] && !w.emitted.has(e)) {
        w.emitted.add(e);
        if (e === 'done') {
          this.warp = null;
          this.controls.target.copy(w.endTarget);
          this.controls.enabled = true;
        }
        this.events.onWarp(e);
      }
    }
    return f;
  }

  private frame = () => {
    const now = performance.now();
    const dt = now - this.last;
    this.last = now;
    this.adaptResolution(dt);
    this.applyShift(dt);
    const time = this.reduced ? 0 : now / 1000;

    let blur = 0, labelAlpha = 1;
    if (this.warp) {
      const f = this.runWarp(now);
      blur = f.blur;
      labelAlpha = f.labels;
    } else {
      if (this.glide) {
        const k = inOutCubic(span(now - this.glide.t0, 0, 700));
        this.shiftView(this.glide.from.clone().lerp(this.glide.to, k));
        if (k >= 1) this.glide = null;
      }
      this.controls.autoRotate = !this.hole && !this.reduced;
      this.controls.update();
      if (this.camera.fov !== FOV) { this.camera.fov = FOV; this.camera.updateProjectionMatrix(); }
    }

    // stars: fly out from their parent, grow in, pulse while their neighbours load
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    const flying = new Map<string, number>();
    this.ids.forEach((id, i) => {
      const role = this.roles.get(id) ?? 'far';
      const born = this.born.get(id);
      let k = 1;
      if (born !== undefined) {
        k = outCubic(span(now - born, 0, FLY_MS));
        if (k >= 1) this.born.delete(id);
      }
      flying.set(id, k);
      const star = this.hole!.stars[id];
      const target = v3(this.positions[id]);
      const pos = this.shown.get(id)!;
      if (k < 1 && star.parentId && this.shown.has(star.parentId)) pos.lerpVectors(this.shown.get(star.parentId)!, target, k);
      else pos.copy(target);
      let r = LOOK[role].r * (0.25 + 0.75 * k);
      if (id === this.hoveredId || id === this.view.selectedId) r *= 1.12;
      if (id === this.view.loadingId && !this.reduced) r *= 1 + 0.06 * Math.sin(now / 160);
      m.compose(pos, q, s.setScalar(r));
      this.spheres.setMatrixAt(i, m);
    });
    this.spheres.instanceMatrix.needsUpdate = true;

    // the degree ring draws in around the current star and turns slowly
    const ringK = this.reduced ? 1 : outExpo(span(now - this.ringBorn, 0, 1100));
    this.degree.ring.scale.setScalar(0.4 + 0.6 * ringK);
    this.degree.ring.rotation.y = time * 0.02;
    this.degree.ring.material.opacity = (this.hole ? 0.3 : 0.42) * ringK * (1 - blur);
    this.orbits.material.opacity = (this.reduced ? 1 : span(now - this.orbitsBorn, 200, 900)) * (1 - blur);

    // the selection reticle
    const sel = this.view.selectedId;
    this.reticle.visible = !!sel && !this.warp && this.shown.has(sel);
    if (this.reticle.visible && sel) {
      this.reticle.position.copy(this.shown.get(sel)!);
      this.reticle.quaternion.copy(this.camera.quaternion);
      this.reticle.scale.setScalar(LOOK[this.roles.get(sel) ?? 'far'].r * 1.12);
    }

    // the sky
    const u = this.sky.material.uniforms;
    u.uTime.value = time;
    u.uPx.value = this.renderer.getPixelRatio();
    this.renderer.getDrawingBufferSize(u.uRes.value);
    u.uWarp.value = blur * 0.6;
    this.spheres.material.uniforms.uCell.value = Math.max(1, this.renderer.getPixelRatio() * 0.9);
    this.giant.material.uniforms.uCell.value = this.spheres.material.uniforms.uCell.value;

    // hover by ray, at most once a frame
    if (this.pointer?.moved && !this.warp && this.hole) {
      this.pointer.moved = false;
      this.setHovered(this.pick(this.pointer.x, this.pointer.y));
    }

    this.placeLabels(labelAlpha, flying);

    if (blur > 0.001) {
      const c = this.controls.target.clone().project(this.camera);
      this.blur.render(this.renderer, this.scene, this.camera, new THREE.Vector2(c.x * 0.5 + 0.5, c.y * 0.5 + 0.5), blur);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private placeLabels(alpha: number, flying: Map<string, number>) {
    const rect = { width: this.host.clientWidth, height: this.host.clientHeight };
    const tanHalf = Math.tan((this.camera.fov / 2) * (Math.PI / 180));
    const v = new THREE.Vector3(), viewPos = new THREE.Vector3();
    const spots: LabelSpot[] = [];
    for (const id of this.labels.ids()) {
      const p = this.shown.get(id);
      if (!p) continue;
      viewPos.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
      v.copy(p).project(this.camera);
      const depth = -viewPos.z;
      const role = this.roles.get(id) ?? 'far';
      const rPx = (LOOK[role].r * (rect.height / 2)) / (tanHalf * Math.max(depth, 0.1));
      const base = id === this.view.selectedId || role === 'current' ? 1 : role === 'near' ? 0.92 : role === 'trail' ? 0.75 : 0.6;
      spots.push({
        id, behind: depth <= 0.1 || v.z > 1,
        x: ((v.x + 1) / 2) * rect.width, y: ((1 - v.y) / 2) * rect.height,
        offset: Math.min(rPx * (id === this.view.selectedId ? 2.3 : 1), 160) + 8, alpha: alpha * base * (flying.get(id) ?? 1),
      });
    }
    this.labels.place(spots, rect);
  }

  private adaptResolution(dt: number) {
    if (dt > 100) return; // a hidden tab or a breakpoint, not a slow frame
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 60) return;
    const mean = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (mean > 20 && this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.375);
      this.renderer.setPixelRatio(this.pixelRatio);
      this.resize();
    }
  }

  private stats() {
    return { pixelRatio: this.pixelRatio, stars: this.ids.length, warping: !!this.warp, labels: this.labels.ids().length };
  }
}
