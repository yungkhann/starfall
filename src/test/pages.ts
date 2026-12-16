import type { WikiPage } from '../wiki/parse';

/** A made-up Wikipedia page for tests. */
export const page = (title: string, rank = 1): WikiPage => ({
  title, rank, description: `About ${title}`, extract: `${title} is a thing.`, url: `https://en.wikipedia.org/wiki/${title}`, length: 1000, disambiguation: false,
});

/** Six made-up related pages, ranked 1 to 6. */
export const six = (prefix: string) => [1, 2, 3, 4, 5, 6].map((i) => page(`${prefix} ${i}`, i));
