import { describe, expect, it } from 'vitest';
import { warpFrame } from './warp';

describe('warpFrame', () => {
  it('starts at rest', () => {
    expect(warpFrame(0)).toMatchObject({ travel: 0, blur: 0, fov: 48, labels: 1, slam: false, spawn: false, done: false });
  });

  it('ends at rest with everything landed', () => {
    expect(warpFrame(1)).toMatchObject({ burst: 1, blur: 0, fov: 48, labels: 1, slam: true, spawn: true, done: true });
  });

  it('is at full speed just before the burst', () => {
    expect(warpFrame(0.6).blur).toBeGreaterThan(0.9);
    expect(warpFrame(0.6).fov).toBeGreaterThan(76);
  });

  it('never travels backwards', () => {
    let last = -1;
    for (let i = 0; i <= 100; i++) {
      const { travel } = warpFrame(i / 100);
      expect(travel).toBeGreaterThanOrEqual(last);
      last = travel;
    }
  });

  it('clamps time outside the warp', () => {
    expect(warpFrame(-1)).toEqual(warpFrame(0));
    expect(warpFrame(3)).toEqual(warpFrame(1));
  });

  it('slams at the halfway mark and spawns at the burst', () => {
    expect(warpFrame(0.49).slam).toBe(false);
    expect(warpFrame(0.51).slam).toBe(true);
    expect(warpFrame(0.61).spawn).toBe(false);
    expect(warpFrame(0.63).spawn).toBe(true);
  });
});
