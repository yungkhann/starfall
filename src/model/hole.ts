import { titleKey } from '../wiki/clean';
import type { WikiPage } from '../wiki/parse';

export type Star = {
  id: string;
  title: string;
  description: string;
  extract: string;
  url: string;
  parentId: string | null;
  depth: number;
  /** Creation order. The layout places stars in this order, so old stars never move. */
  seq: number;
};

export type Hole = {
  version: 1;
  lang: string;
  rootId: string;
  currentId: string;
  stars: Record<string, Star>;
  children: Record<string, string[]>;
  createdAt: string;
  nextSeq: number;
};

/** Own keys only: an article called "Constructor" must not find Object.prototype.constructor. */
export const has = (o: object, k: string) => Object.hasOwn(o, k);

function starFrom(p: WikiPage, parentId: string | null, depth: number, seq: number): Star {
  return { id: titleKey(p.title), title: p.title, description: p.description, extract: p.extract, url: p.url, parentId, depth, seq };
}

export function createHole(root: WikiPage, lang: string, now: Date = new Date()): Hole {
  const star = starFrom(root, null, 0, 0);
  return { version: 1, lang, rootId: star.id, currentId: star.id, stars: { [star.id]: star }, children: {}, createdAt: now.toISOString(), nextSeq: 1 };
}

export const childrenOf = (hole: Hole, id: string): string[] => (has(hole.children, id) ? hole.children[id] : []);

export function addChildren(hole: Hole, parentId: string, pages: WikiPage[], max = 6): Hole {
  if (!has(hole.stars, parentId)) return hole;
  const parent = hole.stars[parentId];
  const ids = [...childrenOf(hole, parentId)];
  const stars = { ...hole.stars };
  let seq = hole.nextSeq;
  for (const p of [...pages].sort((a, b) => a.rank - b.rank)) {
    if (ids.length >= max) break;
    const star = starFrom(p, parentId, parent.depth + 1, seq);
    if (has(stars, star.id)) continue;
    stars[star.id] = star;
    ids.push(star.id);
    seq++;
  }
  if (seq === hole.nextSeq) return hole;
  return { ...hole, stars, children: { ...hole.children, [parentId]: ids }, nextSeq: seq };
}

export function dive(hole: Hole, id: string): Hole {
  if (!has(hole.stars, id) || id === hole.currentId) return hole;
  return { ...hole, currentId: id };
}

export function pathTo(hole: Hole, id: string): string[] {
  const path: string[] = [];
  let at: string | null = has(hole.stars, id) ? id : null;
  while (at !== null && path.length <= Object.keys(hole.stars).length) {
    path.unshift(at);
    at = hole.stars[at].parentId;
  }
  return path;
}

export const trail = (hole: Hole) => pathTo(hole, hole.currentId);
export const stepCount = (hole: Hole) => trail(hole).length - 1;
export const isExplored = (hole: Hole, id: string) => childrenOf(hole, id).length > 0;
