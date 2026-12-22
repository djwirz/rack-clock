import { describe, expect, it } from 'vitest';
import { headToHead, racks, recentNames, streak } from './stats.ts';
import { add, decide, finish, run, table } from './testing.ts';

describe("tonight's numbers", () => {
  // a beats b, a beats c (c comes up), c beats a (a goes to the back), b? see below
  const games = run(
    [
      ...finish('a'), // a beats b; c is up
      decide('c', 'up'),
      ...finish('a'), // a beats c; b is up
      decide('b', 'up'),
      ...finish('b'), // b beats a
    ],
    table('a', 'b', 'c'),
  );

  it('counts racks per person', () => {
    expect(racks(games, 'a')).toBe(2);
    expect(racks(games, 'b')).toBe(1);
    expect(racks(games, 'c')).toBe(0);
  });

  it('counts head-to-head between two people', () => {
    expect(headToHead(games, 'a', 'b')).toEqual({ a: 1, b: 1 });
    expect(headToHead(games, 'a', 'c')).toEqual({ a: 1, b: 0 });
    expect(headToHead(games, 'b', 'a')).toEqual({ a: 1, b: 1 });
  });

  it("counts the win streak at the end of a person's own games", () => {
    expect(streak(games, 'a')).toBe(0);
    expect(streak(games, 'b')).toBe(1);
    const two = run([...finish('a'), decide('c', 'up'), ...finish('a')], table('a', 'b', 'c'));
    expect(streak(two, 'a')).toBe(2);
    expect(streak(two, 'c')).toBe(0);
  });

  it('does not count games someone sat out', () => {
    const s = run(
      [...finish('a'), decide('c', 'up'), ...finish('c'), decide('b', 'up')],
      table('a', 'b', 'c'),
    );
    expect(streak(s, 'c')).toBe(1);
  });
});

describe('recent names', () => {
  it('lists people who are off the list, most recent first, without repeats', () => {
    const s = run(
      [
        ...finish('a', false), // b leaves
        decide('c', 'left'),
        add('z', 'Zed'),
      ],
      table('a', 'b', 'c', 'd'),
    );
    expect(recentNames(s)).toEqual(['C', 'B']);
  });

  it('does not offer a name that is already on the table or in the line', () => {
    const s = run([...finish('a', false), add('b2', 'B')], table('a', 'b', 'c'));
    expect(recentNames(s)).toEqual([]);
  });
});
