import { HEX } from '../config';
import { stepCount, trail, type Hole } from '../model/hole';
import { defaultTitle, labelBox, POSTER_SIZES, posterLayout, type PosterFormat, type PosterLayout } from './layout';
import { encodePng } from './png';

export type PosterText = { title: string; date: string; steps: string };

const SERIF = '"Fraunces Variable", Georgia, serif';
const MONO = '"Space Mono", ui-monospace, Menlo, monospace';
const KICKER = 'A RABBIT HOLE THROUGH WIKIPEDIA';
const DARK_ORANGE = '#7A2A10';

/** The same seed draws the same poster, so strips of one export line up exactly. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function posterText(hole: Hole, title: string): PosterText {
  const ids = trail(hole);
  const first = hole.stars[ids[0]].title;
  const last = hole.stars[ids[ids.length - 1]].title;
  const n = stepCount(hole);
  const steps = n === 0 ? `A single star: ${first}` : `${n} ${n === 1 ? 'step' : 'steps'} from ${first} to ${last}`;
  const created = new Date(hole.createdAt);
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(Number.isNaN(created.getTime()) ? new Date() : created);
  return { title: title.trim() || defaultTitle(hole), date, steps };
}

/** Loads the poster's faces; canvas text silently falls back to Georgia without this. */
export async function loadPosterFonts() {
  if (!document.fonts) return;
  await Promise.all([
    document.fonts.load(`italic 600 64px ${SERIF}`),
    document.fonts.load(`400 32px ${MONO}`),
    document.fonts.load(`700 32px ${MONO}`),
  ]);
}

let grainTile: HTMLCanvasElement | null = null;
function grain(): HTMLCanvasElement {
  if (grainTile) return grainTile;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  const r = rng(99);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r();
    const light = v > 0.5;
    img.data[i] = light ? 242 : 0;
    img.data[i + 1] = light ? 235 : 0;
    img.data[i + 2] = light ? 221 : 0;
    img.data[i + 3] = Math.floor(Math.abs(v - 0.5) * 2 * 255);
  }
  ctx.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

