import { describe, expect, it } from 'vitest';
import { enterChoice, type SearchStatus } from './searchPick';

const done = (q: string, ...titles: string[]): SearchStatus => ({ kind: 'done', q, items: titles.map((title) => ({ title, description: '' })) });

describe('what Enter opens in the search box', () => {
  it('opens the top result for what was typed', () => {
    expect(enterChoice('Mars', done('Mars', 'Mars', 'Mars Express'), -1)).toEqual({ pick: 'Mars' });
  });

  it('opens the highlighted result', () => {
    expect(enterChoice('Mars', done('Mars', 'Mars', 'Mars Express'), 1)).toEqual({ pick: 'Mars Express' });
  });

  it('waits for fresh results rather than opening the top one of an older query', () => {
    expect(enterChoice('Mars', done('Mar', 'Mar-a-Lago', 'Mars'), -1)).toEqual({ wait: true });
    expect(enterChoice('Mars', { kind: 'loading' }, -1)).toEqual({ wait: true });
  });

  it('still opens an older result the person highlighted themselves', () => {
    expect(enterChoice('Mars', done('Mar', 'Mar-a-Lago', 'Mars'), 1)).toEqual({ pick: 'Mars' });
  });

  it('does nothing for an empty field or no results', () => {
    expect(enterChoice('  ', done('Mars', 'Mars'), -1)).toBeNull();
    expect(enterChoice('Qxzv', done('Qxzv'), -1)).toBeNull();
  });
});
