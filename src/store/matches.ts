// Saved matches (ADR 0011): each in its own key, so they never collide with the casual session
// (`persist.ts`) or with each other. Data from storage is untrusted, like a casual save.
import { parseMatchEvent, parseMatchSetup, reduceMatch } from '@djwirzz/pool-match';
import type { MatchEvent } from '@djwirzz/pool-match';
import { cleanName } from '../core/names.ts';
import type { HandBack, MatchSession } from '../core/match.ts';
import type { KeyValueStore } from './persist.ts';

export const INDEX_KEY = 'rack-clock:matches';
export const ACTIVE_KEY = 'rack-clock:active-match';
export const matchKey = (id: string): string => `rack-clock:match:${id}`;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Turn untrusted data into a match, or null if it is not a consistent one. */
export function parseMatch(x: unknown): MatchSession | null {
  return parse(x, true);
}

function parse(x: unknown, allowPrevious: boolean): MatchSession | null {
  if (!isObj(x) || x.v !== 1) return null;
  const { id, firstBreaker, startedAt } = x;
  if (typeof id !== 'string' || id === '' || typeof firstBreaker !== 'string') return null;
  if (typeof startedAt !== 'number' || !Number.isFinite(startedAt)) return null;

  const setup = parseMatchSetup(x.setup);
  if (!setup.ok || setup.value.id !== id) return null;
  const players = setup.value.players;
  if (players[0].id === players[1].id) return null;
  if (players.some((p) => cleanName(p.name) !== p.name || p.name === '')) return null;
  if (!players.some((p) => p.id === firstBreaker)) return null;

  if (!Array.isArray(x.events)) return null;
  const events: MatchEvent[] = [];
  for (const raw of x.events as unknown[]) {
    const e = parseMatchEvent(raw);
    if (!e.ok) return null;
    events.push(e.value);
  }
  // Every event must be one the contract accepts; a save that replays with rejects is damaged.
  if (reduceMatch(setup.value, events).rejected.length > 0) return null;

  let previous: MatchSession | null = null;
  if (x.previous !== undefined && x.previous !== null) {
    if (!allowPrevious) return null;
    previous = parse(x.previous, false);
    if (previous === null || previous.id !== id) return null;
  }
  let handBack: HandBack | undefined;
  if (x.handBack !== undefined) {
    const h = x.handBack;
    if (!isObj(h) || typeof h.key !== 'string' || typeof h.returnTo !== 'string') return null;
    if (h.key === '' || h.returnTo === '') return null;
    handBack = { key: h.key, returnTo: h.returnTo };
  }
  return {
    v: 1,
    id,
    setup: setup.value,
    events,
    firstBreaker,
    startedAt,
    previous,
    ...(handBack === undefined ? {} : { handBack }),
  };
}

function readIndex(store: KeyValueStore): string[] {
  try {
    const raw = store.getItem(INDEX_KEY);
    if (raw === null) return [];
    const x: unknown = JSON.parse(raw);
    if (!Array.isArray(x)) return [];
    return (x as unknown[]).filter((i): i is string => typeof i === 'string');
  } catch {
    return [];
  }
}

function writeIndex(store: KeyValueStore, ids: readonly string[]): void {
  try {
    store.setItem(INDEX_KEY, JSON.stringify(ids));
  } catch {
    // Private mode or a full store: the match still works until the page closes.
  }
}

export function loadMatch(store: KeyValueStore, id: string): MatchSession | null {
  try {
    const raw = store.getItem(matchKey(id));
    if (raw === null) return null;
    const m = parseMatch(JSON.parse(raw));
    return m?.id === id ? m : null;
  } catch {
    return null;
  }
}

/** Saves the match and puts it first in the list. */
export function saveMatch(store: KeyValueStore, m: MatchSession): void {
  try {
    store.setItem(matchKey(m.id), JSON.stringify(m));
  } catch {
    return;
  }
  writeIndex(store, [m.id, ...readIndex(store).filter((i) => i !== m.id)]);
}

export function deleteMatch(store: KeyValueStore, id: string): void {
  if (getActive(store) === id) setActive(store, null);
  try {
    store.removeItem(matchKey(id));
  } catch {
    // Nothing to remove.
  }
  writeIndex(
    store,
    readIndex(store).filter((i) => i !== id),
  );
}

/** Saved matches, most recently saved first; ones that no longer load are left out. */
export function listMatches(store: KeyValueStore): MatchSession[] {
  return readIndex(store)
    .map((id) => loadMatch(store, id))
    .filter((m): m is MatchSession => m !== null);
}

/** The match open on the table, if any; null means the casual table is showing. */
export function getActive(store: KeyValueStore): string | null {
  try {
    return store.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActive(store: KeyValueStore, id: string | null): void {
  try {
    if (id === null) store.removeItem(ACTIVE_KEY);
    else store.setItem(ACTIVE_KEY, id);
  } catch {
    // Private mode: the table just opens on the casual session next time.
  }
}
