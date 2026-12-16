import { SearchBox } from './SearchBox';

type Props = { starting: boolean; startingTitle: string | null; error: string | null; onPick(title: string): void; onRandom(): void };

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

export function Landing({ starting, startingTitle, error, onPick, onRandom }: Props) {
  return (
    <section className="landing" aria-label="Start a rabbit hole">
      <div className="landing__main">
        <p className="kicker enter">A Wikipedia star map</p>
        <Wordmark />
        <p className="landing__lead enter enter--2">
          Type a topic and fall through Wikipedia, six related articles at a time. Keep the trail as a poster.
        </p>
        <div className="landing__actions enter enter--3">
          <SearchBox disabled={starting} onPick={onPick} />
          <button type="button" className="btn btn--line" style={{ minHeight: 54 }} disabled={starting} onClick={onRandom}>
            Random topic
          </button>
        </div>
        <p className={`landing__status${error && !starting ? ' landing__status--error' : ''}`} role="status">
          {starting ? `Opening ${startingTitle ?? 'a random topic'}…` : error}
        </p>
      </div>
      <footer className="landing__foot enter enter--4">
        <span>Topics and text from <a className="link" href="https://www.wikipedia.org/" target="_blank" rel="noreferrer">Wikipedia</a></span>
        <span>Drag to turn the sky</span>
      </footer>
    </section>
  );
}
