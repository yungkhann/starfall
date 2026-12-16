import { useState } from 'react';
import { trail, type Hole } from '../model/hole';

type Props = { hole: Hole; onSelect(id: string): void };

/** "Your trail": every dive from the first star to here. */
export function TrailList({ hole, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const ids = trail(hole);
  const panelId = 'trail-panel';
  return (
    <nav className={`trail${open ? ' trail--open' : ''}`} aria-label="Your trail">
      <button type="button" className="btn btn--line trail__toggle" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
        Trail · {ids.length}
      </button>
      <div className="trail__panel" id={panelId} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
        <div className="trail__head kicker">
          <span>Your trail</span>
          <span>{ids.length === 1 ? 'no dives yet' : `${ids.length - 1} ${ids.length === 2 ? 'dive' : 'dives'}`}</span>
          <button type="button" className="slip__close trail__close" aria-label="Close the trail" onClick={() => setOpen(false)}>×</button>
        </div>
        <ol className="trail__list">
          {ids.map((id, i) => (
            <li key={id} className="trail__item" aria-current={id === hole.currentId ? 'step' : undefined}>
              <button type="button" className="trail__btn" onClick={() => { onSelect(id); setOpen(false); }}>
                <b>{String(i + 1).padStart(2, '0')}</b>
                <span>{hole.stars[id].title}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}
