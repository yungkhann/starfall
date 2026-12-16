import type { Suggestion } from '../wiki/parse';

/** Where the search box's suggestions are; finished results remember the query they answer. */
export type SearchStatus =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; q: string; items: Suggestion[] }
  | { kind: 'error' };

/**
 * What Enter opens. A highlighted suggestion opens as seen. With none highlighted, Enter means
 * "the top result for what I typed", so results for an older query are not good enough: wait.
 */
export function enterChoice(query: string, status: SearchStatus, active: number): { pick: string } | { wait: true } | null {
  const q = query.trim();
  if (!q) return null;
  const items = status.kind === 'done' ? status.items : [];
  if (active >= 0 && items[active]) return { pick: items[active].title };
  if (status.kind === 'done' && status.q === q) return items[0] ? { pick: items[0].title } : null;
  if (status.kind === 'error') return null;
  return { wait: true };
}
