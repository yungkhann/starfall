import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { initialState, reducer, type AppState } from './app/state';
import { LANG } from './config';
import { useReducedMotion } from './lib/useReducedMotion';
import { createHole, has } from './model/hole';
import { clearHole, loadHole, saveHole } from './model/storage';
import type { GalaxyScene } from './scene/GalaxyScene';
import { WARP_MS } from './scene/warp';
import { Galaxy } from './ui/Galaxy';
import { Grain } from './ui/Grain';
import { Landing } from './ui/Landing';
import { Notice } from './ui/Notice';
import { PosterDialog } from './ui/PosterDialog';
import { StarCard } from './ui/StarCard';
import { TitleSlam } from './ui/TitleSlam';
import { TopBar } from './ui/TopBar';
import { TrailList } from './ui/TrailList';
import { fetchRelated, fetchTopic, randomTopic, WikiError } from './wiki/api';
import { titleKey } from './wiki/clean';
import type { WikiPage } from './wiki/parse';

function init(): AppState {
  const saved = loadHole();
  return saved ? reducer(initialState, { type: 'restore', hole: saved }) : initialState;
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
const messageOf = (e: unknown) => (e instanceof WikiError ? e.message : "Can't reach Wikipedia right now.");

/** The slam holds until ~700 ms after the warp lands. */
const SLAM_HOLD_MS = WARP_MS * 0.5 + 700 - 230;

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, init);
  const reducedMotion = useReducedMotion();
  const sceneRef = useRef<GalaxyScene | null>(null);
  const holeRef = useRef(state.hole);
  useLayoutEffect(() => { holeRef.current = state.hole; });
  const recent = useRef<string[]>([]);
  const startCtrl = useRef<AbortController | null>(null);
  const [startingTitle, setStartingTitle] = useState<string | null>(null);
  const [posterOpen, setPosterOpen] = useState(false);
  const { hole, phase, selectedId, loadingId } = state;

  // the map keeps itself: a short debounce, and at once when the page goes away
  useEffect(() => {
    const t = setTimeout(() => (hole ? saveHole(hole) : clearHole()), 300);
    return () => clearTimeout(t);
  }, [hole]);
  useEffect(() => {
    const flush = () => { if (holeRef.current) saveHole(holeRef.current); };
    addEventListener('pagehide', flush);
    return () => removeEventListener('pagehide', flush);
  }, []);

  // ask Wikipedia for the neighbours of the star being charted
  useEffect(() => {
    const h = holeRef.current;
    if (!loadingId || !h || !has(h.stars, loadingId)) return;
    const ctrl = new AbortController();
    const exclude = new Set(Object.values(h.stars).map((s) => titleKey(s.title)));
    fetchRelated(h.stars[loadingId].title, exclude, ctrl.signal)
      .then((pages) => dispatch({ type: 'childrenLoaded', id: loadingId, pages }))
      .catch((e) => { if (!isAbort(e)) dispatch({ type: 'childrenFailed', id: loadingId }); });
    return () => ctrl.abort();
  }, [loadingId]);

  const start = useCallback(async (label: string | null, pick: (signal: AbortSignal) => Promise<WikiPage>) => {
    startCtrl.current?.abort();
    const ctrl = new AbortController();
    startCtrl.current = ctrl;
    setStartingTitle(label);
    dispatch({ type: 'startRequested' });
    try {
      const root = await pick(ctrl.signal);
      const pages = await fetchRelated(root.title, new Set([titleKey(root.title)]), ctrl.signal);
      if (ctrl.signal.aborted) return;
      recent.current = [root.title, ...recent.current].slice(0, 30);
      dispatch({ type: 'started', hole: createHole(root, LANG), pages });
    } catch (e) {
      if (!isAbort(e) && !ctrl.signal.aborted) dispatch({ type: 'startFailed', text: messageOf(e) });
    }
  }, []);

  const closeCard = useCallback(() => {
    const id = selectedId;
    dispatch({ type: 'select', id: null });
    if (id) requestAnimationFrame(() => sceneRef.current?.focusLabel(id));
  }, [selectedId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && selectedId && !posterOpen) closeCard(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [selectedId, closeCard, posterOpen]);

  // after a warp lands, keyboard focus goes to the star you arrived at
  const wasWarping = useRef(false);
  useEffect(() => {
    if (wasWarping.current && phase === 'exploring' && hole && document.activeElement === document.body) {
      sceneRef.current?.focusLabel(hole.currentId);
    }
    wasWarping.current = phase === 'warping';
  }, [phase, hole]);

  useEffect(() => {
    document.title = hole ? `${hole.stars[hole.currentId].title} · Rabbit Hole` : 'Rabbit Hole';
  }, [hole]);

  const onWarp = useCallback((e: 'slam' | 'spawn' | 'done') => {
    dispatch({ type: e === 'slam' ? 'warpSlam' : e === 'spawn' ? 'warpSpawn' : 'warpDone' });
  }, []);

  const showLanding = phase === 'landing' || phase === 'starting' || state.noGalaxy;
  const loadingTitle = hole && loadingId && has(hole.stars, loadingId) ? hole.stars[loadingId].title : null;

  return (
    <div className="app" data-phase={phase}>
      <Galaxy
        hole={hole}
        phase={phase}
        selectedId={selectedId}
        loadingId={loadingId}
        warpTo={state.warpTo}
        reducedMotion={reducedMotion}
        sceneRef={sceneRef}
        onPick={(id) => dispatch({ type: 'select', id })}
        onWarp={onWarp}
        onUnavailable={() => dispatch({ type: 'galaxyFailed' })}
      />
      {showLanding && (
        <Landing
          starting={phase === 'starting'}
          startingTitle={startingTitle}
          error={state.startError}
          noGalaxy={state.noGalaxy}
          onPick={(title) => start(title, (signal) => fetchTopic(title, signal))}
          onRandom={() => start(null, () => randomTopic(recent.current))}
        />
      )}
      {hole && !showLanding && (
        <>
          <TopBar canPoster={phase === 'exploring'} onNewTopic={() => dispatch({ type: 'reset' })} onPoster={() => { dispatch({ type: 'select', id: null }); setPosterOpen(true); }} />
          <TrailList hole={hole} onSelect={(id) => dispatch({ type: 'select', id })} />
        </>
      )}
      {hole && phase === 'exploring' && selectedId && (
        <StarCard hole={hole} id={selectedId} busy={false} onDive={(id) => dispatch({ type: 'diveRequested', id })} onClose={closeCard} />
      )}
      {state.notice && phase === 'exploring' && (
        <Notice notice={state.notice} onRetry={() => dispatch({ type: 'retry' })} onDismiss={() => dispatch({ type: 'dismissNotice' })} />
      )}
      {posterOpen && hole && phase === 'exploring' && <PosterDialog hole={hole} onClose={() => setPosterOpen(false)} />}
      {state.slam && (
        <TitleSlam key={state.slam.key} title={state.slam.title} holdMs={SLAM_HOLD_MS} reducedMotion={reducedMotion} onDone={() => dispatch({ type: 'slamDone' })} />
      )}
      <p className="sr-only" role="status">{loadingTitle ? `Charting stars near ${loadingTitle}…` : ''}</p>
      <Grain />
    </div>
  );
}
