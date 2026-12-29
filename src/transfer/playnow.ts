// A match in a link and its racks back out (ADR 0014). The payloads ride in the # part, which is
// never sent to a server; they hold names, a race, a rule and rack results, never a credential.
// Everything read here is untrusted. Nothing is fetched or run.
import { parseMatchSetup } from '@djwirzz/pool-match';
import type { BreakRule } from '@djwirzz/pool-match';
import { cleanName } from '../core/names.ts';
import { MAX_RACE_TO, matchRacks } from '../core/match.ts';
import type { HandBack, MatchSession, NewMatch } from '../core/match.ts';

/** The fragment key: `#pm=...`. */
const KEY = 'pm';
export const MAX_LOAD_CHARS = 4_000;
const MAX_KEY_CHARS = 64;
const MAX_RETURN_CHARS = 300;
const BREAK_RULES: readonly BreakRule[] = ['alternate', 'winnerBreaks', 'loserBreaks', 'none'];

/** Origins a result may be sent back to. A build setting; the default is the tournament app. */
export const DEFAULT_RETURN_ORIGINS = ['https://rack-tournaments.pages.dev'];

export function returnOrigins(): readonly string[] {
  const set = import.meta.env.VITE_RETURN_ORIGINS ?? '';
  const list = set
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  return list.length > 0 ? list : DEFAULT_RETURN_ORIGINS;
}

export type LoadError = 'bad' | 'newer' | 'origin';
export type Loaded =
  | { readonly ok: true; readonly match: NewMatch }
  | { readonly ok: false; readonly error: LoadError };

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function fromBase64Url(code: string): string | null {
  if (code === '' || code.length > MAX_LOAD_CHARS || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
  try {
    const b64 = code.replaceAll('-', '+').replaceAll('_', '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** The payload in a location.hash, or null if there is none. */
export function loadFromHash(hash: string): string | null {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const p = params.get(KEY);
  return p === null || p === '' ? null : p;
}

/** A short stable id for a match that arrived in a link, so two bracket keys never collide. */
export function localId(returnTo: string, key: string): string {
  const text = `${returnTo}\n${key}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `pm:${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/** True if the address is one a result may go back to. */
export function returnAllowed(
  returnTo: string,
  origins: readonly string[] = returnOrigins(),
): boolean {
  if (returnTo.length > MAX_RETURN_CHARS) return false;
  let url: URL;
  try {
    url = new URL(returnTo);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '') return false;
  if (!origins.includes(url.origin)) return false;
  return url.pathname === '/' && url.hash.startsWith('#/') && url.search === '';
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

/** A match to start from a link's code. Unknown fields are ignored; anything wrong is refused. */
export function parseLoad(code: string, origins: readonly string[] = returnOrigins()): Loaded {
  const bad: Loaded = { ok: false, error: 'bad' };
  const text = fromBase64Url(code);
  if (text === null) return bad;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return bad;
  }
  if (!isObj(data)) return bad;
  if (typeof data.v === 'number' && Number.isInteger(data.v) && data.v > 1) {
    return { ok: false, error: 'newer' };
  }
  if (data.v !== 1) return bad;
  const { match, players, raceTo, breakRule, returnTo } = data;
  if (typeof match !== 'string' || match === '' || match.length > MAX_KEY_CHARS) return bad;
  if (typeof returnTo !== 'string') return bad;
  if (!Array.isArray(players) || players.length !== 2) return bad;
  const named: { id: string; name: string }[] = [];
  for (const p of players as unknown[]) {
    if (!isObj(p) || typeof p.id !== 'string' || typeof p.name !== 'string') return bad;
    const name = cleanName(p.name);
    if (p.id === '' || p.id.length > 100 || name === '') return bad;
    named.push({ id: p.id, name });
  }
  const [a, b] = named;
  if (a === undefined || b === undefined || a.id === b.id) return bad;
  if (!Number.isInteger(raceTo) || (raceTo as number) < 1 || (raceTo as number) > MAX_RACE_TO) {
    return bad;
  }
  if (breakRule !== undefined && !BREAK_RULES.includes(breakRule as BreakRule)) return bad;
  if (!returnAllowed(returnTo, origins)) return { ok: false, error: 'origin' };

  const id = localId(returnTo, match);
  const setup = parseMatchSetup({
    v: 1,
    id,
    players: [a, b],
    raceTo,
    ...(breakRule === undefined ? {} : { breakRule }),
  });
  if (!setup.ok) return bad;
  return {
    ok: true,
    match: {
      id,
      players: [a, b],
      raceTo: raceTo as number,
      ...(breakRule === undefined ? {} : { breakRule: breakRule as BreakRule }),
      firstBreaker: 0,
      handBack: { key: match, returnTo },
    },
  };
}

/** The code for the racks the clock holds now. Same racks, same code. */
export function encodeResult(m: MatchSession): string | null {
  if (m.handBack === undefined) return null;
  return toBase64Url(JSON.stringify({ v: 1, match: m.handBack.key, racks: matchRacks(m) }));
}

export function resultLink(handBack: HandBack, code: string): string {
  return `${handBack.returnTo.replace(/\/+$/, '')}/r/${code}`;
}

/** Plain-words text for each way a link can fail. */
export const LOAD_MESSAGES: Record<LoadError, string> = {
  bad: 'That link didn’t work, so no match was started. Ask for a new one.',
  newer:
    'That link is from a newer version. Reload the clock to update it, then open the link again.',
  origin:
    'That link asks to send the result to an address this clock doesn’t know, so it wasn’t opened.',
};
