import { describe, expect, it } from 'vitest';
import { newSession, reduce } from './reduce.ts';
import { racks } from './stats.ts';
import { add, decide, finish, run, table } from './testing.ts';

const status = (s: ReturnType<typeof table>, id: string) =>
  s.players.find((p) => p.id === id)?.status;

describe('starting', () => {
  it('waits for a second person', () => {
    const s = table('a');
    expect(s.phase).toBe('waiting');
    expect(s.left).toBe('a');
    expect(s.right).toBeNull();
    expect(s.number).toBe(0);
  });

  it('starts game 1 when the second person sits down, with the first name breaking', () => {
    const s = table('a', 'b');
    expect(s.phase).toBe('break');
    expect(s.number).toBe(1);
    expect(s.startedAt).toBe(2000);
    expect(s.breaker).toBe('a');
    expect(s.left).toBe('a');
    expect(s.right).toBe('b');
    expect(s.solids).toBeNull();
  });

  it('puts later people in the line in order', () => {
    const s = table('a', 'b', 'c', 'd');
    expect(s.queue).toEqual(['c', 'd']);
    expect(status(s, 'c')).toBe('waiting');
  });

  it('ignores empty names and repeated ids, trims and caps names at 20 characters', () => {
    let s = run([add('a', '   '), add('b', ' Dan '), add('b', 'again')]);
    expect(s.players).toEqual([{ id: 'b', name: 'Dan', status: 'playing' }]);
    s = run([add('x', 'abcdefghijklmnopqrstuvwxyz')]);
    expect(s.players[0]?.name).toBe('abcdefghijklmnopqrst');
  });

  it('keeps names as typed, and allows duplicates', () => {
    const s = run([add('a', 'dw'), add('b', 'DW')]);
    expect(s.players.map((p) => p.name)).toEqual(['dw', 'DW']);
  });
});

describe('suit', () => {
  it('chooses solids by half, and can be corrected until the game ends', () => {
    let s = table('a', 'b');
    s = reduce(s, { type: 'chooseSuit', solidsId: 'b' }, 5000);
    expect(s.solids).toBe('right');
    expect(s.phase).toBe('playing');
    s = reduce(s, { type: 'chooseSuit', solidsId: 'a' }, 6000);
    expect(s.solids).toBe('left');
  });

  it('ignores someone who is not on the table', () => {
    const s = table('a', 'b', 'c');
    expect(reduce(s, { type: 'chooseSuit', solidsId: 'c' }, 5000)).toBe(s);
  });

  it('does not touch the game clock', () => {
    const s = table('a', 'b');
    expect(reduce(s, { type: 'chooseSuit', solidsId: 'a' }, 9000).startedAt).toBe(s.startedAt);
  });
});

describe('finish game', () => {
  it('asks who won from the break or from play, and cancel goes back', () => {
    const s = table('a', 'b');
    const open = reduce(s, { type: 'finishOpen' }, 5000);
    expect(open.phase).toBe('choosingWinner');
    expect(reduce(open, { type: 'finishCancel' }, 6000).phase).toBe('break');
    const playing = reduce(s, { type: 'chooseSuit', solidsId: 'a' }, 5000);
    const open2 = reduce(playing, { type: 'finishOpen' }, 6000);
    expect(reduce(open2, { type: 'finishCancel' }, 7000).phase).toBe('playing');
  });

  it('cannot finish before there are two people', () => {
    const s = table('a');
    expect(reduce(s, { type: 'finishOpen' }, 5000)).toBe(s);
  });

  it('records the result, sends the loser to the back and asks the front of the line', () => {
    const s = run(finish('a'), table('a', 'b', 'c', 'd'));
    expect(s.results).toEqual([
      { number: 1, winnerId: 'a', loserId: 'b', durationMs: 9000, winnerLeft: false },
    ]);
    expect(s.queue).toEqual(['c', 'd', 'b']);
    expect(s.right).toBeNull();
    expect(s.left).toBe('a');
    expect(s.phase).toBe('choosingNext');
    expect(s.asking).toBe('c');
  });

  it('removes the loser instead when they are not back in line', () => {
    const s = run(finish('a', false), table('a', 'b', 'c'));
    expect(s.queue).toEqual(['c']);
    expect(status(s, 'b')).toBe('gone');
  });

  it('works when the left player wins and when the right player wins', () => {
    const l = run(finish('a'), table('a', 'b', 'c'));
    expect(l.left).toBe('a');
    const r = run(finish('b'), table('a', 'b', 'c'));
    expect(r.right).toBe('b');
    expect(r.left).toBeNull();
  });

  it('ignores a winner who is not playing', () => {
    const open = run([{ type: 'finishOpen' }], table('a', 'b', 'c'));
    expect(reduce(open, { type: 'finishWinner', winnerId: 'c', loserBack: true }, 9000)).toBe(open);
  });
});

