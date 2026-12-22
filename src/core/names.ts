import { MAX_NAME_LENGTH } from './types.ts';

/** Even 20 visible characters can carry piles of combining marks; this bounds the stored size. */
export const MAX_NAME_UNITS = 80;

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

const SPACES = /[\p{Z}\t\n\r\f\v\u0085]+/gu;
// Controls, and invisible format characters (soft hyphen, zero-width space, word joiner, BOM,
// bidi overrides and isolates, tag characters), but not the zero-width joiner and non-joiner,
// which emoji sequences and some scripts need. Lone surrogates go too.
const HIDDEN =
  /[\p{Cc}\p{Cs}\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD\u{E0000}-\u{E007F}]/gu;
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

/** How many characters a person sees: an emoji, a flag or a letter with accents counts once. */
export function graphemeCount(text: string): number {
  let n = 0;
  for (const part of segmenter.segment(text)) n += part.segment === '' ? 0 : 1;
  return n;
}

/**
 * The one rule for a name. NFC, no hidden or direction-changing characters, spaces collapsed,
 * at least one visible character, at most 20 visible characters (never cutting one in half).
 * Returns '' for a name that is not allowed. Applying it twice changes nothing.
 */
export function cleanName(raw: string): string {
  const text = raw
    .normalize('NFC')
    .replace(SPACES, ' ')
    .replace(HIDDEN, '')
    .replace(SPACES, ' ')
    .trim();
  let out = '';
  let count = 0;
  for (const { segment } of segmenter.segment(text)) {
    if (count === MAX_NAME_LENGTH || out.length + segment.length > MAX_NAME_UNITS) break;
    out += segment;
    count++;
  }
  out = out.trim();
  return VISIBLE.test(out) ? out : '';
}
