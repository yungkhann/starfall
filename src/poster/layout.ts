import { childrenOf, has, trail, type Hole } from '../model/hole';

export const POSTER_SIZES = { phone: { width: 1080, height: 1920 }, a3: { width: 3508, height: 4961 } } as const;
export type PosterFormat = keyof typeof POSTER_SIZES;

export type Rect = { x: number; y: number; w: number; h: number };
export type PosterStar = { id: string; n: number; x: number; y: number; r: number; label: string; side: 'left' | 'right'; root: boolean };
/** A star seen along the way (explored: false) or an old branch that was dived into once (explored: true). */
export type PosterBranch = { x: number; y: number; fromX: number; fromY: number; r: number; explored: boolean };
export type PosterLayout = {
  width: number;
  height: number;
  unit: number;
  frame: { outer: Rect; band: number; inner: Rect };
  title: { x: number; y: number; maxWidth: number; size: number };
  stars: PosterStar[];
  branches: PosterBranch[];
  labelSize: number;
  /** Space between a star's edge and its label. */
  labelGap: number;
  footer: { y: number; size: number };
};

/** Space Mono's advance (0.612em, rounded up) plus the 0.08em tracking the poster sets. */
const ADVANCE = 0.62;
const TRACKING = 0.08;

const chars = (s: string) => Array.from(s);

export function labelWidth(label: string, size: number): number {
  return chars(label).length * (ADVANCE + TRACKING) * size;
}

/** Upper-cases a label and cuts it with "…" when it is wider than maxWidth. */
export function fitLabel(label: string, maxWidth: number, size: number): string {
  const up = label.toUpperCase();
  if (labelWidth(up, size) <= maxWidth) return up;
  const all = chars(up);
  for (let n = all.length - 1; n > 0; n--) {
    const cut = `${all.slice(0, n).join('').trimEnd()}…`;
    if (labelWidth(cut, size) <= maxWidth) return cut;
  }
  return '';
}

/** Cuts text with "…" until the measured width fits; text that fits comes back as it is. */
export function cutToWidth(text: string, maxWidth: number, measure: (text: string) => number): string {
  if (measure(text) <= maxWidth) return text;
  const all = chars(text);
  let lo = 0, hi = all.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(`${all.slice(0, mid).join('').trimEnd()}…`) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return `${all.slice(0, lo).join('').trimEnd()}…`;
}

/** Measures a line of the title set at a font size. */
export type MeasureAt = (text: string, size: number) => number;

/**
 * Sets the title on one line, else the best two-line split, shrinking from size to min until it
 * fits; at min, a title that still does not fit is cut with "…" so it never runs off the poster.
 */
export function fitTitle(title: string, maxWidth: number, size: number, min: number, measure: MeasureAt): { lines: string[]; size: number } {
  const words = title.split(/\s+/).filter(Boolean);
  const bestSplit = (at: number) => {
    let best: { lines: string[]; width: number } | null = null;
    for (let i = 1; i < words.length; i++) {
      const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const width = Math.max(...lines.map((l) => measure(l, at)));
      if (!best || width < best.width) best = { lines, width };
    }
    return best;
  };
  for (let at = size; at >= min; at *= 0.94) {
    if (measure(title, at) <= maxWidth) return { lines: [title], size: at };
    const split = bestSplit(at);
    if (split && split.width <= maxWidth) return { lines: split.lines, size: at };
  }
  const lines = (bestSplit(min)?.lines ?? [title]).map((l) => cutToWidth(l, maxWidth, (t) => measure(t, min)));
  return { lines, size: min };
}

export function labelBox(star: PosterStar, layout: Pick<PosterLayout, 'labelSize' | 'labelGap'>): Rect {
  const w = labelWidth(star.label, layout.labelSize);
  const h = layout.labelSize * 1.3;
  const x = star.side === 'right' ? star.x + star.r + layout.labelGap : star.x - star.r - layout.labelGap - w;
  return { x, y: star.y - h / 2, w, h };
}

export function defaultTitle(hole: Hole): string {
  const ids = trail(hole);
  const first = hole.stars[ids[0]].title;
  return ids.length === 1 ? first : `From ${first} to ${hole.stars[ids[ids.length - 1]].title}`;
}

const slug = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '') || 'star';

export function posterFileName(hole: Hole, format: PosterFormat): string {
  const ids = trail(hole);
  const from = slug(hole.stars[ids[0]].title);
  const ends = ids.length === 1 ? from : `${from}-to-${slug(hole.stars[ids[ids.length - 1]].title)}`;
  return `rabbit-hole-${ends}-${format}.png`;
}

