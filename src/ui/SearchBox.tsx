import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { searchTitles } from '../wiki/api';
import { enterChoice, type SearchStatus } from './searchPick';

type Props = { disabled?: boolean; onPick(title: string): void };

/** A combobox: type, arrow through Wikipedia's suggestions, Enter to open one. */
export function SearchBox({ disabled, onPick }: Props) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<SearchStatus>({ kind: 'idle' });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [attempt, setAttempt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const [room, setRoom] = useState<{ up: boolean; max: number }>({ up: false, max: 420 });
  /** The query Enter was pressed on before its results came in: they open their top one. */
  const pendingRef = useRef<string | null>(null);
  const onPickRef = useRef(onPick);
  useLayoutEffect(() => { onPickRef.current = onPick; });

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setStatus({ kind: 'loading' });
      searchTitles(q, ctrl.signal)
        .then((items) => {
          setStatus({ kind: 'done', q, items });
          setActive(-1);
          if (pendingRef.current === q) {
            pendingRef.current = null;
            if (items[0]) { setOpen(false); setQuery(items[0].title); onPickRef.current(items[0].title); }
          }
        })
        .catch((e) => {
          if (e?.name === 'AbortError') return;
          if (pendingRef.current === q) pendingRef.current = null;
          setStatus({ kind: 'error' });
        });
    }, 180);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [query, attempt]);

  const hasQuery = query.trim() !== '';
  const items = status.kind === 'done' && hasQuery ? status.items : [];
  const showList = open && hasQuery && status.kind !== 'idle';

  // open toward whichever side of the field has more room
  useLayoutEffect(() => {
    if (!showList || !inputRef.current) return;
    const r = inputRef.current.getBoundingClientRect();
    const below = innerHeight - r.bottom - 20, above = r.top - 20;
    const up = below < 300 && above > below;
    setRoom({ up, max: Math.max(160, Math.min(440, up ? above : below)) });
  }, [showList]);

  function choose(title: string) {
    pendingRef.current = null;
    setOpen(false);
    setQuery(title);
    onPick(title);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); setOpen(true); setActive((a) => (a + 1) % items.length); }
    else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); setOpen(true); setActive((a) => (a <= 0 ? items.length - 1 : a - 1)); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const choice = enterChoice(query, status, active);
      if (choice && 'pick' in choice) choose(choice.pick);
      else if (choice) pendingRef.current = query.trim();
    } else if (e.key === 'Escape') {
      if (open) setOpen(false);
      else setQuery('');
    }
  }

  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-opt-${i}`;

  return (
    <div className="search">
      <div className="search__field">
        <span className="search__label" aria-hidden="true">↳</span>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search Wikipedia for a topic"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
          placeholder="Type a topic, like Tardigrade"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          value={query}
          disabled={disabled}
          onChange={(e) => { pendingRef.current = null; setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
      </div>
      <ul
        className={`search__list${room.up ? ' search__list--up' : ''}`}
        style={{ maxHeight: room.max }}
        id={listId}
        role="listbox"
        aria-label="Wikipedia articles"
        hidden={!showList}
      >
        {status.kind === 'loading' && items.length === 0 && <li className="search__note" role="presentation">Looking up “{query.trim()}”…</li>}
        {status.kind === 'error' && (
          <li className="search__note" role="presentation">
            Can’t reach Wikipedia right now.
            <button type="button" className="btn btn--line" onMouseDown={(e) => e.preventDefault()} onClick={() => setAttempt((n) => n + 1)}>Try again</button>
          </li>
        )}
        {status.kind === 'done' && items.length === 0 && <li className="search__note" role="presentation">No article starts with “{query.trim()}”.</li>}
        {items.map((s, i) => (
          <li
            key={s.title}
            id={optionId(i)}
            role="option"
            aria-selected={i === active}
            className="search__option"
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setActive(i)}
            onClick={() => choose(s.title)}
          >
            <span className="search__title">{s.title}</span>
            {s.description && <span className="search__desc">{s.description}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
