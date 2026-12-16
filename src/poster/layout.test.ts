import { describe, expect, it } from 'vitest';
import { addChildren, createHole, dive, type Hole } from '../model/hole';
import { page, six } from '../test/pages';
import { cutToWidth, defaultTitle, fitLabel, fitTitle, labelBox, labelWidth, POSTER_SIZES, posterFileName, posterLayout, type PosterFormat, type Rect } from './layout';

/** A trail of n stars: each dive goes into the first of six new neighbours. */
function trailOf(n: number, titles: string[] = []): Hole {
  let hole = createHole(page(titles[0] ?? 'Moon'), 'en');
  for (let i = 1; i < n; i++) {
    const pages = six(`Step ${i}`);
    if (titles[i]) pages[0] = page(titles[i]);
    hole = addChildren(hole, hole.currentId, pages);
    hole = dive(hole, hole.children[hole.currentId][0]);
  }
  return hole;
}

/** Moon → Step 1 1, plus an old branch: Step 1 2 was explored, then the trail went elsewhere. */
function withBranch(): Hole {
  let hole = addChildren(createHole(page('Moon'), 'en'), 'moon', six('Step 1'));
  hole = dive(hole, 'step 1 2');
  hole = addChildren(hole, 'step 1 2', six('Old'));
  hole = dive(hole, 'step 1 1');
  return addChildren(hole, 'step 1 1', six('Step 2'));
}

const inside = (r: Rect, outer: Rect) =>
  r.x >= outer.x - 0.01 && r.y >= outer.y - 0.01 && r.x + r.w <= outer.x + outer.w + 0.01 && r.y + r.h <= outer.y + outer.h + 0.01;
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const formats = Object.keys(POSTER_SIZES) as PosterFormat[];

describe('posterLayout', () => {
  for (const n of [1, 2, 7, 30]) {
    for (const format of formats) {
      it(`keeps a trail of ${n} inside the frame, in order, without label clashes (${format})`, () => {
        const layout = posterLayout(trailOf(n), format);
        expect(layout.width).toBe(POSTER_SIZES[format].width);
        expect(layout.height).toBe(POSTER_SIZES[format].height);
        expect(layout.stars).toHaveLength(n);
        const inner = layout.frame.inner;
        const boxes = layout.stars.map((s) => labelBox(s, layout));
        layout.stars.forEach((s, i) => {
          expect(inside({ x: s.x - s.r, y: s.y - s.r, w: 2 * s.r, h: 2 * s.r }, inner)).toBe(true);
          expect(inside(boxes[i], inner)).toBe(true);
          expect(s.n).toBe(i + 1);
          if (i > 0) expect(s.y).toBeGreaterThan(layout.stars[i - 1].y);
        });
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlaps(boxes[i], boxes[j])).toBe(false);
        for (const b of layout.branches) expect(inside({ x: b.x - b.r, y: b.y - b.r, w: 2 * b.r, h: 2 * b.r }, inner)).toBe(true);
      });
    }
  }

  it('makes the root the one larger star', () => {
    const { stars } = posterLayout(trailOf(4), 'phone');
    expect(stars[0].root).toBe(true);
    expect(stars.slice(1).every((s) => !s.root && s.r < stars[0].r)).toBe(true);
  });

  it('draws the stars seen along the way and an old branch with its own neighbours, unlabelled', () => {
    const plain = posterLayout(trailOf(3), 'phone');
    const branched = posterLayout(withBranch(), 'phone');
    expect(plain.branches.length).toBeGreaterThan(0);
    expect(branched.branches.some((b) => b.explored)).toBe(true);
    const explored = branched.branches.find((b) => b.explored)!;
    expect(branched.branches.some((b) => b.fromX === explored.x && b.fromY === explored.y)).toBe(true);
  });

  it('fits long titles into their label boxes', () => {
    const layout = posterLayout(trailOf(5, ['Moon', 'Thermohaline circulation of the deep Atlantic Ocean and its effects']), 'phone');
    const star = layout.stars[1];
    expect(labelBox(star, layout).w).toBeCloseTo(labelWidth(star.label, layout.labelSize));
    expect(star.label === star.label.toUpperCase()).toBe(true);
  });
});

describe('poster words', () => {
  it('titles a trail from its first star to its last', () => {
    expect(defaultTitle(trailOf(3, ['Moon', 'Tide', 'Spring tide']))).toBe('From Moon to Spring tide');
    expect(defaultTitle(trailOf(1))).toBe('Moon');
  });

  it('names the file after both ends and the format', () => {
    expect(posterFileName(trailOf(3, ['Moon', 'Tide', 'Spring tide']), 'a3')).toBe('rabbit-hole-moon-to-spring-tide-a3.png');
    expect(posterFileName(trailOf(1), 'phone')).toBe('rabbit-hole-moon-phone.png');
    expect(posterFileName(trailOf(2, ['Café', 'Œuvre & Co.']), 'phone')).toBe('rabbit-hole-cafe-to-oeuvre-co-phone.png');
  });

  it('cuts a label with an ellipsis only when it does not fit', () => {
    expect(fitLabel('Thermohaline circulation', labelWidth('THERMO…', 10), 10)).toBe('THERMO…');
    expect(fitLabel('Tide', 1000, 10)).toBe('TIDE');
  });
});

describe('fitting the poster title', () => {
  // an italic serif runs about 0.5 em a character; a fixed rate keeps the test exact
  const measure = (text: string, size: number) => text.length * size * 0.5;
  const phone = posterLayout(trailOf(3), 'phone').title;
  const widest = (lines: string[], size: number) => Math.max(...lines.map((l) => measure(l, size)));

  it('keeps a short title on one line at full size', () => {
    const fit = fitTitle('From Moon to Tide', phone.maxWidth, phone.size, phone.size * 0.45, measure);
    expect(fit).toEqual({ lines: ['From Moon to Tide'], size: phone.size });
  });

  it('keeps a long default title inside the frame, on at most two lines', () => {
    const title = `From ${'Prouhet–Tarry–Escott problem in number theory'} to ${'List of things named after Leonhard Euler and friends'}`;
    const fit = fitTitle(title, phone.maxWidth, phone.size, phone.size * 0.45, measure);
    expect(fit.lines.length).toBeLessThanOrEqual(2);
    expect(widest(fit.lines, fit.size)).toBeLessThanOrEqual(phone.maxWidth);
  });

  it('cuts a title with no spaces to fit, marking the cut', () => {
    const fit = fitTitle('Llanfair'.repeat(20), phone.maxWidth, phone.size, phone.size * 0.45, measure);
    expect(widest(fit.lines, fit.size)).toBeLessThanOrEqual(phone.maxWidth);
    expect(fit.lines.at(-1)?.endsWith('…')).toBe(true);
  });
});

describe('cutToWidth', () => {
  const measure = (text: string) => text.length * 10;
  it('leaves text that fits alone', () => {
    expect(cutToWidth('Twelve chars', 120, measure)).toBe('Twelve chars');
  });
  it('cuts text that does not fit and ends it with an ellipsis', () => {
    const out = cutToWidth('A footer line that is far too long', 120, measure);
    expect(measure(out)).toBeLessThanOrEqual(120);
    expect(out.endsWith('…')).toBe(true);
  });
});
