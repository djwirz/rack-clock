// Helpers for tests: build a session by feeding events through the reducer.
import { newSession, reduce } from './reduce.ts';
import type { SessionEvent, SessionState } from './types.ts';

export function run(events: readonly SessionEvent[], start?: SessionState) {
  // A session built by `table` ended its setup at t=2000; carry on well after that.
  let t = start === undefined ? 1000 : 10_000;
  let state = start ?? newSession();
  for (const e of events) {
    state = reduce(state, e, t);
    t += 1000;
  }
  return state;
}

export const add = (id: string, name = id.toUpperCase()): SessionEvent => ({
  type: 'addPlayer',
  id,
  name,
});

/** a on the left, b on the right, then c, d, e waiting in that order. */
export function table(...ids: string[]): SessionState {
  return run(ids.map((id) => add(id)));
}

/** Finish the current game: `winner` wins, and the loser is back in line. */
export const finish = (winnerId: string, loserBack = true): SessionEvent[] => [
  { type: 'finishOpen' },
  { type: 'finishWinner', winnerId, loserBack },
];

export const decide = (playerId: string, choice: 'up' | 'circle' | 'left'): SessionEvent => ({
  type: 'decide',
  playerId,
  choice,
});

export function names(state: SessionState, ids: readonly (string | null)[]): (string | null)[] {
  return ids.map((id) => state.players.find((p) => p.id === id)?.name ?? null);
}
