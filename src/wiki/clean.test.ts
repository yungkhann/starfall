import { describe, expect, it } from 'vitest';
import { cleanExtract, titleKey } from './clean';

describe('cleanExtract', () => {
  it('removes empty parentheses left by stripped pronunciations', () => {
    expect(cleanExtract('Phobos () is the innermost moon.')).toBe('Phobos is the innermost moon.');
  });

  it('removes pronunciation-only parentheses', () => {
    expect(cleanExtract('Callisto ( kə-LIST-oh) is a moon.')).toBe('Callisto is a moon.');
    expect(cleanExtract('Kyiv (; Ukrainian: Київ) is a city.')).toBe('Kyiv (Ukrainian: Київ) is a city.');
  });

  it('collapses whitespace and newlines', () => {
    expect(cleanExtract('a  b\n\nc')).toBe('a b c');
  });

  it('cuts long text on a word boundary with an ellipsis', () => {
    const long = 'word '.repeat(150).trim();
    const out = cleanExtract(long);
    expect(out.length).toBeLessThanOrEqual(421);
    expect(out.endsWith('…')).toBe(true);
    expect(out.slice(0, -1).endsWith('word')).toBe(true);
  });

  it('keeps short text whole', () => {
    expect(cleanExtract('The Moon is a satellite.')).toBe('The Moon is a satellite.');
    expect(cleanExtract('')).toBe('');
  });
});

describe('titleKey', () => {
  it('normalises underscores, spacing and case', () => {
    expect(titleKey('Far_side of  the Moon ')).toBe('far side of the moon');
  });

  it('keeps non-ASCII letters', () => {
    expect(titleKey('Prouhet–Tarry–Escott problem')).toBe('prouhet–tarry–escott problem');
  });
});
