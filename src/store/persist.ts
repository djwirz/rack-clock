import { newSession } from '../core/reduce.ts';
import { cleanName } from '../core/names.ts';
import type { Phase, Player, PlayerStatus, Result, SessionState, Shot } from '../core/types.ts';

/** The part of `Storage` we use, so tests need no browser. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEY = 'rack-clock:session';

const PHASES: readonly Phase[] = ['waiting', 'break', 'playing', 'choosingWinner', 'choosingNext'];
const STATUSES: readonly PlayerStatus[] = ['playing', 'waiting', 'circled', 'gone'];

type Obj = Record<string, unknown>;

const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isIdOrNull = (x: unknown): x is string | null => x === null || typeof x === 'string';

function parsePlayers(x: unknown): Player[] | null {
  if (!Array.isArray(x)) return null;
  const out: Player[] = [];
  const ids = new Set<string>();
  for (const item of x as unknown[]) {
    if (!isObj(item)) return null;
    const { id, name, status } = item;
    if (typeof id !== 'string' || typeof name !== 'string' || typeof status !== 'string')
      return null;
    if (name === '' || cleanName(name) !== name || ids.has(id)) return null;
    if (!STATUSES.includes(status as PlayerStatus)) return null;
    ids.add(id);
    out.push({ id, name, status: status as PlayerStatus });
  }
  return out;
}

function parseResults(x: unknown, ids: ReadonlySet<string>): Result[] | null {
  if (!Array.isArray(x)) return null;
  const out: Result[] = [];
  for (const item of x as unknown[]) {
    if (!isObj(item)) return null;
    const { number, winnerId, loserId, durationMs, winnerLeft = false } = item;
    if (!isNum(number) || !isNum(durationMs) || typeof winnerLeft !== 'boolean') return null;
    if (typeof winnerId !== 'string' || typeof loserId !== 'string') return null;
    if (!ids.has(winnerId) || !ids.has(loserId)) return null;
    out.push({ number, winnerId, loserId, durationMs, winnerLeft });
  }
  return out;
}

/** Turn untrusted data into a session, or null if it is not a consistent one. */
export function parseSession(x: unknown): SessionState | null {
  return parse(x, true);
}

/** `allowPrevious` is false inside a snapshot: undo is one level deep. */
function parse(x: unknown, allowPrevious: boolean): SessionState | null {
  if (!isObj(x) || x.v !== 1) return null;
  const players = parsePlayers(x.players);
  if (players === null) return null;
  const byId = new Map(players.map((p) => [p.id, p]));
  const ids = new Set(byId.keys());

  const { queue, left, right, phase, resumePhase, number, startedAt, breaker, solids, asking } = x;
  if (!Array.isArray(queue) || !(queue as unknown[]).every((q) => typeof q === 'string'))
    return null;
  const q = queue as string[];
  if (new Set(q).size !== q.length) return null;
  for (const id of q) {
    const s = byId.get(id)?.status;
    if (s !== 'waiting' && s !== 'circled') return null;
  }
  // Everyone waiting or circled is in the line, and nobody else is.
  const inLine = players.filter((p) => p.status === 'waiting' || p.status === 'circled').length;
  if (inLine !== q.length) return null;

  if (!isIdOrNull(left) || !isIdOrNull(right) || !isIdOrNull(breaker) || !isIdOrNull(asking)) {
    return null;
  }
  for (const id of [left, right, breaker]) if (id !== null && !ids.has(id)) return null;
  for (const id of [left, right])
    if (id !== null && byId.get(id)?.status !== 'playing') return null;
  if (
    players.filter((p) => p.status === 'playing').length !==
    [left, right].filter((i) => i !== null).length
  ) {
    return null;
  }
  if (typeof phase !== 'string' || !PHASES.includes(phase as Phase)) return null;
  if (resumePhase !== 'break' && resumePhase !== 'playing') return null;
  if (!isNum(number) || number < 0 || !(startedAt === null || isNum(startedAt))) return null;
  if (solids !== null && solids !== 'left' && solids !== 'right') return null;

  const results = parseResults(x.results, ids);
  if (results === null) return null;

  const p = phase as Phase;
  const onTable = left !== null && right !== null;
  if (
    (p === 'break' || p === 'playing' || p === 'choosingWinner') &&
    (!onTable || startedAt === null)
  ) {
    return null;
  }
  if (p === 'choosingNext') {
    if (asking === null || !q.includes(asking) || onTable) return null;
  } else if (asking !== null) {
    return null;
  }

  // A ring runs only while a game is being played, on a half with someone on it.
  let shot: Shot | null = null;
  if (x.shot !== undefined && x.shot !== null) {
    if (!isObj(x.shot) || !isNum(x.shot.startedAt)) return null;
    const side = x.shot.side;
    if (
      (side !== 'left' && side !== 'right') ||
      p !== 'playing' ||
      (side === 'left' ? left : right) === null
    )
      return null;
    shot = { side, startedAt: x.shot.startedAt };
  }

  // Saves from before undo existed have no `previous`.
  let previous: SessionState | null = null;
  if (x.previous !== undefined && x.previous !== null) {
    if (!allowPrevious) return null;
    previous = parse(x.previous, false);
    if (previous === null) return null;
  }

  return {
    v: 1,
    players,
    queue: q,
    left,
    right,
    phase: p,
    resumePhase,
    number,
    startedAt,
    breaker,
    solids,
    asking,
    results,
    shot,
    previous,
  };
}

export function save(store: KeyValueStore, state: SessionState): void {
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or a full store: the session still works, it just won't survive a reload.
  }
}

/** The saved session, or a new one if nothing usable is saved. */
export function load(store: KeyValueStore): SessionState {
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (raw === null) return newSession();
    return parseSession(JSON.parse(raw)) ?? newSession();
  } catch {
    return newSession();
  }
}

export function clear(store: KeyValueStore): void {
  try {
    store.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}
