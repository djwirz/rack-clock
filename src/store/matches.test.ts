import { describe, expect, it } from 'vitest';
import { newMatch, scoreRack } from '../core/match.ts';
import type { MatchSession } from '../core/match.ts';
import { newSession } from '../core/reduce.ts';
import { table } from '../core/testing.ts';
import { STORAGE_KEY, load as loadCasual, save as saveCasual } from './persist.ts';
import type { KeyValueStore } from './persist.ts';
import {
  INDEX_KEY,
  deleteMatch,
  getActive,
  setActive,
  listMatches,
  loadMatch,
  matchKey,
  parseMatch,
  saveMatch,
} from './matches.ts';

function fakeStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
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

function make(id = 'm1', raceTo = 3): MatchSession {
  const m = newMatch(
    {
      id,
      players: [
        { id: `${id}a`, name: 'DJW' },
        { id: `${id}b`, name: 'RK' },
      ],
      raceTo,
      breakRule: 'alternate',
      firstBreaker: 1,
    },
    1000,
  );
  if (m === null) throw new Error('no match');
  return m;
}

const played = (m: MatchSession) =>
  scoreRack(scoreRack(m, `${m.id}a`, 'e1', 2000), `${m.id}b`, 'e2', 3000);

describe('saving and loading a match', () => {
  it('round-trips a match with racks and an undo level', () => {
    const store = fakeStore();
    const m = played(make());
    saveMatch(store, m);
    expect(loadMatch(store, 'm1')).toEqual(m);
  });

  it('lists matches, newest saved first, and updates without duplicating', () => {
    const store = fakeStore();
    saveMatch(store, make('m1'));
    saveMatch(store, make('m2'));
    saveMatch(store, played(make('m1')));
    expect(listMatches(store).map((m) => m.id)).toEqual(['m1', 'm2']);
  });

  it('deletes one match and leaves the others', () => {
    const store = fakeStore();
    saveMatch(store, make('m1'));
    saveMatch(store, make('m2'));
    deleteMatch(store, 'm1');
    expect(listMatches(store).map((m) => m.id)).toEqual(['m2']);
    expect(store.getItem(matchKey('m1'))).toBeNull();
  });

  it('drops a match that is missing, broken or inconsistent', () => {
    const store = fakeStore();
    saveMatch(store, make('m1'));
    store.setItem(matchKey('m1'), '{nope');
    expect(loadMatch(store, 'm1')).toBeNull();
    expect(listMatches(store)).toEqual([]);
    expect(loadMatch(store, 'never')).toBeNull();
  });

  it('survives a garbled index', () => {
    const store = fakeStore();
    store.setItem(INDEX_KEY, '{"x":1}');
    expect(listMatches(store)).toEqual([]);
    store.setItem(INDEX_KEY, 'not json');
    expect(listMatches(store)).toEqual([]);
  });
});

describe('parseMatch refuses', () => {
  const good = JSON.parse(JSON.stringify(played(make()))) as Record<string, unknown>;
  const edit = (f: (x: Record<string, unknown>) => void) => {
    const x = JSON.parse(JSON.stringify(good)) as Record<string, unknown>;
    f(x);
    return parseMatch(x);
  };

  it('accepts the good one', () => {
    expect(parseMatch(good)).not.toBeNull();
  });
  it('a first breaker who is not in the match', () => {
    expect(edit((x) => (x.firstBreaker = 'zzz'))).toBeNull();
  });
  it('a bad contract setup', () => {
    expect(edit((x) => ((x.setup as Record<string, unknown>).raceTo = 0))).toBeNull();
  });
  it('an id that differs from the setup id', () => {
    expect(edit((x) => (x.id = 'other'))).toBeNull();
  });
  it('events the contract rejects', () => {
    expect(
      edit((x) => {
        const e = x.events as Record<string, unknown>[];
        x.events = [...e, { ...e[0], id: 'dup', rack: 1, winner: 'm1b' }];
      }),
    ).toBeNull();
  });
  it('a malformed event', () => {
    expect(edit((x) => (x.events = [{ nope: true }]))).toBeNull();
  });
  it('an undo level inside an undo level', () => {
    expect(edit((x) => ((x.previous as Record<string, unknown>).previous = good))).toBeNull();
  });
  it('a name that cleanName would change', () => {
    expect(
      edit((x) => {
        const s = x.setup as { players: { name: string }[] };
        (s.players[0] as { name: string }).name = '  DJW';
      }),
    ).toBeNull();
  });
  it('things that are not objects', () => {
    for (const v of [null, 3, 'x', [], { v: 2 }]) expect(parseMatch(v)).toBeNull();
  });
});

describe('the open match', () => {
  it('is remembered, and cleared when that match is deleted', () => {
    const store = fakeStore();
    expect(getActive(store)).toBeNull();
    saveMatch(store, make('m1'));
    setActive(store, 'm1');
    expect(getActive(store)).toBe('m1');
    deleteMatch(store, 'm2');
    expect(getActive(store)).toBe('m1');
    deleteMatch(store, 'm1');
    expect(getActive(store)).toBeNull();
  });
});

describe('the casual session is untouched', () => {
  it('saving and deleting matches never touches its key', () => {
    const store = fakeStore();
    const casual = table('a', 'b', 'c');
    saveCasual(store, casual);
    const before = store.getItem(STORAGE_KEY);
    saveMatch(store, make('m1'));
    saveMatch(store, played(make('m1')));
    deleteMatch(store, 'm1');
    expect(store.getItem(STORAGE_KEY)).toBe(before);
    expect(loadCasual(store)).toEqual(casual);
    expect(newSession()).toBeDefined();
  });
});
