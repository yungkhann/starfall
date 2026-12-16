import * as THREE from 'three';
import { HEX } from '../config';
import type { Vec3 } from '../layout/galaxy';
import { createStreakField, type FieldStar } from './shaders/streaks';

export const COLOR = {
  ink: new THREE.Color(HEX.ink),
  orange: new THREE.Color(HEX.orange),
  lime: new THREE.Color(HEX.lime),
  blue: new THREE.Color(HEX.blue),
  paper: new THREE.Color(HEX.paper),
};

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The stipple sky: mostly paper grains, a few orange and lime. No blue, so the blur never mixes purple. */
export function createSky(count = 8000) {
  const r = rng(3);
  const gauss = () => (r() + r() + r() - 1.5) / 1.5;
  const stars: FieldStar[] = [];
  for (let i = 0; i < count; i++) {
    const pick = r();
    const base = pick < 0.88 ? COLOR.paper : pick < 0.97 ? COLOR.orange : COLOR.lime;
    stars.push({
      pos: [gauss() * 240, gauss() * 120, gauss() * 240],
      color: base.clone().multiplyScalar(0.3 + r() * 0.7),
      size: 0.2 + r() * r() * 0.85,
      seed: r(),
    });
  }
  return createStreakField(stars, { twinkle: 0.35, stretch: 90 });
}

/** Points along a circle through `start`, centred on `centre`, in the plane holding `normal`. */
function circle(centre: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, radius: number, segments: number, out: number[]) {
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2, a1 = ((i + 1) / segments) * Math.PI * 2;
    out.push(
      centre.x + (u.x * Math.cos(a0) + v.x * Math.sin(a0)) * radius, centre.y + (u.y * Math.cos(a0) + v.y * Math.sin(a0)) * radius, centre.z + (u.z * Math.cos(a0) + v.z * Math.sin(a0)) * radius,
      centre.x + (u.x * Math.cos(a1) + v.x * Math.sin(a1)) * radius, centre.y + (u.y * Math.cos(a1) + v.y * Math.sin(a1)) * radius, centre.z + (u.z * Math.cos(a1) + v.z * Math.sin(a1)) * radius,
    );
  }
}

export type Orbit = { star: Vec3; ring: { centre: Vec3; normal: Vec3 }; color: THREE.Color };

/**
 * Engraved orbits, Cellarius style: each star gets a circle in the plane of its siblings' ring,
 * centred on the ring's axis and passing exactly through the star. Siblings make one band of
 * close concentric hairlines. All in one draw.
 */
export function orbitGeometry(orbits: Orbit[]): THREE.BufferGeometry {
  const pts: number[] = [], cols: number[] = [];
  const star = new THREE.Vector3(), centre = new THREE.Vector3(), normal = new THREE.Vector3();
  for (const o of orbits) {
    star.fromArray(o.star);
    normal.fromArray(o.ring.normal).normalize();
    centre.fromArray(o.ring.centre);
    const d = star.clone().sub(centre);
    const onAxis = centre.clone().addScaledVector(normal, d.dot(normal));
    const radial = star.clone().sub(onAxis);
    const radius = radial.length();
    if (radius < 1e-3) continue;
    const u = radial.normalize();
    const v = new THREE.Vector3().crossVectors(normal, u).normalize();
    const before = pts.length;
    circle(onAxis, u, v, radius, 128, pts);
    for (let i = before; i < pts.length; i += 3) cols.push(o.color.r, o.color.g, o.color.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return g;
}

export function createOrbits() {
  return new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
}

/** The engraved degree ring (from the Orrery prototype): ticks every 5°, long ones every 30°, drawn in the XZ plane. */
export function degreeRingGeometry(radius: number): THREE.BufferGeometry {
  const pts: number[] = [];
  const centre = new THREE.Vector3();
  circle(centre, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), radius, 180, pts);
  circle(centre, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), radius + 2.6, 180, pts);
  for (let d = 0; d < 360; d += 5) {
    const a = (d / 180) * Math.PI;
    const len = d % 30 === 0 ? 2.6 : d % 10 === 0 ? 1.2 : 0.6;
    pts.push(Math.cos(a) * radius, 0, Math.sin(a) * radius, Math.cos(a) * (radius + len), 0, Math.sin(a) * (radius + len));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

export function createDegreeRing() {
  const ring = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: COLOR.paper, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  const holder = new THREE.Group();
  holder.add(ring);
  return { holder, ring };
}

/** The lime reticle around the selected star: a thin ring with four ticks, always facing the camera. */
export function createReticle() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: COLOR.lime, transparent: true, depthWrite: false, depthTest: false });
  group.add(new THREE.Mesh(new THREE.RingGeometry(1.45, 1.53, 96), mat));
  const ticks: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    ticks.push(Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0, Math.cos(a) * 2.05, Math.sin(a) * 2.05, 0);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(ticks, 3));
  group.add(new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: COLOR.lime, transparent: true, depthWrite: false, depthTest: false })));
  group.renderOrder = 10;
  group.children.forEach((c) => (c.renderOrder = 10));
  return group;
}