describe('the walk down the line', () => {
  it('Up: plays now on the vacated half, and the winner breaks game 2', () => {
    const s = run([...finish('a'), decide('c', 'up')], table('a', 'b', 'c', 'd'));
    expect(s.left).toBe('a');
    expect(s.right).toBe('c');
    expect(s.queue).toEqual(['d', 'b']);
    expect(s.phase).toBe('break');
    expect(s.number).toBe(2);
    expect(s.breaker).toBe('a');
    expect(s.solids).toBeNull();
    expect(status(s, 'c')).toBe('playing');
  });

  it('Up on the left half when the left player lost', () => {
    const s = run([...finish('b'), decide('c', 'up')], table('a', 'b', 'c'));
    expect(s.left).toBe('c');
    expect(s.right).toBe('b');
    expect(s.breaker).toBe('b');
  });

  it('Circle: keeps their place, marked circled, and the next person is asked', () => {
    const s = run([...finish('a'), decide('c', 'circle')], table('a', 'b', 'c', 'd'));
    expect(s.queue).toEqual(['c', 'd', 'b']);
    expect(status(s, 'c')).toBe('circled');
    expect(s.asking).toBe('d');
    const up = reduce(s, decide('d', 'up'), 9000);
    expect(up.right).toBe('d');
    expect(up.queue).toEqual(['c', 'b']);
  });

  it('Left: removed, and the next person is asked', () => {
    const s = run([...finish('a'), decide('c', 'left')], table('a', 'b', 'c', 'd'));
    expect(s.queue).toEqual(['d', 'b']);
    expect(status(s, 'c')).toBe('gone');
    expect(s.asking).toBe('d');
  });

  it('asks a circled person again, like anyone else, at the next finish', () => {
    const s = run(
      [...finish('a'), decide('c', 'circle'), decide('d', 'up'), ...finish('a')],
      table('a', 'b', 'c', 'd'),
    );
    // d lost and went to the back; c is circled and first in line, and is asked first.
    expect(s.queue).toEqual(['c', 'b', 'd']);
    expect(s.asking).toBe('c');
    expect(status(s, 'c')).toBe('circled');
  });

  it('only the person being asked can answer', () => {
    const s = run(finish('a'), table('a', 'b', 'c', 'd'));
    expect(reduce(s, decide('d', 'up'), 9000)).toBe(s);
  });

  it('waits for a player when everyone circles or leaves', () => {
    const s = run(
      [...finish('a'), decide('c', 'circle'), decide('b', 'left')],
      table('a', 'b', 'c'),
    );
    expect(s.phase).toBe('waiting');
    expect(s.asking).toBeNull();
    expect(s.queue).toEqual(['c']);
  });

  it('plays the loser again when nobody else is waiting', () => {
    const s = run(finish('a'), table('a', 'b'));
    expect(s.phase).toBe('break');
    expect(s.number).toBe(2);
    expect(s.left).toBe('a');
    expect(s.right).toBe('b');
    expect(s.queue).toEqual([]);
  });

  it('waits for a player when nobody is left at all', () => {
    const s = run(finish('a', false), table('a', 'b'));
    expect(s.phase).toBe('waiting');
    expect(s.left).toBe('a');
    expect(s.right).toBeNull();
  });

  it('starts a new person at once when added while waiting with an empty line', () => {
    const s = run([...finish('a', false), add('z')], table('a', 'b'));
    expect(s.phase).toBe('break');
    expect(s.right).toBe('z');
    expect(s.number).toBe(2);
  });

  it('asks the line from the front when someone is added while waiting', () => {
    let s = run(
      [...finish('a'), decide('c', 'circle'), decide('b', 'circle'), add('z')],
      table('a', 'b', 'c'),
    );
    expect(s.phase).toBe('choosingNext');
    expect(s.asking).toBe('c');
    s = reduce(s, decide('c', 'left'), 9000);
    expect(s.asking).toBe('b');
  });
});