const inside = (x: number, y: number, r: number, box: Rect) => x - r >= box.x && y - r >= box.y && x + r <= box.x + box.w && y + r <= box.y + box.h;

/** Where everything on the poster goes, in pixels, for either format. */
export function posterLayout(hole: Hole, format: PosterFormat): PosterLayout {
  const { width, height } = POSTER_SIZES[format];
  const unit = width / 100;
  const margin = 3.2 * unit;
  const band = 2.4 * unit;
  const outer: Rect = { x: margin, y: margin, w: width - 2 * margin, h: height - 2 * margin };
  const inset = band + 1.4 * unit;
  const inner: Rect = { x: outer.x + inset, y: outer.y + inset, w: outer.w - 2 * inset, h: outer.h - 2 * inset };

  const ids = trail(hole);
  const n = ids.length;
  const top = inner.y + inner.h * 0.25;
  const bottom = inner.y + inner.h * 0.87;
  const spacing = n > 1 ? (bottom - top) / (n - 1) : bottom - top;
  const r = Math.min(3 * unit, spacing * 0.3);
  const rootR = Math.min(4.4 * unit, r * 1.5);
  // label height is 1.3 × size, kept under the spacing so no two labels can meet
  const labelSize = Math.min(2.3 * unit, spacing * 0.6);
  const labelGap = Math.min(1.2 * unit, spacing * 0.35);
  const cx = inner.x + inner.w / 2;
  const amp = 0.2 * width;

  const stars: PosterStar[] = [];
  let lastSide: 'left' | 'right' = 'left';
  ids.forEach((id, i) => {
    const x = cx + amp * Math.sin(i * 0.9);
    const y = n === 1 ? top + (bottom - top) * 0.4 : top + spacing * i;
    const sr = i === 0 ? rootR : r;
    const roomLeft = x - inner.x, roomRight = inner.x + inner.w - x;
    const side: 'left' | 'right' = Math.abs(roomLeft - roomRight) < inner.w * 0.04 ? (lastSide === 'left' ? 'right' : 'left') : roomRight > roomLeft ? 'right' : 'left';
    lastSide = side;
    const room = (side === 'right' ? roomRight : roomLeft) - sr - labelGap - 0.8 * unit;
    stars.push({ id, n: i + 1, x, y, r: sr, label: fitLabel(hole.stars[id].title, room, labelSize), side, root: i === 0 });
  });

  // the stars seen along the way fan out on short spokes, away from the label; an old branch gets its own fan
  const branches: PosterBranch[] = [];
  const spoke = Math.min(5 * unit, Math.max(2.2 * unit, spacing * 0.7));
  const seenR = Math.min(0.55 * unit, spacing * 0.07);
  const exploredR = Math.min(1.1 * unit, spacing * 0.12);
  stars.forEach((s, i) => {
    const kids = childrenOf(hole, s.id).filter((k) => k !== ids[i + 1]).slice(0, 6);
    const away = s.side === 'right' ? Math.PI : 0;
    const step = Math.min(0.45, 2.4 / Math.max(kids.length, 1));
    kids.forEach((k, j) => {
      const a = away + (j - (kids.length - 1) / 2) * step;
      const explored = has(hole.children, k) && childrenOf(hole, k).length > 0;
      const len = s.r + spoke;
      const bx = s.x + Math.cos(a) * len, by = s.y + Math.sin(a) * len;
      const br = explored ? exploredR : seenR;
      if (!inside(bx, by, br, inner)) return;
      branches.push({ x: bx, y: by, fromX: s.x, fromY: s.y, r: br, explored });
      if (!explored) return;
      const grand = childrenOf(hole, k).slice(0, 6);
      grand.forEach((_, g) => {
        const ga = a + (g - (grand.length - 1) / 2) * 0.28;
        const gx = bx + Math.cos(ga) * spoke * 0.6, gy = by + Math.sin(ga) * spoke * 0.6;
        if (inside(gx, gy, seenR, inner)) branches.push({ x: gx, y: gy, fromX: bx, fromY: by, r: seenR, explored: false });
      });
    });
  });

  return {
    width,
    height,
    unit,
    frame: { outer, band, inner },
    title: { x: width / 2, y: inner.y + inner.h * 0.1, maxWidth: inner.w * 0.86, size: 7.2 * unit },
    stars,
    branches,
    labelSize,
    labelGap,
    footer: { y: inner.y + inner.h - 3.4 * unit, size: 1.7 * unit },
  };
}
