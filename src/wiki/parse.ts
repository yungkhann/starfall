import { LANG } from '../config';
import { cleanExtract, titleKey } from './clean';

export type Suggestion = { title: string; description: string };

export type WikiPage = {
  title: string;
  description: string;
  extract: string;
  url: string;
  length: number;
  /** Position in the search results, 1 first. */
  rank: number;
  disambiguation: boolean;
};

type RawPage = {
  title: string;
  index?: unknown;
  description?: unknown;
  extract?: unknown;
  fullurl?: unknown;
  length?: unknown;
  pageprops?: { disambiguation?: unknown };
};

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** The usable pages of an action=query response, in rank order. */
function rawPages(json: unknown): RawPage[] {
  if (!json || typeof json !== 'object') return [];
  const pages = (json as { query?: { pages?: unknown } }).query?.pages;
  if (!Array.isArray(pages)) return [];
  return pages
    .filter((p): p is RawPage => !!p && typeof p === 'object' && typeof p.title === 'string' && !('missing' in p) && !('invalid' in p))
    .map((p, i) => ({ ...p, index: typeof p.index === 'number' ? p.index : i + 1 }))
    .sort((a, b) => (a.index as number) - (b.index as number));
}

const isDisambiguation = (p: RawPage) => !!p.pageprops && 'disambiguation' in p.pageprops;

export function articleUrl(title: string, lang = LANG): string {
  return `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
}

export function parsePages(json: unknown, lang = LANG): WikiPage[] {
  return rawPages(json).map((p) => ({
    title: p.title,
    description: str(p.description),
    extract: cleanExtract(str(p.extract)),
    url: str(p.fullurl) || articleUrl(p.title, lang),
    length: typeof p.length === 'number' ? p.length : 0,
    rank: p.index as number,
    disambiguation: isDisambiguation(p),
  }));
}

export function parseSuggestions(json: unknown): Suggestion[] {
  return rawPages(json)
    .filter((p) => !isDisambiguation(p))
    .map((p) => ({ title: p.title, description: str(p.description) }));
}

const META = /^(List|Outline|Index|Glossary) of /i;

/** The related articles worth a star: not itself, not already on the map, not a list or a disambiguation page. */
export function pickRelated(pages: WikiPage[], opts: { self: string; exclude: Set<string>; max?: number }): WikiPage[] {
  const self = titleKey(opts.self);
  const seen = new Set<string>();
  const out: WikiPage[] = [];
  for (const p of [...pages].sort((a, b) => a.rank - b.rank)) {
    const key = titleKey(p.title);
    if (p.disambiguation || key === self || opts.exclude.has(key) || META.test(p.title) || seen.has(key)) continue;
    seen.add(key);
    out.push(p);
    if (out.length === (opts.max ?? 6)) break;
  }
  return out;
}
