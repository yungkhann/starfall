import { afterEach, describe, expect, it, vi } from 'vitest';
import morelike from './__fixtures__/morelike-moon.json';
import prefix from './__fixtures__/prefix-rabbit.json';
import titles from './__fixtures__/titles-moon.json';
import { apiUrl, fetchRelated, fetchTopic, randomTopic, REQUEST_TIMEOUT_MS, searchTitles, WikiError } from './api';

type Call = { url: string; init?: RequestInit };

function stubFetch(respond: (url: string) => { status?: number; body?: unknown } | Error) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const r = respond(url);
    if (r instanceof Error) throw r;
    const status = r.status ?? 200;
    return { ok: status >= 200 && status < 300, status, json: async () => r.body } as Response;
  });
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A fetch that never answers, the way a stalled connection behaves, until its signal aborts. */
function stallFetch() {
  vi.stubGlobal('fetch', (_url: string, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal?.reason ?? new DOMException('Aborted', 'AbortError')));
    }));
}

describe('a request that hangs or is called off', () => {
  it('gives up on a stalled connection after the timeout with a network error', async () => {
    vi.useFakeTimers();
    stallFetch();
    const out = fetchRelated('Moon', new Set()).catch((e) => e);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS + 10);
    const err = await out;
    expect(err).toBeInstanceOf(WikiError);
    expect(err.kind).toBe('network');
  });

  it('stays an abort, not an unreadable answer, when the caller calls it off while the body is read', async () => {
    const ctrl = new AbortController();
    vi.stubGlobal('fetch', async () => ({
      ok: true,
      status: 200,
      json: () => {
        ctrl.abort();
        return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
      },
    }) as unknown as Response);
    const err = await searchTitles('Mars', ctrl.signal).catch((e) => e);
    expect(err).not.toBeInstanceOf(WikiError);
    expect(err.name).toBe('AbortError');
  });

  it('stays an abort when the caller calls it off before an answer', async () => {
    const ctrl = new AbortController();
    stallFetch();
    const out = searchTitles('Mars', ctrl.signal).catch((e) => e);
    ctrl.abort();
    const err = await out;
    expect(err.name).toBe('AbortError');
  });
});

describe('apiUrl', () => {
  it('builds an encoded action API url for the language', () => {
    const url = apiUrl('en', { titles: 'Prouhet–Tarry–Escott problem' });
    expect(url.startsWith('https://en.wikipedia.org/w/api.php?')).toBe(true);
    expect(url).toContain('format=json');
    expect(url).toContain('formatversion=2');
    expect(url).toContain('origin=*');
    expect(url).toContain('titles=Prouhet%E2%80%93Tarry%E2%80%93Escott%20problem');
  });
});

describe('fetchRelated', () => {
  it('asks for twenty "more like" results and keeps six', async () => {
    const calls = stubFetch(() => ({ body: morelike }));
    const out = await fetchRelated('Moon', new Set());
    expect(calls[0].url).toContain('gsrsearch=morelike%3AMoon');
    expect(calls[0].url).toContain('gsrlimit=20');
    expect(new Headers(calls[0].init?.headers).get('Api-User-Agent')).toBe('RabbitHole/1.0');
    expect(out).toHaveLength(6);
  });

  it('skips topics already on the map', async () => {
    stubFetch(() => ({ body: morelike }));
    const out = await fetchRelated('Moon', new Set(['far side of the moon']));
    expect(out.map((p) => p.title)).not.toContain('Far side of the Moon');
  });

  it('reads on into the next page when the map already holds most of the first', async () => {
    const onMap = morelike.query.pages.map((p) => p.title.toLowerCase()).filter((t) => t !== 'far side of the moon' && t !== 'geology of the moon');
    const fresh = ['Selene', 'Lunar month', 'Earthshine', 'Tidal locking', 'Lunar phase', 'Supermoon', 'Blue moon'];
    const next = {
      query: { pages: fresh.map((title, i) => ({ pageid: 900 + i, ns: 0, title, index: 13 + i, description: 'd', extract: `${title} is a thing.`, length: 5000 })) },
    };
    const calls = stubFetch((url) => ({ body: url.includes('gsroffset') ? next : morelike }));
    const out = await fetchRelated('Moon', new Set(onMap));
    expect(calls).toHaveLength(2);
    expect(calls[1].url).toContain('gsroffset=12');
    expect(out.map((p) => p.title)).toEqual(['Far side of the Moon', 'Geology of the Moon', 'Selene', 'Lunar month', 'Earthshine', 'Tidal locking']);
  });

  it('asks once when the first page already gives six', async () => {
    const calls = stubFetch(() => ({ body: morelike }));
    await fetchRelated('Moon', new Set());
    expect(calls).toHaveLength(1);
  });

  it('reports a network failure', async () => {
    stubFetch(() => new TypeError('Failed to fetch'));
    await expect(fetchRelated('Moon', new Set())).rejects.toMatchObject({ name: 'WikiError', kind: 'network' });
  });

  it('reports an http failure', async () => {
    stubFetch(() => ({ status: 503, body: {} }));
    const err = await fetchRelated('Moon', new Set()).catch((e) => e);
    expect(err).toBeInstanceOf(WikiError);
    expect(err.kind).toBe('http');
  });

  it('lets an abort through untouched', async () => {
    stubFetch(() => new DOMException('aborted', 'AbortError'));
    await expect(fetchRelated('Moon', new Set())).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('fetchTopic', () => {
  it('returns the page', async () => {
    const calls = stubFetch(() => ({ body: titles }));
    const moon = await fetchTopic('Moon');
    expect(calls[0].url).toContain('titles=Moon');
    expect(calls[0].url).toContain('redirects=1');
    expect(moon.title).toBe('Moon');
  });

  it('says so when the article does not exist', async () => {
    stubFetch(() => ({ body: { query: { pages: [{ title: 'Qqq', missing: true }] } } }));
    await expect(fetchTopic('Qqq')).rejects.toMatchObject({ kind: 'empty' });
  });
});

describe('searchTitles', () => {
  it('returns suggestions from a prefix search', async () => {
    const calls = stubFetch(() => ({ body: prefix }));
    const s = await searchTitles('rabbit ho');
    expect(calls[0].url).toContain('gpssearch=rabbit%20ho');
    expect(s[0].title).toBe('Rabbit Hole (2010 film)');
  });

  it('does not call Wikipedia for a blank query', async () => {
    const calls = stubFetch(() => ({ body: prefix }));
    expect(await searchTitles('   ')).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe('randomTopic', () => {
  it('opens a hand-picked seed in English', async () => {
    const calls = stubFetch(() => ({ body: titles }));
    const page = await randomTopic([]);
    expect(calls[0].url).toContain('titles=');
    expect(page.title).toBe('Moon');
  });

  it('falls back to Wikipedia random, longest of ten, in other languages', async () => {
    const calls = stubFetch(() => ({
      body: { query: { pages: [{ title: 'Kurz', length: 900 }, { title: 'Lang', length: 40000 }, { title: 'Mittel', length: 9000 }] } },
    }));
    const page = await randomTopic([], 'de');
    expect(calls[0].url.startsWith('https://de.wikipedia.org/')).toBe(true);
    expect(calls[0].url).toContain('generator=random');
    expect(page.title).toBe('Lang');
  });
});
