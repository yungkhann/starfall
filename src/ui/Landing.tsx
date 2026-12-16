import { SearchBox } from './SearchBox';

type Props = {
  starting: boolean;
  startingTitle: string | null;
  error: string | null;
  /** The browser cannot draw the star map, so there is nothing to start. */
  noGalaxy?: boolean;
  onPick(title: string): void;
  onRandom(): void;
};

function Wordmark() {
  const word = (
    <>
      Rabbit<br />
      <em>Hole</em>
    </>
  );
  return (
    <h1 className="wordmark enter" aria-label="Rabbit Hole">
      <span className="wordmark__layer wordmark__layer--blue" aria-hidden="true">{word}</span>
      <span className="wordmark__layer wordmark__layer--orange" aria-hidden="true">{word}</span>
      <span className="wordmark__layer wordmark__layer--paper" aria-hidden="true">{word}</span>
    </h1>
  );
}

export function Landing({ starting, startingTitle, error, noGalaxy, onPick, onRandom }: Props) {
  return (
    <section className="landing" aria-label="Start a rabbit hole">
      <div className="landing__main">
        <p className="kicker enter">A Wikipedia star map</p>
        <Wordmark />
        <p className="landing__lead enter enter--2">
          Type a topic and fall through Wikipedia, six related articles at a time. Keep the trail as a poster.
        </p>
        {noGalaxy ? (
          <p className="landing__status landing__status--error landing__status--block enter enter--3" role="alert">
            This browser can't draw the star map: WebGL is off or not available here. Try another browser, or turn on
            hardware acceleration in this one.
          </p>
        ) : (
          <>
            <div className="landing__actions enter enter--3">
              <SearchBox disabled={starting} onPick={onPick} />
              <button type="button" className="btn btn--line" style={{ minHeight: 54 }} disabled={starting} onClick={onRandom}>
                Random topic
              </button>
            </div>
            <p className={`landing__status${error && !starting ? ' landing__status--error' : ''}`} role="status">
              {starting ? `Opening ${startingTitle ?? 'a random topic'}…` : error}
            </p>
          </>
        )}
      </div>
      <footer className="landing__foot enter enter--4">
        <span>Topics and text from <a className="link" href="https://www.wikipedia.org/" target="_blank" rel="noreferrer">Wikipedia</a></span>
        {!noGalaxy && <span>Drag to turn the sky</span>}
      </footer>
    </section>
  );
}
