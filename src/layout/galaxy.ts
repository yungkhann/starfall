import { hash } from '../lib/ease';
import { childrenOf, type Hole } from '../model/hole';

export type Vec3 = [number, number, number];

export const LAYOUT = { ringRadius: 16, coneRadius: 15, halfAngle: 1.0, minGap: 5, rootAxis: [0.3, 1, 0.15] as Vec3, slots: 6 };

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(...a) || 1));
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A point on a cone of the given half-angle around axis d, at angle theta, distance r from the apex. */
function onCone(apex: Vec3, d: Vec3, half: number, theta: number, r: number): Vec3 {
  const helper: Vec3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(d, helper));
  const w = norm(cross(d, u));
  const around = add(scale(u, Math.cos(theta)), scale(w, Math.sin(theta)));
  return add(apex, scale(add(scale(d, Math.cos(half)), scale(around, Math.sin(half))), r));
}

/**
 * Where every star sits. Stars are placed in creation order and only ever avoid stars placed
 * before them, so a star's position never changes once it exists.
 */
export function layoutGalaxy(hole: Hole): Record<string, Vec3> {
  const pos: Record<string, Vec3> = {};
  const placed: Vec3[] = [];
  const stars = Object.values(hole.stars).sort((a, b) => a.seq - b.seq);
  for (const star of stars) {
    if (star.parentId === null || !Object.hasOwn(pos, star.parentId)) {
      // the root (or, in a damaged map, an orphan) sits at the centre
      pos[star.id] = [0, 0, 0];
      placed.push(pos[star.id]);
      continue;
    }
    const parent = hole.stars[star.parentId];
    const p = pos[parent.id];
    const fromRoot = parent.parentId === null;
    const axis = fromRoot ? norm(LAYOUT.rootAxis) : norm(sub(p, pos[parent.parentId!]));
    const half = fromRoot ? Math.PI / 2 : LAYOUT.halfAngle;
    const h = hash(star.title);
    const r = fromRoot ? LAYOUT.ringRadius : LAYOUT.coneRadius * (0.9 + 0.2 * ((h % 1000) / 1000));
    const slot = Math.max(0, childrenOf(hole, parent.id).indexOf(star.id));
    const twist = (hash(parent.title) / 2 ** 32) * Math.PI * 2;
    const base = twist + (slot / LAYOUT.slots) * Math.PI * 2;

    let best: Vec3 = onCone(p, axis, half, base, r);
    let bestGap = -1;
    search: for (const radius of [r, r * 1.3, r * 1.6]) {
      for (let k = 0; k < 12; k++) {
        const c = onCone(p, axis, half, base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6), radius);
        const gap = placed.reduce((m, q) => Math.min(m, dist(c, q)), Infinity);
        if (gap > bestGap) { best = c; bestGap = gap; }
        if (gap >= LAYOUT.minGap) break search;
      }
    }
    pos[star.id] = best;
    placed.push(best);
  }
  return pos;
}

/** The direction a star's children grow in. */
export function growthAxis(hole: Hole, pos: Record<string, Vec3>, id: string): Vec3 {
  const star = hole.stars[id];
  if (!star || star.parentId === null || !Object.hasOwn(pos, star.parentId)) return norm(LAYOUT.rootAxis);
  return norm(sub(pos[id], pos[star.parentId]));
}

/** The circle a star's children sit on: where the degree ring is drawn. */
export function childRing(hole: Hole, pos: Record<string, Vec3>, id: string): { centre: Vec3; normal: Vec3; radius: number } {
  const normal = growthAxis(hole, pos, id);
  const p = pos[id] ?? [0, 0, 0];
  if (hole.stars[id]?.parentId === null) return { centre: p, normal, radius: LAYOUT.ringRadius };
  return { centre: add(p, scale(normal, Math.cos(LAYOUT.halfAngle) * LAYOUT.coneRadius)), normal, radius: Math.sin(LAYOUT.halfAngle) * LAYOUT.coneRadius };
}
