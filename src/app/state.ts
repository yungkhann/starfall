import { addChildren, dive, has, isExplored, type Hole } from '../model/hole';
import type { WikiPage } from '../wiki/parse';

export type Phase = 'landing' | 'starting' | 'exploring' | 'warping';
export type Notice = { kind: 'error' | 'empty'; text: string; retryId?: string } | null;

export type AppState = {
  phase: Phase;
  hole: Hole | null;
  selectedId: string | null;
  /** The star the running warp is heading for. */
  warpTo: string | null;
  /** Related stars that arrived before the warp reached the point where they fly out. */
  pendingChildren: { id: string; pages: WikiPage[] } | null;
  spawned: boolean;
  /** The star whose related articles are being fetched. */
  loadingId: string | null;
  notice: Notice;
  slam: { title: string; key: number } | null;
  startError: string | null;
  /** The browser could not draw the galaxy (no WebGL): nothing can start or dive. */
  noGalaxy: boolean;
};

export type Action =
  | { type: 'restore'; hole: Hole }
  | { type: 'startRequested' }
  | { type: 'startFailed'; text: string }
  | { type: 'started'; hole: Hole; pages: WikiPage[] }
  | { type: 'select'; id: string | null }
  | { type: 'diveRequested'; id: string }
  | { type: 'warpSlam' }
  | { type: 'warpSpawn' }
  | { type: 'warpDone' }
  | { type: 'slamDone' }
  | { type: 'childrenLoaded'; id: string; pages: WikiPage[] }
  | { type: 'childrenFailed'; id: string }
  | { type: 'retry' }
  | { type: 'dismissNotice' }
  | { type: 'reset' }
  | { type: 'galaxyFailed' };

export const initialState: AppState = {
  phase: 'landing', hole: null, selectedId: null, warpTo: null, pendingChildren: null, spawned: false,
  loadingId: null, notice: null, slam: null, startError: null, noGalaxy: false,
};

const titleOf = (hole: Hole, id: string) => (has(hole.stars, id) ? hole.stars[id].title : id);

/** Adds a star's related articles, or says Wikipedia found nothing new. */
function applyChildren(s: AppState, id: string, pages: WikiPage[]): AppState {
  if (!s.hole) return s;
  const hole = addChildren(s.hole, id, pages);
  const notice: Notice = hole === s.hole && !isExplored(s.hole, id)
    ? { kind: 'empty', text: `Wikipedia has nothing close to ${titleOf(s.hole, id)}. Try another star.` }
    : s.notice;
  return { ...s, hole, notice, loadingId: s.loadingId === id ? null : s.loadingId, pendingChildren: null };
}

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'restore':
      // a map saved while its newest star was still loading asks again
      return {
        ...initialState, phase: 'exploring', hole: a.hole, noGalaxy: s.noGalaxy,
        loadingId: isExplored(a.hole, a.hole.currentId) ? null : a.hole.currentId,
      };
    case 'startRequested':
      if (s.noGalaxy) return s;
      return { ...s, phase: 'starting', startError: null };
    case 'startFailed':
      return { ...s, phase: 'landing', startError: a.text };
    case 'started':
      return { ...initialState, phase: 'warping', hole: a.hole, warpTo: a.hole.rootId, pendingChildren: { id: a.hole.rootId, pages: a.pages }, slam: s.slam };
    case 'select':
      if (s.phase !== 'exploring' || !s.hole) return s;
      return { ...s, selectedId: a.id !== null && has(s.hole.stars, a.id) ? a.id : null };
    case 'diveRequested': {
      if (s.noGalaxy || s.phase !== 'exploring' || !s.hole || !has(s.hole.stars, a.id) || a.id === s.hole.currentId) return s;
      return {
        ...s, phase: 'warping', hole: dive(s.hole, a.id), warpTo: a.id, selectedId: null, spawned: false,
        pendingChildren: null, loadingId: isExplored(s.hole, a.id) ? null : a.id, notice: null,
      };
    }
    // the scene's warp beats only count while a warp is on: a reset can cut one short
    case 'warpSlam':
      if (s.phase !== 'warping' || !s.hole || !s.warpTo) return s;
      return { ...s, slam: { title: titleOf(s.hole, s.warpTo), key: (s.slam?.key ?? 0) + 1 } };
    case 'warpSpawn': {
      if (s.phase !== 'warping') return s;
      const next = { ...s, spawned: true };
      return s.pendingChildren ? applyChildren(next, s.pendingChildren.id, s.pendingChildren.pages) : next;
    }
    case 'warpDone':
      if (s.phase !== 'warping') return s;
      return { ...s, phase: 'exploring', warpTo: null, spawned: false };
    case 'slamDone':
      return { ...s, slam: null };
    case 'childrenLoaded':
      if (s.phase === 'warping' && !s.spawned && s.warpTo === a.id) return { ...s, pendingChildren: { id: a.id, pages: a.pages } };
      return applyChildren(s, a.id, a.pages);
    case 'childrenFailed':
      if (!s.hole) return s;
      return {
        ...s, loadingId: s.loadingId === a.id ? null : s.loadingId, pendingChildren: null,
        notice: { kind: 'error', text: `Couldn't load the stars near ${titleOf(s.hole, a.id)}.`, retryId: a.id },
      };
    case 'retry':
      if (!s.notice?.retryId) return s;
      return { ...s, loadingId: s.notice.retryId, notice: null };
    case 'dismissNotice':
      return { ...s, notice: null };
    case 'reset':
      return { ...initialState, noGalaxy: s.noGalaxy };
    case 'galaxyFailed':
      return { ...s, noGalaxy: true };
  }
}

/** True when diving into this star has to ask Wikipedia for its neighbours. */
export const needsFetch = (s: AppState, id: string) => !!s.hole && has(s.hole.stars, id) && !isExplored(s.hole, id);
