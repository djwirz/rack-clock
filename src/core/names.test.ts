import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { cleanName, graphemeCount } from './names.ts';

describe('cleanName', () => {
  it('keeps ordinary names as typed', () => {
    expect(cleanName('DW')).toBe('DW');
    expect(cleanName('  Big   Mike ')).toBe('Big Mike');
    expect(cleanName('j.s.')).toBe('j.s.');
  });

  it('keeps accents, other scripts and right-to-left text', () => {
    for (const n of ['José', 'Zoë', 'Łukasz', '李雷', 'さくら', 'Дима', 'محمد', 'דני']) {
      expect(cleanName(n)).toBe(n);
    }
  });

  it('joins letters and combining marks the same way (NFC)', () => {
    expect(cleanName('Jose\u0301')).toBe('José');
    expect(cleanName('Jose\u0301')).toBe(cleanName('José'));
  });

  it('counts an emoji, a flag, a skin tone and a family as one character each', () => {
    const family = '👨‍👩‍👧‍👦';
    for (const e of ['🎱', '🇨🇦', '👍🏽', family, '❤️']) {
      expect(graphemeCount(e)).toBe(1);
      expect(cleanName(e)).toBe(e);
    }
  });

  it('allows exactly 20 characters and cuts the 21st, never mid-character', () => {
    expect(cleanName('a'.repeat(20))).toBe('a'.repeat(20));
    expect(cleanName('a'.repeat(21))).toBe('a'.repeat(20));
    expect(cleanName('🇨🇦'.repeat(21))).toBe('🇨🇦'.repeat(20));
    expect(cleanName('e\u0301'.repeat(25))).toBe('é'.repeat(20));
    expect(cleanName('👍🏽'.repeat(21))).toBe('👍🏽'.repeat(20));
  });

  it('bounds a pile of combining marks', () => {
    // One "character" with hundreds of marks is too big to keep; the name before it is kept.
    expect(cleanName('a' + '\u0301'.repeat(500))).toBe('');
    expect(cleanName('Bob a' + '\u0301'.repeat(500))).toBe('Bob');
    expect(cleanName('a\u0301'.repeat(5) + '\u0302'.repeat(30)).length).toBeLessThanOrEqual(80);
  });

  it('turns newlines and tabs into spaces and drops other controls', () => {
    expect(cleanName('A\nB')).toBe('A B');
    expect(cleanName('A\tB')).toBe('A B');
    expect(cleanName('A\u0000B\u0007')).toBe('AB');
  });

  it('removes invisible and direction-changing characters', () => {
    expect(cleanName('A\u200BB')).toBe('AB');
    expect(cleanName('\u202EAB\u202C')).toBe('AB');
    expect(cleanName('A\u2066B\u2069')).toBe('AB');
    expect(cleanName('A\uFEFFB\u00ADC\u2060')).toBe('ABC');
    expect(cleanName('A\u{E0041}B')).toBe('AB');
  });

  it('refuses a name with nothing visible in it', () => {
    for (const n of ['', '   ', '\u200B', '\u202E', '\u200D', '\u0301', '\n']) {
      expect(cleanName(n)).toBe('');
    }
  });

  it('drops lone surrogates', () => {
    expect(cleanName('A\uD800B')).toBe('AB');
    expect(cleanName('\uDC00')).toBe('');
  });

  it('keeps the joiner that emoji need', () => {
    expect(cleanName('👩‍💻')).toBe('👩‍💻');
  });

  it('is stable, short, clean and well formed for any text', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 120 }), (raw) => {
        const once = cleanName(raw);
        expect(cleanName(once)).toBe(once);
        expect(graphemeCount(once)).toBeLessThanOrEqual(20);
        expect(once.length).toBeLessThanOrEqual(80);
        expect(once.isWellFormed()).toBe(true);
        expect(once.normalize('NFC')).toBe(once);
        expect(once).toBe(once.trim());
      }),
      { numRuns: 500 },
    );
  });
});
