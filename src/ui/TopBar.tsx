import { useEffect, useRef, useState } from 'react';

type Props = { canPoster: boolean; onNewTopic(): void; onPoster(): void };

export function Mark() {
  return (
    <span className="mark">
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="8" fill="none" stroke="#F2EBDD" strokeWidth="1" />
        <circle cx="9" cy="9" r="4.2" fill="#FF5A1F" />
      </svg>
      <span className="mark__word">Rabbit <i>Hole</i></span>
    </span>
  );
}

export function TopBar({ canPoster, onNewTopic, onPoster }: Props) {
  const [confirming, setConfirming] = useState(false);
  const keepRef = useRef<HTMLButtonElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  useEffect(() => {
    if (confirming) keepRef.current?.focus();
    else if (wasConfirming.current) newRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  return (
    <header className="topbar">
      <div className="topbar__left">
        <Mark />
        {confirming ? (
          <div className="confirm" role="group" aria-label="Start a new topic?" onKeyDown={(e) => { if (e.key === 'Escape') setConfirming(false); }}>
            <span>Clear this map?</span>
            <button ref={keepRef} type="button" className="btn btn--line" onClick={() => setConfirming(false)}>Keep it</button>
            <button type="button" className="btn btn--primary" onClick={() => { setConfirming(false); onNewTopic(); }}>Clear map</button>
          </div>
        ) : (
          <button ref={newRef} type="button" className="btn btn--quiet" onClick={() => setConfirming(true)}>New topic</button>
        )}
      </div>
      <button type="button" className="btn btn--line" disabled={!canPoster} onClick={onPoster}>Make poster</button>
    </header>
  );
}
