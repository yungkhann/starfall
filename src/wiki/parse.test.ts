import { describe, expect, it } from 'vitest';
import morelike from './__fixtures__/morelike-moon.json';
import prefix from './__fixtures__/prefix-rabbit.json';
import titles from './__fixtures__/titles-moon.json';
import { parsePages, parseSuggestions, pickRelated, type WikiPage } from './parse';

describe('parsePages', () => {
  it('reads search results in rank order', () => {
    const pages = parsePages(morelike);
    expect(pages).toHaveLength(12);
    expect(pages[0].title).toBe('Far side of the Moon');
    expect(pages[0].rank).toBe(1);
    expect(pages[0].url.startsWith('https://en.wikipedia.org/wiki/')).toBe(true);
    expect(pages[0].description).toBe('Hemisphere of the Moon that always faces away from Earth');
    expect(pages.every((p) => !p.extract.includes('()'))).toBe(true);
  });

  it('reads a single topic', () => {
    const [moon] = parsePages(titles);
    expect(moon.title).toBe('Moon');
    expect(moon.description).toBe('Natural satellite orbiting Earth');
    expect(moon.extract.startsWith('The Moon is the only natural satellite of Earth.')).toBe(true);
    expect(moon.disambiguation).toBe(false);
  });

  it('returns nothing for empty, broken or missing input', () => {
    expect(parsePages({})).toEqual([]);
    expect(parsePages(null)).toEqual([]);
    expect(parsePages({ query: { pages: [{ missing: true, title: 'X' }] } })).toEqual([]);
    expect(parsePages({ query: { pages: 'nope' } })).toEqual([]);
  });

  it('builds a url when the response has none', () => {
    const [p] = parsePages({ query: { pages: [{ title: 'Tidal locking', index: 1 }] } });
    expect(p.url).toBe('https://en.wikipedia.org/wiki/Tidal_locking');
  });
});

describe('parseSuggestions', () => {
  it('lists titles with descriptions in rank order', () => {
    const s = parseSuggestions(prefix);
    expect(s).toHaveLength(8);
    expect(s[0]).toEqual({ title: 'Rabbit Hole (2010 film)', description: '2010 film directed by John Cameron Mitchell' });
  });

  it('leaves out disambiguation pages', () => {
    const s = parseSuggestions({
      query: {
        pages: [
          { title: 'Mercury', index: 1, pageprops: { disambiguation: '' } },
          { title: 'Mercury (planet)', index: 2, description: 'First planet from the Sun' },
        ],
      },
    });
    expect(s.map((x) => x.title)).toEqual(['Mercury (planet)']);
  });
});

describe('pickRelated', () => {
  const page = (title: string, rank: number, extra: Partial<WikiPage> = {}): WikiPage => ({
    title, rank, description: '', extract: '', url: '', length: 1000, disambiguation: false, ...extra,
  });

  it('keeps six from the Moon results and drops the outline', () => {
    const out = pickRelated(parsePages(morelike), { self: 'Moon', exclude: new Set() });
    expect(out).toHaveLength(6);
    expect(out.map((p) => p.title)).not.toContain('Outline of the Moon');
    expect(out[0].title).toBe('Far side of the Moon');
  });

  it('drops itself, known topics, lists and disambiguation pages', () => {
    const out = pickRelated(
      [
        page('Moon', 1),
        page('Tides', 2),
        page('List of moons', 3),
        page('Index of lunar articles', 4),
        page('Glossary of astronomy', 5),
        page('Mercury', 6, { disambiguation: true }),
        page('Lunar phase', 7),
      ],
      { self: 'moon', exclude: new Set(['tides']) },
    );
    expect(out.map((p) => p.title)).toEqual(['Lunar phase']);
  });

  it('keeps rank order and honours max', () => {
    const out = pickRelated([page('C', 3), page('A', 1), page('B', 2)], { self: 'X', exclude: new Set(), max: 2 });
    expect(out.map((p) => p.title)).toEqual(['A', 'B']);
  });
});
