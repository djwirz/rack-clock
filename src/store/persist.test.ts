import { describe, expect, it } from 'vitest';
import { newSession } from '../core/reduce.ts';
import { decide, finish, run, table } from '../core/testing.ts';
import { STORAGE_KEY, clear, load, parseSession, save } from './persist.ts';
import type { KeyValueStore } from './persist.ts';

function fakeStore(initial?: string): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(STORAGE_KEY, initial);
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

const states = {
  empty: newSession(),
  oneWaiting: table('a'),
  onTable: table('a', 'b', 'c'),
  choosingWinner: run([{ type: 'finishOpen' }], table('a', 'b', 'c')),
  choosingNext: run(finish('a'), table('a', 'b', 'c', 'd')),
  circled: run([...finish('a'), decide('c', 'circle')], table('a', 'b', 'c', 'd')),
  dry: run([...finish('a', false)], table('a', 'b')),
  undoable: run([...finish('a'), decide('c', 'up')], table('a', 'b', 'c', 'd')),
  ringRunning: run(
    [
      { type: 'chooseSuit', solidsId: 'a' },
      { type: 'shotTap', side: 'right' },
    ],
    table('a', 'b', 'c'),
  ),
  winnerLeft: run(
    [
      { type: 'finishOpen' },
      { type: 'finishWinner', winnerId: 'a', loserBack: true, winnerLeaves: true },
    ],
    table('a', 'b', 'c'),
  ),
};

describe('save and load', () => {
  for (const [name, state] of Object.entries(states)) {
    it(`round-trips: ${name}`, () => {
      const store = fakeStore();
      save(store, state);
      expect(load(store)).toEqual(state);
    });
  }

  it('starts a new session when nothing is saved', () => {
    expect(load(fakeStore())).toEqual(newSession());
  });

  it('starts a new session from corrupt JSON', () => {
    expect(load(fakeStore('{nope'))).toEqual(newSession());
    expect(load(fakeStore('null'))).toEqual(newSession());
  });

  it('starts a new session from another version', () => {
    const other = JSON.stringify({ ...states.onTable, v: 2 });
    expect(load(fakeStore(other))).toEqual(newSession());
  });

  it('survives a store that throws', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('no');
      },
    };
    expect(() => {
      save(broken, states.onTable);
    }).not.toThrow();
    expect(load(broken)).toEqual(newSession());
    expect(() => {
      clear(broken);
    }).not.toThrow();
  });

  it('clears', () => {
    const store = fakeStore();
    save(store, states.onTable);
    clear(store);
    expect(load(store)).toEqual(newSession());
  });
});

describe('parseSession rejects inconsistent data', () => {
  const base = JSON.parse(JSON.stringify(states.choosingNext)) as Record<string, unknown>;
  const cases: Record<string, (s: Record<string, unknown>) => void> = {
    'missing field': (s) => {
      delete s.queue;
    },
    'unknown id in the queue': (s) => {
      s.queue = ['c', 'ghost'];
    },
    'queue holds someone on the table': (s) => {
      s.queue = ['a', 'c', 'd', 'b'];
    },
    'someone waiting is not in the queue': (s) => {
      s.queue = ['c'];
    },
    'duplicate in the queue': (s) => {
      s.queue = ['c', 'c', 'b'];
    },
    'asking someone not in line': (s) => {
      s.asking = 'a';
    },
    'bad phase': (s) => {
      s.phase = 'dancing';
    },
    'a game with an empty half': (s) => {
      s.phase = 'playing';
    },
    'bad name length': (s) =>
      void (s.players = [{ id: 'a', name: 'x'.repeat(21), status: 'playing' }]),
    'bad solids': (s) => {
      s.solids = 'middle';
    },
    'result with an unknown person': (s) => {
      s.results = [{ number: 1, winnerId: 'a', loserId: 'ghost', durationMs: 1 }];
    },
  };
  for (const [name, mutate] of Object.entries(cases)) {
    it(name, () => {
      const copy = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
      mutate(copy);
      expect(parseSession(copy)).toBeNull();
    });
  }
});

describe('a running ring', () => {
  const ring = () => JSON.parse(JSON.stringify(states.ringRunning)) as Record<string, unknown>;

  it('is kept', () => {
    expect(states.ringRunning.shot).not.toBeNull();
    expect(parseSession(ring())?.shot).toEqual(states.ringRunning.shot);
  });

  it('is absent in a save from before the shot clock', () => {
    const old = ring();
    delete old.shot;
    expect(parseSession(old)?.shot).toBeNull();
  });

  it('is refused when it makes no sense', () => {
    const cases: Record<string, (s: Record<string, unknown>) => void> = {
      'bad side': (s) => {
        s.shot = { side: 'middle', startedAt: 5 };
      },
      'bad time': (s) => {
        s.shot = { side: 'left', startedAt: 'now' };
      },
      'outside play': (s) => {
        s.phase = 'break';
      },
      'on an empty half': (s) => {
        s.right = null;
      },
    };
    for (const mutate of Object.values(cases)) {
      const copy = ring();
      mutate(copy);
      expect(parseSession(copy)).toBeNull();
    }
  });
});

describe('older and nested saves', () => {
  it('loads a save from before undo existed, with no previous and no winnerLeft', () => {
    const old = JSON.parse(JSON.stringify(states.undoable)) as Record<string, unknown>;
    delete old.previous;
    for (const r of old.results as Record<string, unknown>[]) delete r.winnerLeft;
    const parsed = parseSession(old);
    expect(parsed?.previous).toBeNull();
    expect(parsed?.results[0]?.winnerLeft).toBe(false);
  });

  it('keeps a snapshot, and rejects one that holds another snapshot', () => {
    expect(parseSession(JSON.parse(JSON.stringify(states.undoable)))?.previous).not.toBeNull();
    const nested = JSON.parse(JSON.stringify(states.undoable)) as {
      previous: Record<string, unknown>;
    };
    nested.previous.previous = JSON.parse(JSON.stringify(states.onTable));
    expect(parseSession(nested)).toBeNull();
  });

  it('rejects a broken snapshot and a non-boolean winnerLeft', () => {
    const bad = JSON.parse(JSON.stringify(states.undoable)) as {
      previous: Record<string, unknown>;
    };
    bad.previous.phase = 'dancing';
    expect(parseSession(bad)).toBeNull();
    const bad2 = JSON.parse(JSON.stringify(states.undoable)) as {
      results: Record<string, unknown>[];
    };
    if (bad2.results[0] !== undefined) bad2.results[0].winnerLeft = 'yes';
    expect(parseSession(bad2)).toBeNull();
  });
});
