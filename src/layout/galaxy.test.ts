import { describe, expect, it } from 'vitest';
import { addChildren, createHole, type Hole } from '../model/hole';
import { page, six } from '../test/pages';
import { childRing, layoutGalaxy, type Vec3 } from './galaxy';

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Five levels down one trail (always through child 1), plus six more on a side branch. */
function deepHole(): Hole {
  let h = addChildren(createHole(page('Moon'), 'en'), 'moon', six('L1'));
  let at = 'l1 1';
  for (let level = 2; level <= 5; level++) {
    h = addChildren(h, at, six(`L${level}`));
    at = `l${level} 1`;
  }
  return addChildren(h, 'l1 4', six('Side'));
}

describe('layoutGalaxy', () => {
  it('is the same every time for the same map', () => {
    expect(layoutGalaxy(deepHole())).toEqual(layoutGalaxy(deepHole()));
  });

  it('puts the root at the centre and its six on a ring of 16', () => {
    const h = addChildren(createHole(page('Moon'), 'en'), 'moon', six('Tide'));
    const pos = layoutGalaxy(h);
    expect(pos.moon).toEqual([0, 0, 0]);
    for (const id of h.children.moon) expect(Math.abs(dist(pos[id], [0, 0, 0]) - 16)).toBeLessThan(0.5);
  });

  it('grows deeper stars away from where they came from', () => {
    const h = deepHole();
    const pos = layoutGalaxy(h);
    const growth = sub(pos['l1 1'], pos.moon);
    for (const id of h.children['l1 1']) expect(dot(sub(pos[id], pos['l1 1']), growth)).toBeGreaterThan(0);
  });

  it('keeps every pair of stars at least 4 apart', () => {
    const pos = Object.values(layoutGalaxy(deepHole()));
    expect(pos.length).toBe(37);
    let min = Infinity;
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) min = Math.min(min, dist(pos[i], pos[j]));
    expect(min).toBeGreaterThanOrEqual(4);
  });

  it('never moves stars that are already placed', () => {
    const before = deepHole();
    const after = addChildren(before, 'l1 2', six('Late'));
    const a = layoutGalaxy(before), b = layoutGalaxy(after);
    for (const id of Object.keys(a)) expect(b[id]).toEqual(a[id]);
  });
});

describe('childRing', () => {
  it('is the ring of 16 around the root', () => {
    const h = addChildren(createHole(page('Moon'), 'en'), 'moon', six('Tide'));
    const ring = childRing(h, layoutGalaxy(h), 'moon');
    expect(ring.centre).toEqual([0, 0, 0]);
    expect(ring.radius).toBe(16);
  });

  it('passes through the children of a deeper star', () => {
    const h = deepHole();
    const pos = layoutGalaxy(h);
    const ring = childRing(h, pos, 'l1 1');
    for (const id of h.children['l1 1'].slice(0, 2)) {
      const d = sub(pos[id], ring.centre);
      const along = dot(d, ring.normal);
      const across = Math.sqrt(Math.max(0, dot(d, d) - along * along));
      expect(Math.abs(across - ring.radius)).toBeLessThan(2.5);
    }
  });
});