function setSpacing(ctx: CanvasRenderingContext2D, em: number, size: number) {
  // letterSpacing is missing in older browsers; labels are then a little narrower, never wider
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(em * size).toFixed(2)}px`;
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function eightPointStar(ctx: CanvasRenderingContext2D, x: number, y: number, R: number) {
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 1 ? R * 0.3 : i % 4 === 0 ? R : R * 0.62;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/** Fits the title into at most two lines, shrinking it until each line fits. */
function titleLines(ctx: CanvasRenderingContext2D, title: string, maxWidth: number, size: number, min: number) {
  for (let s = size; s >= min; s *= 0.94) {
    ctx.font = `italic 600 ${s}px ${SERIF}`;
    if (ctx.measureText(title).width <= maxWidth) return { lines: [title], size: s };
    const words = title.split(/\s+/);
    let best: string[] | null = null, bestWidth = Infinity;
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const w = Math.max(...pair.map((l) => ctx.measureText(l).width));
      if (w < bestWidth) { bestWidth = w; best = pair; }
    }
    if (best && bestWidth <= maxWidth) return { lines: best, size: s };
  }
  ctx.font = `italic 600 ${min}px ${SERIF}`;
  return { lines: [title], size: min };
}

function shrinkToFit(ctx: CanvasRenderingContext2D, text: string, font: (s: number) => string, size: number, maxWidth: number) {
  let s = size;
  ctx.font = font(s);
  while (s > size * 0.5 && ctx.measureText(text).width > maxWidth) {
    s *= 0.95;
    ctx.font = font(s);
  }
  return s;
}

function drawFrame(ctx: CanvasRenderingContext2D, L: PosterLayout) {
  const u = L.unit;
  const { outer, inner, band } = L.frame;
  ctx.strokeStyle = HEX.paper;
  ctx.lineWidth = 0.2 * u;
  ctx.strokeRect(outer.x, outer.y, outer.w, outer.h);

  // the graduated band: alternating orange and paper segments, like the degree scale on an atlas plate
  const b = { x: outer.x + 0.5 * u, y: outer.y + 0.5 * u, w: outer.w - u, h: outer.h - u };
  const thick = band * 0.55;
  const seg = band * 1.6;
  const run = (x0: number, y0: number, len: number, horizontal: boolean) => {
    const count = Math.max(2, Math.round(len / seg));
    const step = len / count;
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = i % 2 === 0 ? HEX.orange : HEX.paper;
      if (horizontal) ctx.fillRect(x0 + i * step, y0, step, thick);
      else ctx.fillRect(x0, y0 + i * step, thick, step);
    }
    // degree ticks on the inner edge: every fifth of a segment, long at each segment
    ctx.strokeStyle = HEX.paper;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 0.1 * u;
    ctx.beginPath();
    for (let i = 0; i <= count * 5; i++) {
      const t = (i / 5) * step;
      const len2 = i % 5 === 0 ? band * 0.42 : band * 0.2;
      if (horizontal) {
        const edge = y0 === b.y ? y0 + thick : y0;
        const dir = y0 === b.y ? 1 : -1;
        ctx.moveTo(x0 + t, edge);
        ctx.lineTo(x0 + t, edge + dir * len2);
      } else {
        const edge = x0 === b.x ? x0 + thick : x0;
        const dir = x0 === b.x ? 1 : -1;
        ctx.moveTo(edge, y0 + t);
        ctx.lineTo(edge + dir * len2, y0 + t);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  run(b.x + thick, b.y, b.w - 2 * thick, true);
  run(b.x + thick, b.y + b.h - thick, b.w - 2 * thick, true);
  run(b.x, b.y + thick, b.h - 2 * thick, false);
  run(b.x + b.w - thick, b.y + thick, b.h - 2 * thick, false);

  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 0.09 * u;
  ctx.strokeRect(inner.x, inner.y, inner.w, inner.h);
  ctx.globalAlpha = 1;

  // eight-point stars in the corners
  for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) {
    const cx = x + (x === b.x ? thick / 2 : -thick / 2), cy = y + (y === b.y ? thick / 2 : -thick / 2);
    ctx.fillStyle = HEX.ink;
    ctx.fillRect(cx - thick * 0.9, cy - thick * 0.9, thick * 1.8, thick * 1.8);
    eightPointStar(ctx, cx, cy, band * 0.95);
    ctx.fillStyle = HEX.orange;
    ctx.fill();
    circle(ctx, cx, cy, band * 0.16);
    ctx.fillStyle = HEX.paper;
    ctx.fill();
  }
}

function drawSky(ctx: CanvasRenderingContext2D, L: PosterLayout, rand: () => number) {
  const u = L.unit;
  const { inner } = L.frame;
  const count = Math.round(((inner.w * inner.h) / (u * u)) * 0.8);
  for (let i = 0; i < count; i++) {
    const pick = rand();
    ctx.fillStyle = pick < 0.93 ? HEX.paper : pick < 0.98 ? HEX.orange : HEX.lime;
    ctx.globalAlpha = 0.12 + rand() * 0.5;
    circle(ctx, inner.x + rand() * inner.w, inner.y + rand() * inner.h, (0.05 + rand() ** 3 * 0.2) * u);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Riso shading on a disc: grains of the second ink land where the light does not. */
function grainDisc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string, u: number, rand: () => number) {
  ctx.save();
  circle(ctx, x, y, r);
  ctx.clip();
  ctx.fillStyle = ink;
  const count = Math.round((r / u) ** 2 * 90);
  const dot = 0.1 * u;
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand());
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d;
    const nz = Math.sqrt(Math.max(0, 1 - d * d));
    const light = Math.max(0, -0.55 * dx - 0.6 * dy + 0.6 * nz);
    if (rand() > light * 1.15) ctx.fillRect(x + dx * r - dot / 2, y + dy * r - dot / 2, dot, dot);
  }
  ctx.restore();
}

function trailPath(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], dx = 0, dy = 0) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x + dx, pts[0].y + dy);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    ctx.bezierCurveTo(p1.x + (p2.x - p0.x) / 6 + dx, p1.y + (p2.y - p0.y) / 6 + dy, p2.x - (p3.x - p1.x) / 6 + dx, p2.y - (p3.y - p1.y) / 6 + dy, p2.x + dx, p2.y + dy);
  }
}

/** Draws the whole poster in layout pixels, under whatever transform the context already has. */
export function drawPoster(ctx: CanvasRenderingContext2D, L: PosterLayout, text: PosterText): void {
  const u = L.unit;
  const { inner } = L.frame;
  const rand = rng(17);
  ctx.save();
  ctx.fillStyle = HEX.ink;
  ctx.fillRect(0, 0, L.width, L.height);
  drawSky(ctx, L, rand);
  drawFrame(ctx, L);

  // the title cartouche
  const t = L.title;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 ${1.45 * u}px ${MONO}`;
  setSpacing(ctx, 0.32, 1.45 * u);
  ctx.fillStyle = HEX.orange;
  const fit = titleLines(ctx, text.title, t.maxWidth, t.size, t.size * 0.45);
  const lh = fit.size * 1.04;
  const firstBase = t.y - ((fit.lines.length - 1) * lh) / 2 + fit.size * 0.34;
  ctx.font = `700 ${1.45 * u}px ${MONO}`;
  ctx.fillText(KICKER, t.x, firstBase - fit.size * 1.05);
  setSpacing(ctx, 0, 0);
  ctx.font = `italic 600 ${fit.size}px ${SERIF}`;
  fit.lines.forEach((line, i) => {
    const y = firstBase + i * lh;
    ctx.fillStyle = HEX.blue;
    ctx.fillText(line, t.x + 0.3 * u, y + 0.26 * u);
    ctx.fillStyle = HEX.paper;
    ctx.fillText(line, t.x, y);
  });
  const ruleY = firstBase + (fit.lines.length - 1) * lh + fit.size * 0.55;
  ctx.strokeStyle = HEX.paper;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 0.1 * u;
  ctx.beginPath();
  ctx.moveTo(t.x - 9 * u, ruleY);
  ctx.lineTo(t.x - 1.4 * u, ruleY);
  ctx.moveTo(t.x + 1.4 * u, ruleY);
  ctx.lineTo(t.x + 9 * u, ruleY);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = HEX.orange;
  ctx.beginPath();
  ctx.moveTo(t.x, ruleY - 0.7 * u);
  ctx.lineTo(t.x + 0.7 * u, ruleY);
  ctx.lineTo(t.x, ruleY + 0.7 * u);
  ctx.lineTo(t.x - 0.7 * u, ruleY);
  ctx.closePath();
  ctx.fill();

  // branches: hairline spokes to the stars seen along the way, old branches in blue
  ctx.lineWidth = 0.08 * u;
  for (const b of L.branches) {
    ctx.strokeStyle = HEX.paper;
    ctx.globalAlpha = b.explored ? 0.45 : 0.22;
    ctx.beginPath();
    ctx.moveTo(b.fromX, b.fromY);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (const b of L.branches) {
    ctx.globalAlpha = b.explored ? 0.95 : 0.5;
    ctx.fillStyle = b.explored ? HEX.blue : HEX.paper;
    circle(ctx, b.x, b.y, b.r);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // the trail: an orange line with a blue plate printed slightly out of register
  const stars = L.stars;
  if (stars.length > 1) {
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.3 * u;
    ctx.strokeStyle = HEX.blue;
    ctx.globalAlpha = 0.55;
    trailPath(ctx, stars, 0.28 * u, 0.22 * u);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = HEX.orange;
    trailPath(ctx, stars);
    ctx.stroke();
  }

  // the stars, numbered
  const last = stars[stars.length - 1];
  for (const s of stars) {
    if (s.root) {
      ctx.strokeStyle = HEX.paper;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 0.08 * u;
      circle(ctx, s.x, s.y, s.r * 1.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
      circle(ctx, s.x, s.y, s.r);
      ctx.fillStyle = HEX.orange;
      ctx.fill();
      grainDisc(ctx, s.x, s.y, s.r, DARK_ORANGE, u, rand);
    } else {
      circle(ctx, s.x + s.r * 0.16, s.y + s.r * 0.13, s.r);
      ctx.fillStyle = HEX.blue;
      ctx.fill();
      circle(ctx, s.x, s.y, s.r);
      ctx.fillStyle = HEX.lime;
      ctx.fill();
    }
    if (s === last && stars.length > 1) {
      ctx.strokeStyle = HEX.orange;
      ctx.lineWidth = 0.22 * u;
      circle(ctx, s.x, s.y, s.r + 0.7 * u);
      ctx.stroke();
    }
    const num = String(s.n).padStart(2, '0');
    const fs = s.r * (num.length > 2 ? 0.68 : 0.9);
    ctx.font = `700 ${fs}px ${MONO}`;
    ctx.fillStyle = HEX.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(num, s.x, s.y + fs * 0.04);
  }

  // labels on the roomier side
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const s of stars) {
    if (!s.label) continue;
    const box = labelBox(s, L);
    const current = s === last && stars.length > 1;
    ctx.font = `${current ? 700 : 400} ${L.labelSize}px ${MONO}`;
    setSpacing(ctx, 0.08, L.labelSize);
    ctx.fillStyle = current || s.root ? HEX.orange : HEX.paper;
    ctx.fillText(s.label, box.x, s.y);
  }
  setSpacing(ctx, 0, 0);

  // footer
  const f = L.footer;
  const cx = inner.x + inner.w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  shrinkToFit(ctx, text.steps, (s) => `italic 600 ${s}px ${SERIF}`, 2.7 * u, inner.w * 0.88);
  ctx.fillStyle = HEX.paper;
  ctx.fillText(text.steps, cx, f.y - 3.5 * u);
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = HEX.paper;
  ctx.lineWidth = 0.08 * u;
  ctx.beginPath();
  ctx.moveTo(inner.x + 1.6 * u, f.y - 2 * u);
  ctx.lineTo(inner.x + inner.w - 1.6 * u, f.y - 2 * u);
  ctx.stroke();
  ctx.globalAlpha = 0.8;
  ctx.font = `400 ${f.size}px ${MONO}`;
  setSpacing(ctx, 0.12, f.size);
  ctx.textAlign = 'left';
  ctx.fillText(text.date.toUpperCase(), inner.x + 1.6 * u, f.y);
  ctx.textAlign = 'right';
  const credit = 'RABBIT HOLE · TOPICS FROM WIKIPEDIA';
  const right = inner.x + inner.w - 1.6 * u;
  ctx.fillText(credit, right, f.y);
  const creditWidth = ctx.measureText(credit).width;
  setSpacing(ctx, 0, 0);
  ctx.globalAlpha = 1;
  const mx = right - creditWidth - 1.4 * u, my = f.y - f.size * 0.36;
  ctx.strokeStyle = HEX.paper;
  ctx.lineWidth = 0.09 * u;
  circle(ctx, mx, my, f.size * 0.55);
  ctx.stroke();
  circle(ctx, mx, my, f.size * 0.28);
  ctx.fillStyle = HEX.orange;
  ctx.fill();

  // film grain over everything
  const pattern = ctx.createPattern(grain(), 'repeat');
  if (pattern) {
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, L.width, L.height);
  }
  ctx.restore();
}

/** Renders the poster at full size, strip by strip, into a PNG. */
export async function exportPoster(hole: Hole, format: PosterFormat, title: string): Promise<Blob> {
  await loadPosterFonts();
  const layout = posterLayout(hole, format);
  const text = posterText(hole, title);
  const { width, height } = POSTER_SIZES[format];
  const stripHeight = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = stripHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot draw the poster.');
  return encodePng(width, height, async (y0, rows) => {
    ctx.setTransform(1, 0, 0, 1, 0, -y0);
    drawPoster(ctx, layout, text);
    // let the page breathe between strips
    await new Promise((r) => setTimeout(r, 0));
    return ctx.getImageData(0, 0, width, rows).data;
  }, { stripHeight, dpi: format === 'a3' ? 300 : undefined });
}
