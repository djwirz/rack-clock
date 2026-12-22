import { describe, expect, it } from 'vitest';
import { elapsedMs, formatElapsed } from './clock.ts';

describe('formatElapsed', () => {
  it('shows minutes and seconds', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(59_999)).toBe('0:59');
    expect(formatElapsed(61_000)).toBe('1:01');
    expect(formatElapsed(12 * 60_000 + 41_000)).toBe('12:41');
  });
  it('adds hours past an hour', () => {
    expect(formatElapsed(3_600_000)).toBe('1:00:00');
    expect(formatElapsed(3_725_000)).toBe('1:02:05');
  });
  it('is never negative', () => {
    expect(formatElapsed(-5000)).toBe('0:00');
  });
});

describe('elapsedMs', () => {
  it('is derived from the start time, so a sleeping phone loses nothing', () => {
    expect(elapsedMs(1000, 61_000)).toBe(60_000);
    expect(elapsedMs(null, 61_000)).toBe(0);
    expect(elapsedMs(5000, 1000)).toBe(0);
  });
});
