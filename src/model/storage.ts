import { STORAGE_KEY } from '../config';
import { has, type Hole, type Star } from './hole';

type Store<K extends keyof Storage> = Pick<Storage, K>;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function isStar(v: unknown, id: string, stars: Record<string, unknown>): v is Star {
  if (!isRecord(v)) return false;
  return v.id === id && typeof v.title === 'string' && typeof v.description === 'string' && typeof v.extract === 'string'
    && typeof v.url === 'string' && typeof v.depth === 'number' && typeof v.seq === 'number'
    && (v.parentId === null || (typeof v.parentId === 'string' && has(stars, v.parentId)));
}

/** A saved value we can trust: every id it mentions is a star it holds. */
export function isHole(v: unknown): v is Hole {
  if (!isRecord(v) || v.version !== 1 || typeof v.lang !== 'string' || typeof v.createdAt !== 'string' || typeof v.nextSeq !== 'number') return false;
  const { stars, children } = v;
  if (!isRecord(stars) || !isRecord(children)) return false;
  if (typeof v.rootId !== 'string' || typeof v.currentId !== 'string' || !has(stars, v.rootId) || !has(stars, v.currentId)) return false;
  if (!Object.entries(stars).every(([id, s]) => isStar(s, id, stars))) return false;
  return Object.entries(children).every(([id, list]) => has(stars, id) && Array.isArray(list) && list.every((c) => typeof c === 'string' && has(stars, c)));
}

export function saveHole(hole: Hole, store: Store<'setItem'> = localStorage): void {
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(hole));
  } catch {
    // Storage full or blocked: the map still works for this visit.
  }
}

export function loadHole(store: Store<'getItem'> = localStorage): Hole | null {
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    return isHole(value) ? value : null;
  } catch {
    return null;
  }
}

export function clearHole(store: Store<'removeItem'> = localStorage): void {
  try {
    store.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to do: the next save overwrites it anyway.
  }
}
