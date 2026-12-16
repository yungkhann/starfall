import { describe, expect, it } from 'vitest';
import { page, six } from '../test/pages';
import { addChildren, createHole, dive, isExplored, pathTo, stepCount, trail } from './hole';

describe('createHole', () => {
  it('starts with the root as the current star', () => {
    const h = createHole(page('Moon'), 'en', new Date('2026-12-17T10:00:00Z'));
    expect(h.rootId).toBe('moon');
    expect(h.currentId).toBe('moon');
    expect(h.stars.moon).toMatchObject({ title: 'Moon', depth: 0, parentId: null, seq: 0 });
    expect(h.createdAt).toBe('2026-12-17T10:00:00.000Z');
    expect(h.version).toBe(1);
    expect(trail(h)).toEqual(['moon']);
    expect(stepCount(h)).toBe(0);
  });
});

describe('addChildren', () => {
  const h0 = createHole(page('Moon'), 'en');

  it('adds up to six children in rank order', () => {
    const h = addChildren(h0, 'moon', six('Tide'));
    expect(h.children.moon).toEqual(['tide 1', 'tide 2', 'tide 3', 'tide 4', 'tide 5', 'tide 6']);
    expect(h.stars['tide 3']).toMatchObject({ parentId: 'moon', depth: 1, seq: 3 });
    expect(isExplored(h, 'moon')).toBe(true);
    expect(isExplored(h, 'tide 1')).toBe(false);
  });

  it('never goes past six children for one star', () => {
    const h = addChildren(addChildren(h0, 'moon', six('Tide')), 'moon', six('More'));
    expect(h.children.moon).toHaveLength(6);
    expect(h.stars['more 1']).toBeUndefined();
  });

  it('skips topics already anywhere on the map', () => {
    const h1 = addChildren(h0, 'moon', [page('Tides', 1), page('Apollo 11', 2)]);
    const h2 = addChildren(h1, 'tides', [page('Moon', 1), page('Apollo 11', 2), page('Spring tide', 3)]);
    expect(h2.children.tides).toEqual(['spring tide']);
  });

  it('does not change the hole it was given', () => {
    const before = JSON.stringify(h0);
    addChildren(h0, 'moon', six('Tide'));
    expect(JSON.stringify(h0)).toBe(before);
  });

  it('handles titles that match built-in object names', () => {
    const h = addChildren(h0, 'moon', [page('Constructor', 1), page('ToString', 2), page('HasOwnProperty', 3)]);
    expect(h.children.moon).toEqual(['constructor', 'tostring', 'hasownproperty']);
    expect(isExplored(h, 'constructor')).toBe(false);
    expect(trail(dive(h, 'constructor'))).toEqual(['moon', 'constructor']);
  });

  it('ignores an unknown parent', () => {
    expect(addChildren(h0, 'nope', six('X'))).toBe(h0);
  });
});

describe('dive and trail', () => {
  const h0 = createHole(page('Moon'), 'en');
  const h1 = addChildren(h0, 'moon', [page('Tides', 1), page('Far side of the Moon', 2)]);
  const h2 = addChildren(dive(h1, 'tides'), 'tides', [page('Spring tide', 1)]);
  const h3 = dive(h2, 'spring tide');

  it('follows the path from the root', () => {
    expect(trail(h3)).toEqual(['moon', 'tides', 'spring tide']);
    expect(stepCount(h3)).toBe(2);
    expect(pathTo(h3, 'far side of the moon')).toEqual(['moon', 'far side of the moon']);
  });

  it('rewinds when diving elsewhere, keeping the old branch on the map', () => {
    const h4 = dive(h3, 'far side of the moon');
    expect(trail(h4)).toEqual(['moon', 'far side of the moon']);
    expect(h4.stars['spring tide']).toBeDefined();
    expect(stepCount(h4)).toBe(1);
  });

  it('ignores an unknown star', () => {
    expect(dive(h3, 'nope')).toBe(h3);
  });
});
