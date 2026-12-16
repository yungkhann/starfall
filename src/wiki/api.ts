import { API_USER_AGENT, LANG } from '../config';
import { parsePages, parseSuggestions, pickRelated, type Suggestion, type WikiPage } from './parse';
import { titleKey } from './clean';
import { pickSeed } from './seeds';

export class WikiError extends Error {
  kind: 'network' | 'http' | 'empty';
  constructor(kind: WikiError['kind'], message: string) {
    super(message);
    this.name = 'WikiError';
    this.kind = kind;
  }
}

export function apiUrl(lang: string, params: Record<string, string>): string {
  const all: Record<string, string> = { action: 'query', format: 'json', formatversion: '2', origin: '*', ...params };
  const qs = Object.entries(all)
    .map(([k, v]) => `${k}=${k === 'origin' ? v : encodeURIComponent(v)}`)
    .join('&');
  return `https://${lang}.wikipedia.org/w/api.php?${qs}`;
}

/** What every topic request asks for: a short description, a three-sentence intro and the url. */
const PAGE_PROPS = {
  prop: 'description|extracts|info|pageprops',
  exintro: '1',
  explaintext: '1',
  exsentences: '3',
  inprop: 'url',
  ppprop: 'disambiguation',
};

/** How long a request may hang before it counts as a failed connection. */
export const REQUEST_TIMEOUT_MS = 15_000;

/**
 * GETs Wikipedia JSON. A caller's abort stays an AbortError, whenever it lands; a connection that
 * stalls past REQUEST_TIMEOUT_MS becomes a network WikiError, so the screen can offer Try again.
 */
async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  // combined by hand: AbortSignal.any is too new for older Safari
  const ctrl = new AbortController();
  const callOff = () => ctrl.abort(signal?.reason);
  if (signal?.aborted) callOff();
  signal?.addEventListener('abort', callOff, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort(new DOMException('Wikipedia took too long.', 'TimeoutError'));
  }, REQUEST_TIMEOUT_MS);
  const failed = (e: unknown, otherwise: WikiError) => {
    if (signal?.aborted) return new DOMException('The request was called off.', 'AbortError');
    if (timedOut) return new WikiError('network', 'Wikipedia is taking too long to answer.');
    if (e instanceof DOMException && e.name === 'AbortError') return e;
    return otherwise;
  };
  try {
    let res: Response;
    try {
      res = await fetch(url, { signal: ctrl.signal, headers: { 'Api-User-Agent': API_USER_AGENT } });
    } catch (e) {
      throw failed(e, new WikiError('network', "Can't reach Wikipedia right now."));
    }
    if (!res.ok) throw new WikiError('http', `Wikipedia answered ${res.status}.`);
    try {
      return await res.json();
    } catch (e) {
      throw failed(e, new WikiError('http', 'Wikipedia sent something unreadable.'));
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', callOff);
  }
}

export async function searchTitles(q: string, signal?: AbortSignal, lang = LANG): Promise<Suggestion[]> {
  const query = q.trim();
  if (!query) return [];
  const json = await getJson(
    apiUrl(lang, { generator: 'prefixsearch', gpssearch: query, gpslimit: '8', gpsnamespace: '0', redirects: '1', prop: 'description|pageprops', ppprop: 'disambiguation' }),
    signal,
  );
  return parseSuggestions(json);
}

export async function fetchTopic(title: string, signal?: AbortSignal, lang = LANG): Promise<WikiPage> {
  const [page] = parsePages(await getJson(apiUrl(lang, { titles: title, redirects: '1', ...PAGE_PROPS }), signal), lang);
  if (!page) throw new WikiError('empty', `Wikipedia has no article called ${title}.`);
  return page;
}

/**
 * Six "more like this" articles that are not on the map yet. Deep in a well-explored corner the
 * first twenty are mostly taken, so it reads one page further before settling for fewer.
 */
export async function fetchRelated(title: string, exclude: Set<string>, signal?: AbortSignal, lang = LANG): Promise<WikiPage[]> {
  const ask = (offset?: string) =>
    getJson(
      apiUrl(lang, {
        generator: 'search', gsrsearch: `morelike:${title}`, gsrnamespace: '0', gsrlimit: '20', exlimit: '20', ...PAGE_PROPS,
        ...(offset ? { gsroffset: offset } : {}),
      }),
      signal,
    );
  const first = await ask();
  const out = pickRelated(parsePages(first, lang), { self: title, exclude });
  const offset = nextOffset(first);
  if (out.length >= 6 || !offset) return out;
  const taken = new Set([...exclude, ...out.map((p) => titleKey(p.title))]);
  const more = pickRelated(parsePages(await ask(offset), lang), { self: title, exclude: taken, max: 6 - out.length });
  return [...out, ...more];
}

function nextOffset(json: unknown): string | null {
  const off = (json as { continue?: { gsroffset?: unknown } } | null)?.continue?.gsroffset;
  return typeof off === 'number' || typeof off === 'string' ? String(off) : null;
}

export async function randomTopic(recent: string[], lang = LANG): Promise<WikiPage> {
  if (lang === 'en') return fetchTopic(pickSeed(recent));
  const json = await getJson(apiUrl(lang, { generator: 'random', grnnamespace: '0', grnlimit: '10', ...PAGE_PROPS, exlimit: '10' }));
  const pages = parsePages(json, lang).filter((p) => !p.disambiguation);
  if (!pages.length) throw new WikiError('empty', 'Wikipedia sent no random article.');
  return pages.reduce((a, b) => (b.length > a.length ? b : a));
}
