import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseSession } from '../store/persist.ts';
import { newSession, reduce } from './reduce.ts';
import { headToHead, racks } from './stats.ts';
import type { Choice, SessionEvent, SessionState } from './types.ts';

// A step is a number of intent plus two dice. The intent is turned into an event by looking
// at the current state, so most steps are legal and the interesting states are reached.
interface Step {
  readonly kind: number;
  readonly a: number;
  readonly b: number;
}

const stepArb = fc.record({
  kind: fc.integer({ min: 0, max: 14 }),
  a: fc.integer({ min: 0, max: 1000 }),
  b: fc.integer({ min: 0, max: 1000 }),
});

const pick = <T>(xs: readonly T[], n: number): T | undefined =>
  xs.length === 0 ? undefined : xs[n % xs.length];

let counter = 0;
const nextId = (): string => `p${String(counter++)}`;

function toEvent(state: SessionState, step: Step): SessionEvent | null {
  const { kind, a, b } = step;
  const onTable = [state.left, state.right].filter((x): x is string => x !== null);
  switch (kind) {
    case 0:
    case 1:
      return { type: 'addPlayer', id: nextId(), name: `N${String(a % 40)}` };
    case 2: {
      const id = pick(state.players, a)?.id;
      return id === undefined ? null : { type: 'editPlayer', id, name: `E${String(b)}` };
    }
    case 3: {
      const id = pick(state.players, a)?.id;
      return id === undefined ? null : { type: 'removePlayer', id };
    }
    case 4: {
      const id = pick(onTable, a);
      return id === undefined ? null : { type: 'chooseSuit', solidsId: id };
    }
    case 5:
      return { type: 'finishOpen' };
    case 6:
      return { type: 'finishCancel' };
    case 7:
    case 8: {
      const winnerId = pick(onTable, a);
      if (winnerId === undefined) return null;
      return {
        type: 'finishWinner',
        winnerId,
        loserBack: b % 4 !== 0,
        winnerLeaves: b % 5 === 0,
      };
    }
    case 9: {
      if (state.asking === null) return null;
      const choice: Choice = (['up', 'circle', 'left'] as const)[b % 3] ?? 'up';
      return { type: 'decide', playerId: state.asking, choice };
    }
    case 10: {
      const circled = state.players.filter((p) => p.status === 'circled');
      const id = pick(circled, a)?.id;
      return id === undefined ? null : { type: 'returnFromCircle', id };
    }
    case 11:
    case 12:
      return { type: 'shotTap', side: a % 2 === 0 ? 'left' : 'right' };
    case 13:
      return { type: 'swapSuits' };
    default:
      return { type: 'undo' };
  }
}

function checkInvariants(state: SessionState): void {
  // The validator is the invariant: one place per person, a consistent line, phases that match.
  expect(parseSession(state)).not.toBeNull();
  expect(JSON.parse(JSON.stringify(state))).toEqual(state);

  const table = [state.left, state.right];
  for (const p of state.players) {
    if (p.status === 'circled') expect(table).not.toContain(p.id);
    const onTable = table.includes(p.id);
    expect(onTable).toBe(p.status === 'playing');
  }
  if (state.left !== null) expect(state.left).not.toBe(state.right);

  // A ring runs only in play, on a half with someone on it.
  if (state.shot !== null) {
    expect(state.phase).toBe('playing');
    expect(state[state.shot.side]).not.toBeNull();
  }

  for (const r of state.results) expect(r.winnerId).not.toBe(r.loserId);
  const total = state.players.reduce((n, p) => n + racks(state, p.id), 0);
  expect(total).toBe(state.results.length);
  for (const x of state.players) {
    for (const y of state.players) {
      if (x.id === y.id) continue;
      const xy = headToHead(state, x.id, y.id);
      const yx = headToHead(state, y.id, x.id);
      expect(xy.a).toBe(yx.b);
      expect(xy.b).toBe(yx.a);
    }
  }
}

describe('random sequences of events', () => {
  it('keep every rule of the table true', async () => {
    await fc.assert(
      fc.property(fc.array(stepArb, { minLength: 1, maxLength: 80 }), (steps) => {
        let state = newSession();
        let now = 1000;
        for (const step of steps) {
          const event = toEvent(state, step);
          if (event === null) continue;
          now += 1000;
          const before = state;
          const frozen = JSON.stringify(before);
          const after = reduce(before, event, now);

          // Pure: same inputs, same output, and the input is untouched.
          expect(JSON.stringify(before)).toBe(frozen);
          expect(reduce(before, event, now)).toEqual(after);

          // The game number only goes up by one per event, and down only on undo.
          if (event.type !== 'undo') {
            expect(after.number - before.number).toBeGreaterThanOrEqual(0);
            expect(after.number - before.number).toBeLessThanOrEqual(1);
          }

          // A loser who is back in line does not play again at once, unless nobody else was waiting.
          if (event.type === 'finishWinner' && event.winnerLeaves !== true && event.loserBack) {
            const loser = [before.left, before.right].find((id) => id !== event.winnerId);
            const rematch = before.queue.length === 0;
            if (after.results.length > before.results.length && !rematch) {
              expect([after.left, after.right]).not.toContain(loser);
              // ...and they are at the very back of the line.
              expect(after.queue.at(-1)).toBe(loser);
            }
          }

          checkInvariants(after);
          state = after;
        }
      }),
      { numRuns: 300 },
    );
  });

  it('can always be undone back to the table before Finish game', async () => {
    await fc.assert(
      fc.property(
        fc.array(stepArb, { minLength: 1, maxLength: 60 }),
        fc.boolean(),
        fc.boolean(),
        fc.integer({ min: 0, max: 1 }),
        (steps, loserBack, winnerLeaves, who) => {
          let state = newSession();
          let now = 1000;
          for (const step of steps) {
            const event = toEvent(state, step);
            if (event === null) continue;
            now += 1000;
            state = reduce(state, event, now);
          }
          if (state.phase !== 'break' && state.phase !== 'playing') return;
          const winnerId = [state.left, state.right][who];
          if (winnerId === null || winnerId === undefined) return;
          const out = [
            { type: 'finishOpen' },
            { type: 'finishWinner', winnerId, loserBack, winnerLeaves },
            { type: 'undo' },
          ] as const satisfies readonly SessionEvent[];
          let after = state;
          for (const e of out) after = reduce(after, e, now + 5000);
          // Opening Finish game stops a running ring, and undo does not bring it back.
          expect(after).toEqual({ ...state, shot: null, previous: null });
        },
      ),
      { numRuns: 300 },
    );
  });
});
