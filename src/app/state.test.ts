import { describe, expect, it } from 'vitest';
import { addChildren, createHole, trail } from '../model/hole';
import { page, six } from '../test/pages';
import { initialState, reducer, type Action, type AppState } from './state';

const run = (s: AppState, ...actions: Action[]) => actions.reduce(reducer, s);
const moonHole = () => createHole(page('Moon'), 'en');

/** A map with Moon explored, exploring, nothing selected. */
function exploring(): AppState {
  return run(initialState, { type: 'restore', hole: addChildren(moonHole(), 'moon', six('Tide')) });
}

describe('starting a hole', () => {
  it('goes from landing to starting to a first warp into the root', () => {
    const s1 = run(initialState, { type: 'startRequested' });
    expect(s1.phase).toBe('starting');
    const s2 = run(s1, { type: 'started', hole: moonHole(), pages: six('Tide') });
    expect(s2.phase).toBe('warping');
    expect(s2.warpTo).toBe('moon');
    expect(s2.hole?.children.moon).toBeUndefined();
    const s3 = run(s2, { type: 'warpSpawn' });
    expect(s3.hole?.children.moon).toHaveLength(6);
    expect(run(s3, { type: 'warpDone' }).phase).toBe('exploring');
  });

  it('returns to landing with the message when starting fails', () => {
    const s = run(initialState, { type: 'startRequested' }, { type: 'startFailed', text: "Can't reach Wikipedia right now." });
    expect(s.phase).toBe('landing');
    expect(s.startError).toBe("Can't reach Wikipedia right now.");
  });
});

describe('selecting', () => {
  it('selects a star on the map and clears with null', () => {
    const s = run(exploring(), { type: 'select', id: 'tide 2' });
    expect(s.selectedId).toBe('tide 2');
    expect(run(s, { type: 'select', id: null }).selectedId).toBeNull();
  });

  it('ignores a star that is not on the map', () => {
    expect(run(exploring(), { type: 'select', id: 'ghost' }).selectedId).toBeNull();
  });
});

describe('diving', () => {
  it('moves the trail, closes the card and starts a warp with a fetch', () => {
    const s = run(exploring(), { type: 'select', id: 'tide 2' }, { type: 'diveRequested', id: 'tide 2' });
    expect(s.phase).toBe('warping');
    expect(s.warpTo).toBe('tide 2');
    expect(s.selectedId).toBeNull();
    expect(s.loadingId).toBe('tide 2');
    expect(trail(s.hole!)).toEqual(['moon', 'tide 2']);
  });

  it('ignores a dive while a warp runs', () => {
    const warping = run(exploring(), { type: 'diveRequested', id: 'tide 2' });
    expect(run(warping, { type: 'diveRequested', id: 'tide 3' })).toBe(warping);
  });

  it('ignores a dive into the current star', () => {
    const s = exploring();
    expect(run(s, { type: 'diveRequested', id: 'moon' })).toBe(s);
  });

  it('does not fetch again for an explored star (rewind)', () => {
    const deep = run(exploring(), { type: 'diveRequested', id: 'tide 2' }, { type: 'childrenLoaded', id: 'tide 2', pages: six('Deep') }, { type: 'warpSpawn' }, { type: 'warpDone' });
    const back = run(deep, { type: 'diveRequested', id: 'moon' });
    expect(back.loadingId).toBeNull();
    expect(trail(back.hole!)).toEqual(['moon']);
    expect(back.hole?.stars['deep 1']).toBeDefined();
  });

  it('holds stars that arrive early until the warp spawns them', () => {
    const s1 = run(exploring(), { type: 'diveRequested', id: 'tide 2' }, { type: 'childrenLoaded', id: 'tide 2', pages: six('Deep') });
    expect(s1.hole?.children['tide 2']).toBeUndefined();
    const s2 = run(s1, { type: 'warpSpawn' });
    expect(s2.hole?.children['tide 2']).toHaveLength(6);
    expect(s2.loadingId).toBeNull();
  });

  it('adds stars that arrive late straight away', () => {
    const s = run(exploring(), { type: 'diveRequested', id: 'tide 2' }, { type: 'warpSpawn' }, { type: 'childrenLoaded', id: 'tide 2', pages: six('Deep') });
    expect(s.hole?.children['tide 2']).toHaveLength(6);
    expect(s.loadingId).toBeNull();
  });

  it('says so when Wikipedia has nothing new close by', () => {
    const s = run(exploring(), { type: 'diveRequested', id: 'tide 2' }, { type: 'warpSpawn' }, { type: 'childrenLoaded', id: 'tide 2', pages: [] });
    expect(s.notice).toEqual({ kind: 'empty', text: 'Wikipedia has nothing close to Tide 2. Try another star.' });
  });

  it('offers a retry when the stars fail to load', () => {
    const s1 = run(exploring(), { type: 'diveRequested', id: 'tide 2' }, { type: 'childrenFailed', id: 'tide 2' });
    expect(s1.notice).toEqual({ kind: 'error', text: "Couldn't load the stars near Tide 2.", retryId: 'tide 2' });
    expect(s1.loadingId).toBeNull();
    const s2 = run(s1, { type: 'retry' });
    expect(s2.notice).toBeNull();
    expect(s2.loadingId).toBe('tide 2');
  });

  it('shows the slam title with a fresh key each time', () => {
    const s1 = run(exploring(), { type: 'diveRequested', id: 'tide 2' }, { type: 'warpSlam' });
    expect(s1.slam?.title).toBe('Tide 2');
    const s2 = run(s1, { type: 'warpSpawn' }, { type: 'warpDone' }, { type: 'diveRequested', id: 'moon' }, { type: 'warpSlam' });
    expect(s2.slam?.title).toBe('Moon');
    expect(s2.slam!.key).toBeGreaterThan(s1.slam!.key);
  });
});

describe('reset', () => {
  it('goes back to the landing', () => {
    expect(run(exploring(), { type: 'reset' })).toEqual(initialState);
  });

  it('stays on the landing when a warp cut short by the reset reports in late', () => {
    const mid = run(exploring(), { type: 'diveRequested', id: 'tide 2' });
    expect(mid.phase).toBe('warping');
    const s = run(mid, { type: 'reset' }, { type: 'warpSlam' }, { type: 'warpSpawn' }, { type: 'warpDone' });
    expect(s).toEqual(initialState);
  });
});

describe('restoring a saved map', () => {
  it('asks again for the neighbours of a current star that has none yet', () => {
    const s = run(initialState, { type: 'restore', hole: moonHole() });
    expect(s.phase).toBe('exploring');
    expect(s.loadingId).toBe('moon');
  });

  it('asks for nothing when the current star is already charted', () => {
    expect(exploring().loadingId).toBeNull();
  });
});

describe('without a galaxy to draw', () => {
  it('says so and ignores starts, which would warp into a scene that is not there', () => {
    const s = run(initialState, { type: 'galaxyFailed' });
    expect(s.noGalaxy).toBe(true);
    expect(run(s, { type: 'startRequested' }).phase).toBe('landing');
  });

  it('ignores dives on a restored map', () => {
    const s = run(exploring(), { type: 'galaxyFailed' }, { type: 'diveRequested', id: 'tide 2' });
    expect(s.phase).toBe('exploring');
    expect(s.hole?.currentId).toBe('moon');
  });
});
