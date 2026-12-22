import { describe, expect, it } from 'vitest';
import { BEEP_AT_MS, beepDue, shotRemainingMs } from './clock.ts';
import { reduce } from './reduce.ts';
import { finish, run, table } from './testing.ts';
import type { SessionEvent, SessionState } from './types.ts';

const playing = (): SessionState =>
  run([{ type: 'chooseSuit', solidsId: 'a' }], table('a', 'b', 'c'));
const tap = (side: 'left' | 'right'): SessionEvent => ({ type: 'shotTap', side });

describe('shot-clock ring', () => {
  it('starts when a ball is tapped during play', () => {
    const s = reduce(playing(), tap('left'), 5000);
    expect(s.shot).toEqual({ side: 'left', startedAt: 5000 });
  });

  it('moves to the other ball when it is tapped, like a chess clock', () => {
    let s = reduce(playing(), tap('left'), 5000);
    s = reduce(s, tap('right'), 9000);
    expect(s.shot).toEqual({ side: 'right', startedAt: 9000 });
  });

  it('ignores a tap on the ball whose ring is already running', () => {
    const s = reduce(playing(), tap('left'), 5000);
    expect(reduce(s, tap('left'), 9000)).toBe(s);
  });

  it('does nothing before the suit is chosen, while choosing a winner, or with an empty half', () => {
    const breaking = table('a', 'b');
    expect(reduce(breaking, tap('left'), 5000)).toBe(breaking);
    const choosing = reduce(playing(), { type: 'finishOpen' }, 5000);
    expect(reduce(choosing, tap('left'), 6000)).toBe(choosing);
    const lonely = run([{ type: 'addPlayer', id: 'a', name: 'A' }]);
    expect(reduce(lonely, tap('right'), 5000)).toBe(lonely);
  });

  it('is cleared when Finish game opens, and cancelling does not bring it back', () => {
    let s = reduce(playing(), tap('left'), 5000);
    s = reduce(s, { type: 'finishOpen' }, 6000);
    expect(s.shot).toBeNull();
    s = reduce(s, { type: 'finishCancel' }, 7000);
    expect(s.shot).toBeNull();
    expect(s.phase).toBe('playing');
  });

  it('is clear in the next game and after undo', () => {
    let s = reduce(playing(), tap('left'), 5000);
    s = run(finish('a'), s);
    expect(s.shot).toBeNull();
    s = run([{ type: 'decide', playerId: 'c', choice: 'up' }], s);
    expect(s.shot).toBeNull();
    expect(reduce(s, { type: 'undo' }, 99_000).shot).toBeNull();
  });
});

describe('swapSuits', () => {
  it('flips the suit while playing', () => {
    const s = playing();
    expect(s.solids).toBe('left');
    expect(reduce(s, { type: 'swapSuits' }, 5000).solids).toBe('right');
  });

  it('does nothing before the suit is chosen or outside play', () => {
    const breaking = table('a', 'b');
    expect(reduce(breaking, { type: 'swapSuits' }, 5000)).toBe(breaking);
    const choosing = reduce(playing(), { type: 'finishOpen' }, 5000);
    expect(reduce(choosing, { type: 'swapSuits' }, 6000)).toBe(choosing);
  });
});

describe('shot-clock time', () => {
  const shot = { startedAt: 1000 };
  it('counts down and stops at zero', () => {
    expect(shotRemainingMs(null, 120_000, 5000)).toBeNull();
    expect(shotRemainingMs(shot, 120_000, 1000)).toBe(120_000);
    expect(shotRemainingMs(shot, 120_000, 61_000)).toBe(60_000);
    expect(shotRemainingMs(shot, 120_000, 121_000)).toBe(0);
    expect(shotRemainingMs(shot, 120_000, 500_000)).toBe(0);
  });

  it('does not run backwards if the phone clock steps back', () => {
    expect(shotRemainingMs(shot, 120_000, 0)).toBe(120_000);
  });

  it('beeps once, when 10 seconds are left', () => {
    expect(BEEP_AT_MS).toBe(10_000);
    expect(beepDue(11_000, 10_000)).toBe(true);
    expect(beepDue(10_000, 9_000)).toBe(false);
    expect(beepDue(30_000, 29_000)).toBe(false);
    expect(beepDue(null, 5_000)).toBe(false);
    expect(beepDue(5_000, null)).toBe(false);
  });

  it('still beeps once for a phone that slept past the mark', () => {
    expect(beepDue(40_000, 0)).toBe(true);
  });
});
