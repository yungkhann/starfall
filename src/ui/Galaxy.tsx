import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { Phase } from '../app/state';
import type { Hole } from '../model/hole';
import { GalaxyScene, type SceneEvents } from '../scene/GalaxyScene';

type Props = {
  hole: Hole | null;
  phase: Phase;
  selectedId: string | null;
  loadingId: string | null;
  warpTo: string | null;
  reducedMotion: boolean;
  sceneRef: RefObject<GalaxyScene | null>;
  /** The scene could not be made: no WebGL in this browser. */
  onUnavailable(): void;
} & SceneEvents;

/** Hosts the three.js scene; React only tells it what changed. */
export function Galaxy({ hole, phase, selectedId, loadingId, warpTo, reducedMotion, sceneRef, onPick, onWarp, onUnavailable }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const firstHoleRef = useRef(true);
  const events = useRef({ onPick, onWarp, onUnavailable });
  useLayoutEffect(() => { events.current = { onPick, onWarp, onUnavailable }; });

  useEffect(() => {
    let scene: GalaxyScene;
    try {
      scene = new GalaxyScene(hostRef.current!, labelsRef.current!, {
        onPick: (id) => events.current.onPick(id),
        onWarp: (e) => events.current.onWarp(e),
      }, { reducedMotion });
    } catch {
      events.current.onUnavailable();
      return;
    }
    sceneRef.current = scene;
    firstHoleRef.current = true;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
    // the scene lives as long as the page; later changes go through its methods
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // a restored map appears in place; everything after that flies out
    const animateNew = !(firstHoleRef.current && phase === 'exploring');
    if (hole) firstHoleRef.current = false;
    sceneRef.current?.setHole(hole, { selectedId, loadingId, animateNew });
    // phase is read, not watched: it only matters for the first map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hole, selectedId, loadingId]);

  useEffect(() => {
    if (warpTo) sceneRef.current?.warpTo(warpTo);
  }, [warpTo, sceneRef]);

  useEffect(() => {
    if (selectedId) sceneRef.current?.focus(selectedId);
  }, [selectedId, sceneRef]);

  useEffect(() => sceneRef.current?.setReducedMotion(reducedMotion), [reducedMotion, sceneRef]);

  return (
    <div className="stage" ref={hostRef}>
      <div className="labels" ref={labelsRef} />
    </div>
  );
}
