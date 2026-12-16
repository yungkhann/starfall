import { useEffect, useId, useRef } from 'react';
import { has, pathTo, trail, type Hole } from '../model/hole';

type Props = { hole: Hole; id: string; busy: boolean; onDive(id: string): void; onClose(): void };

const pad = (n: number) => String(n).padStart(2, '0');

/** The atlas slip: one star's catalogue entry. */
export function StarCard({ hole, id, busy, onDive, onClose }: Props) {
  const titleId = useId();
  const ref = useRef<HTMLElement>(null);
  const star = hole.stars[id];

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, [id]);

  if (!star) return null;
  const root = hole.stars[hole.rootId];
  const isCurrent = id === hole.currentId;
  const onTrail = trail(hole);
  const step = onTrail.indexOf(id);
  const jumps = star.depth;
  const where = jumps === 0 ? 'where this hole began' : `${jumps} ${jumps === 1 ? 'jump' : 'jumps'} from ${root.title}`;
  const parent = star.parentId && has(hole.stars, star.parentId) ? hole.stars[star.parentId] : null;

  let note: string | null = null;
  if (!isCurrent && step >= 0) note = `Your trail rewinds to step ${pad(step + 1)} and carries on from here.`;
  else if (!isCurrent && pathTo(hole, id).length > 1 && !onTrail.includes(star.parentId ?? '')) note = `An old branch, off ${parent?.title ?? 'an earlier star'}. Diving here makes it your trail.`;

  return (
    <aside
      ref={ref}
      className="slip"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}
      style={{ outline: 'none' }}
    >
      <div className="slip__head">
        <span className="slip__cat"><b>Nº {pad(star.seq + 1)}</b> · {where}</span>
        <button type="button" className="slip__close" aria-label="Close" onClick={onClose}>×</button>
      </div>
      <h2 className="slip__title" id={titleId}>{star.title}</h2>
      {star.description && <p className="slip__desc">{star.description}</p>}
      <div className="slip__rule" aria-hidden="true" />
      <p className="slip__extract">{star.extract || 'Wikipedia has no summary for this article yet.'}</p>
      <div className="slip__actions">
        {isCurrent ? (
          <p className="slip__here">You are here</p>
        ) : (
          <>
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => onDive(id)}>
              Dive in <span aria-hidden="true">↘</span>
            </button>
            {note && <p className="slip__note">{note}</p>}
          </>
        )}
        <div className="slip__links">
          <a className="link" href={star.url} target="_blank" rel="noreferrer">Read on Wikipedia ↗</a>
          <p className="slip__credit">Text from Wikipedia, <a className="link" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></p>
        </div>
      </div>
    </aside>
  );
}
