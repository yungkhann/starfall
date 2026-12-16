import { describe, expect, it } from 'vitest';
import { STORAGE_KEY } from '../config';
import { addChildren, createHole } from './hole';
import { page } from '../test/pages';
import { clearHole, isHole, loadHole, saveHole } from './storage';

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  };
}

const hole = addChildren(createHole(page('Moon'), 'en'), 'moon', [page('Tides', 1)]);

describe('saved map', () => {
  it('round-trips a hole', () => {
    const store = memoryStore();
    saveHole(hole, store);
    expect(Object.keys(store.data)).toEqual([STORAGE_KEY]);
    expect(loadHole(store)).toEqual(hole);
  });

  it('ignores broken, foreign or old values', () => {
    for (const raw of ['{', 'null', '42', JSON.stringify({ version: 2 }), JSON.stringify({ ...hole, currentId: 'ghost' }), JSON.stringify({ ...hole, stars: [] })]) {
      expect(loadHole(memoryStore({ [STORAGE_KEY]: raw }))).toBeNull();
    }
    expect(loadHole(memoryStore())).toBeNull();
  });

  it('rejects a child that points at a missing star', () => {
    const broken = { ...hole, children: { moon: ['tides', 'ghost'] } };
    expect(isHole(broken)).toBe(false);
  });

  it('survives a storage that throws', () => {
    const angry = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('denied'); } };
    expect(loadHole(angry)).toBeNull();
    expect(() => saveHole(hole, angry)).not.toThrow();
    expect(() => clearHole(angry)).not.toThrow();
  });

  it('clears the saved map', () => {
    const store = memoryStore();
    saveHole(hole, store);
    clearHole(store);
    expect(loadHole(store)).toBeNull();
  });
});
