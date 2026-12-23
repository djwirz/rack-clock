import { describe, expect, it } from 'vitest';
import type { BreakRule } from '@djwirzz/pool-match';
import {
  MAX_RACE_TO,
  breaker,
  canUndo,
  matchState,
  newMatch,
  scoreRack,
  setFirstBreaker,
  undoRack,
} from './match.ts';
import type { MatchSession } from './match.ts';

function start(raceTo = 3, breakRule?: BreakRule, firstBreaker: 0 | 1 = 0): MatchSession {
  const m = newMatch(
    {
      id: 'm1',
      players: [
        { id: 'a', name: 'DJW' },
        { id: 'b', name: 'RK' },
      ],
      raceTo,
      ...(breakRule === undefined ? {} : { breakRule }),
      firstBreaker,
    },
    1000,
  );
  if (m === null) throw new Error('match not made');
  return m;
}

/** Score the racks in order; each gets its own event id. */
function play(m: MatchSession, ...winners: string[]): MatchSession {
  return winners.reduce(
    (s, w, i) => scoreRack(s, w, `e${String(s.events.length)}-${String(i)}`, 2000 + i),
    m,
  );
}

describe('starting a match', () => {
  it('makes a match at 0-0 with the names cleaned', () => {
    const m = newMatch(
      {
        id: 'm1',
        players: [
          { id: 'a', name: '  DJW ' },
          { id: 'b', name: 'abcdefghijklmnopqrstuvwxyz' },
        ],
        raceTo: 5,
        firstBreaker: 1,
      },
      1000,
    );
    expect(m?.setup.players.map((p) => p.name)).toEqual(['DJW', 'abcdefghijklmnopqrst']);
    expect(m && matchState(m).score).toEqual([0, 0]);
    expect(m?.firstBreaker).toBe('b');
  });

  it('refuses an empty name, the same id twice, and a bad race length', () => {
    const p = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ] as const;
    const base = { id: 'm', players: p, raceTo: 3, firstBreaker: 0 as const };
    expect(newMatch({ ...base, players: [{ id: 'a', name: ' ' }, p[1]] }, 0)).toBeNull();
    expect(newMatch({ ...base, players: [p[0], { id: 'a', name: 'B' }] }, 0)).toBeNull();
    for (const raceTo of [0, -1, 1.5, Number.NaN, MAX_RACE_TO + 1]) {
      expect(newMatch({ ...base, raceTo }, 0)).toBeNull();
    }
    expect(newMatch({ ...base, raceTo: 1 }, 0)).not.toBeNull();
  });

  it('allows two players with the same name', () => {
    const m = newMatch(
      {
        id: 'm',
        players: [
          { id: 'a', name: 'DJW' },
          { id: 'b', name: 'DJW' },
        ],
        raceTo: 2,
        firstBreaker: 0,
      },
      0,
    );
    expect(m).not.toBeNull();
  });
});

describe('scoring racks', () => {
  it('counts racks through the contract and ends at race-to as provisional', () => {
    let m = play(start(3), 'a', 'b', 'a');
    expect(matchState(m).score).toEqual([2, 1]);
    expect(matchState(m).status).toBe('inProgress');
    m = play(m, 'a');
    const s = matchState(m);
    expect(s.score).toEqual([3, 1]);
    expect(s.status).toBe('provisional');
    expect(s.winner).toBe('a');
  });

  it('ignores a rack after the match is complete, and an unknown winner', () => {
    const done = play(start(1), 'b');
    expect(scoreRack(done, 'a', 'x', 5)).toBe(done);
    expect(scoreRack(start(), 'zzz', 'x', 5).events).toEqual([]);
  });

  it('sends the same event id twice as one rack', () => {
    const m = start();
    const once = scoreRack(m, 'a', 'same', 1);
    const twice = scoreRack(once, 'a', 'same', 2);
    expect(matchState(twice).score).toEqual([1, 0]);
  });

  it('is pure: the match given is not changed', () => {
    const m = start();
    const copy = JSON.stringify(m);
    scoreRack(m, 'a', 'e1', 5);
    expect(JSON.stringify(m)).toBe(copy);
  });
});

describe('undo', () => {
  it('takes back the last rack, one level', () => {
    const m = play(start(5), 'a', 'b');
    expect(canUndo(m)).toBe(true);
    const u = undoRack(m);
    expect(matchState(u).score).toEqual([1, 0]);
    expect(canUndo(u)).toBe(false);
    expect(undoRack(u)).toBe(u);
  });

  it('reopens a finished match', () => {
    const done = play(start(2), 'a', 'a');
    expect(matchState(done).status).toBe('provisional');
    const u = undoRack(done);
    expect(matchState(u).status).toBe('inProgress');
    expect(matchState(u).score).toEqual([1, 0]);
    expect(matchState(play(u, 'b')).score).toEqual([1, 1]);
  });

  it('has nothing to undo at the start', () => {
    expect(canUndo(start())).toBe(false);
  });

  it('keeps a change of first breaker made since', () => {
    const m = setFirstBreaker(play(start(5, 'alternate'), 'a'), 'b');
    expect(undoRack(m).firstBreaker).toBe('b');
  });
});

describe('who breaks', () => {
  it('shows nobody with no rule or the none rule', () => {
    expect(breaker(start(3))).toBeNull();
    expect(breaker(start(3, 'none'))).toBeNull();
  });

  it('puts the chosen first breaker on rack 1 under every rule', () => {
    for (const rule of ['alternate', 'winnerBreaks', 'loserBreaks'] as const) {
      expect(breaker(start(3, rule, 0))).toBe('a');
      expect(breaker(start(3, rule, 1))).toBe('b');
    }
  });

  it('alternate: swaps each rack whoever won', () => {
    const m = start(9, 'alternate');
    expect(breaker(play(m, 'a'))).toBe('b');
    expect(breaker(play(m, 'a', 'a'))).toBe('a');
    expect(breaker(play(m, 'a', 'a', 'b'))).toBe('b');
  });

  it('winnerBreaks: the last rack winner', () => {
    const m = start(9, 'winnerBreaks');
    expect(breaker(play(m, 'b'))).toBe('b');
    expect(breaker(play(m, 'b', 'a'))).toBe('a');
  });

  it('loserBreaks: the last rack loser', () => {
    const m = start(9, 'loserBreaks');
    expect(breaker(play(m, 'b'))).toBe('a');
    expect(breaker(play(m, 'b', 'a'))).toBe('b');
  });

  it('shows nobody once the match is over', () => {
    expect(breaker(play(start(1, 'alternate'), 'a'))).toBeNull();
  });

  it('can be changed at any time, and moves the alternate order with it', () => {
    const m = play(start(9, 'alternate'), 'a');
    expect(breaker(m)).toBe('b');
    expect(breaker(setFirstBreaker(m, 'b'))).toBe('a');
  });

  it('ignores a first breaker who is not in the match', () => {
    const m = start(3, 'alternate');
    expect(setFirstBreaker(m, 'zzz')).toBe(m);
  });
});
