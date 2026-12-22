import type { PlayerId, SessionState } from './types.ts';

/** Games a person has won tonight. */
export function racks(state: SessionState, id: PlayerId): number {
  return state.results.filter((r) => r.winnerId === id).length;
}

/** Tonight's record between two people: wins for `a` and for `b`. */
export function headToHead(
  state: SessionState,
  a: PlayerId,
  b: PlayerId,
): { readonly a: number; readonly b: number } {
  let wa = 0;
  let wb = 0;
  for (const r of state.results) {
    const between = (r.winnerId === a && r.loserId === b) || (r.winnerId === b && r.loserId === a);
    if (!between) continue;
    if (r.winnerId === a) wa++;
    else wb++;
  }
  return { a: wa, b: wb };
}

/** Wins in a row at the end of this person's own games. */
export function streak(state: SessionState, id: PlayerId): number {
  let n = 0;
  for (let i = state.results.length - 1; i >= 0; i--) {
    const r = state.results[i];
    if (r?.winnerId !== id && r?.loserId !== id) continue;
    if (r.winnerId !== id) break;
    n++;
  }
  return n;
}

/** Names of people who are off the list tonight, most recent first, without repeats. */
export function recentNames(state: SessionState): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = state.players.length - 1; i >= 0; i--) {
    const p = state.players[i];
    if (p?.status !== 'gone') continue;
    const key = p.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p.name);
  }
  // A name that is on the table or in the line right now is not offered again.
  const active = new Set(
    state.players.filter((p) => p.status !== 'gone').map((p) => p.name.toLowerCase()),
  );
  return out.filter((n) => !active.has(n.toLowerCase()));
}
