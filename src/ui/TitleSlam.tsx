import { useEffect, useLayoutEffect, useRef } from 'react';

type Props = { title: string; holdMs: number; reducedMotion: boolean; onDone(): void };

const SLAM = 'cubic-bezier(.7,0,1,.5)';
const SETTLE = 'cubic-bezier(.2,.8,.2,1)';

/** The topic name, slammed in huge and printed out of register. */
export function TitleSlam({ title, holdMs, reducedMotion, onDone }: Props) {
  const stack = useRef<HTMLDivElement>(null);
  const blue = useRef<HTMLParagraphElement>(null);
  const paper = useRef<HTMLParagraphElement>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => { done.current = onDone; });

  useEffect(() => {
    const s = stack.current!, b = blue.current!, p = paper.current!;
    const anims: Animation[] = [];
    let finished = false;
    const end = () => { if (!finished) { finished = true; done.current(); } };
    if (reducedMotion) {
      const a = s.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: holdMs + 600, fill: 'both' });
      a.onfinish = end;
      anims.push(a);
    } else {
      anims.push(s.animate([{ transform: 'scale(3.1)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 230, easing: SLAM, fill: 'both' }));
      anims.push(b.animate([{ transform: 'translate(16px, 10px)' }, { transform: 'translate(4px, 3px)' }], { duration: 460, easing: SETTLE, fill: 'both' }));
      anims.push(p.animate([{ transform: 'translate(-14px, -8px)' }, { transform: 'translate(-3px, -2px)' }], { duration: 460, easing: SETTLE, fill: 'both' }));
      anims.push(s.animate(
        [{ translate: '0 0' }, { translate: '-9px 5px' }, { translate: '7px -6px' }, { translate: '-5px 3px' }, { translate: '3px -2px' }, { translate: '0 0' }],
        { duration: 240, delay: 230, easing: 'linear' },
      ));
      const exit = s.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.96)' }], { duration: 380, delay: 230 + holdMs, easing: 'ease-in', fill: 'forwards' });
      exit.onfinish = end;
      anims.push(exit);
    }
    return () => anims.forEach((a) => a.cancel());
  }, [title, holdMs, reducedMotion]);

  // huge, but every word fits the screen: size from the longest word and the whole length
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length), 1);
  const vw = Math.min(19, 88 / (longest * 0.62), 150 / Math.max(title.length * 0.6, 1) + 2);
  const style = { fontSize: `min(${Math.max(vw, 6).toFixed(2)}vw, 26vh)` };

  return (
    <div className="slam" aria-hidden="true">
      <div className="slam__stack" ref={stack}>
        <p className="slam__layer slam__layer--blue" ref={blue} style={style}>{title}</p>
        <p className="slam__layer slam__layer--paper" ref={paper} style={style}>{title}</p>
        <p className="slam__layer slam__layer--face" style={style}>{title}</p>
      </div>
    </div>
  );
}