describe('a circled person returns', () => {
  it('clears the marker without touching the game in progress', () => {
    const asked = run(
      [...finish('a'), decide('c', 'circle'), decide('d', 'up')],
      table('a', 'b', 'c', 'd'),
    );
    const s = reduce(asked, { type: 'returnFromCircle', id: 'c' }, 9000);
    expect(status(s, 'c')).toBe('waiting');
    expect(s.queue).toEqual(['c', 'b']);
    expect(s.phase).toBe('break');
    expect(s.number).toBe(2);
  });

  it('is asked at once when the line had run dry', () => {
    const dry = run(
      [...finish('a'), decide('c', 'circle'), decide('b', 'left')],
      table('a', 'b', 'c'),
    );
    const s = reduce(dry, { type: 'returnFromCircle', id: 'c' }, 9000);
    expect(s.phase).toBe('choosingNext');
    expect(s.asking).toBe('c');
  });
});

describe('editing and removing', () => {
  it('edits a name, keeping its place', () => {
    const s = reduce(table('a', 'b', 'c'), { type: 'editPlayer', id: 'c', name: ' Cy ' }, 9000);
    expect(s.players.find((p) => p.id === 'c')?.name).toBe('Cy');
    expect(s.queue).toEqual(['c']);
  });

  it('refuses an empty name', () => {
    const s = table('a', 'b');
    expect(reduce(s, { type: 'editPlayer', id: 'a', name: '  ' }, 9000)).toBe(s);
  });

  it('removes someone from the line, but not someone on the table', () => {
    const s = table('a', 'b', 'c', 'd');
    const removed = reduce(s, { type: 'removePlayer', id: 'c' }, 9000);
    expect(removed.queue).toEqual(['d']);
    expect(status(removed, 'c')).toBe('gone');
    expect(reduce(s, { type: 'removePlayer', id: 'a' }, 9000)).toBe(s);
  });

  it('lets someone come off the sign-up list before the first game', () => {
    const s = reduce(table('a'), { type: 'removePlayer', id: 'a' }, 9000);
    expect(s.left).toBeNull();
    expect(status(s, 'a')).toBe('gone');
    const next = run([add('z')], s);
    expect(next.left).toBe('z');
  });

  it('moves the walk on when the person being asked is removed', () => {
    const s = run([...finish('a'), { type: 'removePlayer', id: 'c' }], table('a', 'b', 'c', 'd'));
    expect(s.asking).toBe('d');
  });
});

describe('purity', () => {
  it('does not change its input', () => {
    const s = table('a', 'b', 'c');
    const copy = JSON.parse(JSON.stringify(s)) as typeof s;
    reduce(s, { type: 'finishOpen' }, 5000);
    expect(s).toEqual(copy);
    expect(newSession()).toEqual(newSession());
  });
});

