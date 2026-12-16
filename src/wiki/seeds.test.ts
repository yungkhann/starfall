import { describe, expect, it } from 'vitest';
import { titleKey } from './clean';
import { pickSeed, SEEDS } from './seeds';

describe('SEEDS', () => {
  it('holds at least a hundred distinct starting topics', () => {
    expect(SEEDS.length).toBeGreaterThanOrEqual(100);
    expect(new Set(SEEDS.map(titleKey)).size).toBe(SEEDS.length);
  });
});

describe('pickSeed', () => {
  it('never repeats a recent topic', () => {
    expect(pickSeed([SEEDS[0]], () => 0)).not.toBe(SEEDS[0]);
    for (let i = 0; i < 50; i++) expect(pickSeed(SEEDS.slice(0, 99))).not.toBe(SEEDS[3]);
  });

  it('still answers when every seed is recent', () => {
    expect(SEEDS).toContain(pickSeed([...SEEDS], () => 0.5));
  });
});
