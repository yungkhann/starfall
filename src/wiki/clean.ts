/**
 * Tidies a Wikipedia plain-text extract for a small card: pronunciation leftovers go,
 * whitespace collapses, and long text is cut on a word boundary.
 */
export function cleanExtract(text: string, maxChars = 420): string {
  let out = text
    .replace(/\s+/g, ' ')
    .replace(/\(\s*[;,]\s*/g, '(') // "(; Ukrainian: …)" → "(Ukrainian: …)"
    .replace(/\s*\(\s+[^()]*\)/g, '') // "( kə-LIST-oh)": pronunciation-only
    .replace(/\s*\(\s*\)/g, '') // "()": a stripped pronunciation
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (out.length > maxChars) {
    const cut = out.slice(0, maxChars);
    const space = cut.lastIndexOf(' ');
    out = (space > 0 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '') + '…';
  }
  return out;
}

/** The id of a topic: one key per article however its title is spelled. */
export function titleKey(title: string): string {
  return title.replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}