describe('winner leaves', () => {
  const leave = (winnerId: string) => [
    { type: 'finishOpen' } as const,
    { type: 'finishWinner', winnerId, loserBack: true, winnerLeaves: true } as const,
  ];

  it('counts the win, removes the winner, and the loser stays on and breaks', () => {
    const s = run(leave('a'), table('a', 'b', 'c'));
    expect(s.results[0]).toMatchObject({ winnerId: 'a', loserId: 'b', winnerLeft: true });
    expect(status(s, 'a')).toBe('gone');
    expect(s.left).toBeNull();
    expect(s.right).toBe('b');
    expect(s.breaker).toBe('b');
    expect(s.queue).toEqual(['c']);
    expect(s.asking).toBe('c');
    expect(s.phase).toBe('choosingNext');
  });

  it('fills the empty half from the line, with the stayer breaking', () => {
    const s = run([...leave('b'), decide('c', 'up')], table('a', 'b', 'c', 'd'));
    expect(s.left).toBe('a');
    expect(s.right).toBe('c');
    expect(s.breaker).toBe('a');
    expect(s.number).toBe(2);
    expect(s.queue).toEqual(['d']);
  });

  it('does not put the loser in the line, whatever the other box says', () => {
    const s = run(leave('a'), table('a', 'b', 'c'));
    expect(s.queue).not.toContain('b');
  });

  it('waits when nobody is in line, and the next person added is up at once', () => {
    const waiting = run(leave('a'), table('a', 'b'));
    expect(waiting.phase).toBe('waiting');
    expect(waiting.right).toBe('b');
    const s = run([add('z')], waiting);
    expect(s.left).toBe('z');
    expect(s.breaker).toBe('b');
    expect(s.phase).toBe('break');
  });

  it('keeps the win in racks and streaks', () => {
    const s = run(leave('a'), table('a', 'b', 'c'));
    expect(racks(s, 'a')).toBe(1);
  });
});

describe('undo', () => {
  it('does nothing when there is nothing to undo', () => {
    const s = table('a', 'b', 'c');
    expect(reduce(s, { type: 'undo' }, 9000)).toBe(s);
  });

  it('puts the table back as it was before Finish game, including the break and the clock', () => {
    const before = run([{ type: 'chooseSuit', solidsId: 'a' }], table('a', 'b', 'c', 'd'));
    const s = run([...finish('b'), decide('c', 'up'), { type: 'undo' }], before);
    expect(s).toEqual({ ...before, previous: null });
    expect(s.startedAt).toBe(before.startedAt);
  });

  it('undoes a game where the winner left', () => {
    const before = table('a', 'b', 'c');
    const s = run(
      [
        { type: 'finishOpen' },
        { type: 'finishWinner', winnerId: 'a', loserBack: true, winnerLeaves: true },
        { type: 'undo' },
      ],
      before,
    );
    expect(s).toEqual({ ...before, previous: null });
  });

  it('is one level: a second undo does nothing', () => {
    const once = run([...finish('a'), { type: 'undo' }], table('a', 'b', 'c'));
    expect(reduce(once, { type: 'undo' }, 9000)).toBe(once);
  });

  it('can be pressed while the line is waiting for a player', () => {
    const before = table('a', 'b');
    const dry = run(finish('a', false), before);
    expect(dry.phase).toBe('waiting');
    expect(run([{ type: 'undo' }], dry)).toEqual({ ...before, previous: null });
  });

  it('keeps a name added after the finish, at the back of the line', () => {
    const before = table('a', 'b', 'c');
    const s = run([...finish('a'), add('z'), { type: 'undo' }], before);
    expect(s.queue).toEqual(['c', 'z']);
    expect(status(s, 'z')).toBe('waiting');
    expect(s.left).toBe('a');
    expect(s.right).toBe('b');
  });

  it('keeps a rename made after the finish', () => {
    const before = table('a', 'b', 'c');
    const s = run(
      [...finish('a'), { type: 'editPlayer', id: 'c', name: 'Cy' }, { type: 'undo' }],
      before,
    );
    expect(s.players.find((p) => p.id === 'c')?.name).toBe('Cy');
  });

  it('does not bring back someone added and removed since', () => {
    const before = table('a', 'b', 'c');
    const s = run(
      [...finish('a'), add('z'), { type: 'removePlayer', id: 'z' }, { type: 'undo' }],
      before,
    );
    expect(s.queue).toEqual(['c']);
    expect(status(s, 'z')).toBe('gone');
  });
});
