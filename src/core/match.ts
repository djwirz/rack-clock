// Match mode's pure core: a clock-side record around the `@djwirzz/pool-match` contract.
// Score, winner and status come only from the contract's `reduceMatch`; nothing here counts racks.
// Ids and time come in as arguments (ADR 0004).
import { CONTRACT_VERSION, applyEvent, reduceMatch } from '@djwirzz/pool-match';
import type { BreakRule, MatchEvent, MatchSetup, MatchState } from '@djwirzz/pool-match';
import { cleanName } from './names.ts';

export const MAX_RACE_TO = 99;

/**
 * One match as the clock keeps it. `firstBreaker` is the clock's own, not the contract's: the
 * group picks who breaks rack 1 and may change it. `previous` is one level of undo.
 */
export interface MatchSession {
  readonly v: 1;
  readonly id: string;
  readonly setup: MatchSetup;
  readonly events: readonly MatchEvent[];
  readonly firstBreaker: string;
  readonly startedAt: number;
  readonly previous: MatchSession | null;
  /** Set when the match came in a link: where its result goes back to, and the sender's key. */
  readonly handBack?: HandBack;
}

/** The sender's own key for the match, and the address its result goes back to (ADR 0014). */
export interface HandBack {
  readonly key: string;
  readonly returnTo: string;
}

export interface NewMatch {
  readonly id: string;
  readonly players: readonly [
    { readonly id: string; readonly name: string },
    { readonly id: string; readonly name: string },
  ];
  readonly raceTo: number;
  readonly breakRule?: BreakRule;
  /** Index of the player who breaks rack 1. */
  readonly firstBreaker: 0 | 1;
  readonly handBack?: HandBack;
}

/** A new match, or null if a name is empty, the ids repeat or the race is not 1 to 99. */
export function newMatch(input: NewMatch, now: number): MatchSession | null {
  const [p1, p2] = input.players;
  const n1 = cleanName(p1.name);
  const n2 = cleanName(p2.name);
  if (n1 === '' || n2 === '' || p1.id === p2.id || input.id === '') return null;
  if (!Number.isInteger(input.raceTo) || input.raceTo < 1 || input.raceTo > MAX_RACE_TO) {
    return null;
  }
  const setup: MatchSetup = {
    v: CONTRACT_VERSION,
    id: input.id,
    players: [
      { id: p1.id, name: n1 },
      { id: p2.id, name: n2 },
    ],
    raceTo: input.raceTo,
    ...(input.breakRule === undefined ? {} : { breakRule: input.breakRule }),
  };
  return {
    v: 1,
    id: input.id,
    setup,
    events: [],
    firstBreaker: input.players[input.firstBreaker].id,
    startedAt: now,
    previous: null,
    ...(input.handBack === undefined ? {} : { handBack: input.handBack }),
  };
}

export interface SentRack {
  readonly id: string;
  readonly rack: number;
  readonly winner: string;
}

/** The racks held now, numbered from 1. The id is the rack's event id, so it never changes. */
export function matchRacks(m: MatchSession): SentRack[] {
  const out: SentRack[] = [];
  for (const e of m.events) {
    if (e.type === 'rackWon') out.push({ id: e.id, rack: e.rack, winner: e.winner });
  }
  return out;
}

export function matchState(m: MatchSession): MatchState {
  return reduceMatch(m.setup, m.events).state;
}

/** One phone, one reporter: every rack is sent by the first player (the contract's reporter). */
export function scoreRack(
  m: MatchSession,
  winnerId: string,
  eventId: string,
  now: number,
): MatchSession {
  const state = matchState(m);
  if (state.status !== 'inProgress') return m;
  const event: MatchEvent = {
    v: CONTRACT_VERSION,
    type: 'rackWon',
    id: eventId,
    matchId: m.id,
    by: m.setup.players[0].id,
    at: now,
    rack: state.racks.length + 1,
    winner: winnerId,
  };
  const result = applyEvent(state, event);
  if (!result.ok || !result.applied) return m;
  return { ...m, events: [...m.events, event], previous: { ...m, previous: null } };
}

export function canUndo(m: MatchSession): boolean {
  return m.previous !== null;
}

/** Back to before the last scored rack, even after the race was reached. One level. */
export function undoRack(m: MatchSession): MatchSession {
  if (m.previous === null) return m;
  return { ...m.previous, firstBreaker: m.firstBreaker };
}

export function setFirstBreaker(m: MatchSession, playerId: string): MatchSession {
  if (!m.setup.players.some((p) => p.id === playerId) || playerId === m.firstBreaker) return m;
  return { ...m, firstBreaker: playerId };
}

/**
 * Who breaks the next rack, when a rule is set. Shown, never enforced. Null with no rule, with
 * `none`, or once the match is over.
 */
export function breaker(m: MatchSession): string | null {
  const rule = m.setup.breakRule;
  const state = matchState(m);
  if (rule === undefined || rule === 'none' || state.status !== 'inProgress') return null;
  const [p1, p2] = m.setup.players;
  const other = (id: string) => (id === p1.id ? p2.id : p1.id);
  const last = state.racks[state.racks.length - 1];
  if (last === undefined) return m.firstBreaker;
  switch (rule) {
    case 'alternate':
      return state.racks.length % 2 === 0 ? m.firstBreaker : other(m.firstBreaker);
    case 'winnerBreaks':
      return last.winner;
    case 'loserBreaks':
      return other(last.winner);
  }
}
