import { useEffect, useId, useRef, useState } from 'react';
import type { Hole } from '../model/hole';
import { defaultTitle, POSTER_SIZES, posterFileName, posterLayout, type PosterFormat } from '../poster/layout';
import { drawPoster, exportPoster, loadPosterFonts, posterText } from '../poster/render';

type Props = { hole: Hole; onClose(): void };

const FORMATS: { id: PosterFormat; name: string; detail: string }[] = [
  { id: 'phone', name: 'Phone', detail: '1080 × 1920' },
  { id: 'a3', name: 'Print A3', detail: '300 dpi' },
];

/** The print room: a live preview, the format, the title and the download. */
export function PosterDialog({ hole, onClose }: Props) {
  const headingId = useId();
  const titleFieldId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [format, setFormat] = useState<PosterFormat>('phone');
  const [title, setTitle] = useState(() => defaultTitle(hole));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    let live = true;
    loadPosterFonts().finally(() => { if (live) setFontsReady(true); });
    return () => { live = false; };
  }, []);

  // the preview fills its frame at the poster's aspect
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !box.w || !box.h) return;
    const { width, height } = POSTER_SIZES[format];
    const scale = Math.min(box.w / width, box.h / height);
    const cssW = Math.floor(width * scale), cssH = Math.floor(height * scale);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    drawPoster(ctx, posterLayout(hole, format), posterText(hole, title));
  }, [hole, format, title, box, fontsReady]);

  // a real modal: focus starts on the title, stays inside, Escape closes
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // on a touch screen, focusing the field would throw the keyboard over the preview
    if (matchMedia('(pointer: coarse)').matches) dialogRef.current?.focus();
    else dialogRef.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus();
    return () => opener?.focus?.();
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Tab') return;
    const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), textarea, [href]') ?? [])];
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const blob = await exportPoster(hole, format, title);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = posterFileName(hole, format);
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {
      setError('The poster could not be drawn. Try the phone size, or another browser.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="poster" role="dialog" aria-modal="true" aria-labelledby={headingId} ref={dialogRef} tabIndex={-1} style={{ outline: 'none' }} onKeyDown={onKeyDown}>
      <div className="poster__preview">
        <div className="poster__fit" ref={frameRef}>
          <canvas ref={canvasRef} className="poster__canvas" role="img" aria-label={`Poster preview: ${title || defaultTitle(hole)}`} />
        </div>
      </div>
      <div className="poster__panel">
        <div className="poster__head">
          <p className="kicker">Print room</p>
          <button type="button" className="slip__close poster__close" aria-label="Close" onClick={onClose}>×</button>
        </div>
        <h2 className="poster__title" id={headingId}>Your trail as a poster</h2>
        <label className="poster__label kicker" htmlFor={titleFieldId}>Title</label>
        <textarea
          id={titleFieldId}
          className="poster__input"
          rows={2}
          maxLength={80}
          value={title}
          placeholder={defaultTitle(hole)}
          spellCheck={false}
          onChange={(e) => setTitle(e.target.value.replace(/\s*\n\s*/g, ' '))}
          onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
        />
        <p className="poster__label kicker" id={`${headingId}-format`}>Format</p>
        <div className="poster__formats" role="radiogroup" aria-labelledby={`${headingId}-format`}>
          {FORMATS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={format === f.id}
              className="poster__format"
              onClick={() => setFormat(f.id)}
            >
              <b>{f.name}</b>
              <span>{f.detail}</span>
            </button>
          ))}
        </div>
        <button type="button" className="btn btn--primary poster__download" disabled={busy} onClick={download}>
          {busy ? 'Rendering…' : 'Download PNG'}
        </button>
        <p className="poster__note" role="status">
          {error ?? (busy ? `Drawing ${POSTER_SIZES[format].width} × ${POSTER_SIZES[format].height} pixels…` : posterFileName(hole, format))}
        </p>
      </div>
    </div>
  );
}
