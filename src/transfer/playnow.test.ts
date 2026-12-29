import { describe, expect, it } from 'vitest';
import { newMatch, scoreRack, undoRack } from '../core/match.ts';
import type { MatchSession } from '../core/match.ts';
import { parseMatch } from '../store/matches.ts';
import {
  encodeResult,
  loadFromHash,
  localId,
  parseLoad,
  resultLink,
  returnAllowed,
} from './playnow.ts';

const ORIGIN = 'https://rack-tournaments.pages.dev';
const RETURN = `${ORIGIN}/#/t/t1/match/R1M1`;
const ORIGINS = [ORIGIN];
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

function code(value: unknown): string {
  const bytes = new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
const payload = (over: Record<string, unknown> = {}) => ({
  v: 1,
  match: 'R1M1',
  players: [
    { id: A, name: 'Ann' },
    { id: B, name: 'Di' },
  ],
  raceTo: 3,
  breakRule: 'alternate',
  returnTo: RETURN,
  ...over,
});
const load = (over: Record<string, unknown> = {}) => parseLoad(code(payload(over)), ORIGINS);
const error = (r: ReturnType<typeof load>) => (r.ok ? 'ok' : r.error);

function started(raceTo = 3): MatchSession {
  const r = load({ raceTo });
  if (!r.ok) throw new Error('setup');
  const m = newMatch(r.match, 1);
  if (m === null) throw new Error('match');
  return m;
}
const ids = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('parseLoad', () => {
  it('reads a valid payload into a match', () => {
    const r = load();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.match.players).toEqual([
      { id: A, name: 'Ann' },
      { id: B, name: 'Di' },
    ]);
    expect(r.match.raceTo).toBe(3);
    expect(r.match.breakRule).toBe('alternate');
    expect(r.match.firstBreaker).toBe(0);
    expect(r.match.handBack).toEqual({ key: 'R1M1', returnTo: RETURN });
    expect(r.match.id).toBe(localId(RETURN, 'R1M1'));
  });

  it('needs no break rule, and ignores fields it does not know', () => {
    const rest: Record<string, unknown> = payload();
    delete rest.breakRule;
    const r = parseLoad(code({ ...rest, firstBreaker: A, extra: { x: 1 } }), ORIGINS);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.match.breakRule).toBeUndefined();
  });

  it('gives the same match from the same code, a different one for another key', () => {
    expect(load()).toEqual(load());
    const [a, b] = [load(), load({ match: 'R1M2' })];
    expect(a.ok && b.ok && a.match.id !== b.match.id).toBe(true);
  });

  it('refuses a newer or a missing version', () => {
    expect(error(load({ v: 2 }))).toBe('newer');
    expect(error(load({ v: 99 }))).toBe('newer');
    expect(error(load({ v: 0 }))).toBe('bad');
    expect(error(load({ v: '1' }))).toBe('bad');
    const rest: Record<string, unknown> = payload();
    delete rest.v;
    expect(error(parseLoad(code(rest), ORIGINS))).toBe('bad');
  });

  it('refuses text that is not a code, not JSON, truncated, or too large', () => {
    for (const c of ['', 'not base64!', '%%%', code('hello'), code('[1,2]'), code('null')]) {
      expect(parseLoad(c, ORIGINS)).toEqual({ ok: false, error: 'bad' });
    }
    const whole = code(payload());
    expect(parseLoad(whole.slice(0, whole.length - 9), ORIGINS).ok).toBe(false);
    expect(parseLoad(whole.replace(/.$/, '='), ORIGINS).ok).toBe(false);
    expect(parseLoad(code(payload({ match: 'x'.repeat(5000) })), ORIGINS).ok).toBe(false);
  });

  it('refuses bytes that are not UTF-8', () => {
    expect(parseLoad('_w', ORIGINS).ok).toBe(false);
  });

  it('refuses a tampered payload', () => {
    const whole = code(payload());
    const flipped = whole.slice(0, 20) + (whole[20] === 'A' ? 'B' : 'A') + whole.slice(21);
    const r = parseLoad(flipped, ORIGINS);
    if (r.ok) expect(r.match.handBack?.returnTo).toBe(RETURN); // a flip that still parses stays checked
    expect(error(load({ players: [{ id: A, name: 'Ann' }] }))).toBe('bad');
    expect(
      error(
        load({
          players: [
            { id: A, name: 'Ann' },
            { id: A, name: 'Di' },
          ],
        }),
      ),
    ).toBe('bad');
    expect(error(load({ players: [{ id: A, name: 'Ann' }, { id: B }] }))).toBe('bad');
    expect(error(load({ match: '' }))).toBe('bad');
    expect(error(load({ match: 5 }))).toBe('bad');
  });

  it('checks the race length and the rule', () => {
    for (const raceTo of [0, 100, 2.5, '3', null, -1]) expect(error(load({ raceTo }))).toBe('bad');
    for (const raceTo of [1, 99]) expect(error(load({ raceTo }))).toBe('ok');
    expect(error(load({ breakRule: 'whoever' }))).toBe('bad');
    for (const breakRule of ['alternate', 'winnerBreaks', 'loserBreaks', 'none']) {
      expect(error(load({ breakRule }))).toBe('ok');
    }
  });

  it('cleans names with the one rule and refuses one it would empty', () => {
    const r = load({
      players: [
        { id: A, name: '  A\u202Enn\u200B  ' },
        { id: B, name: 'Di 🎱🎱🎱 '.repeat(8) },
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.match.players[0].name).toBe('Ann');
    expect([...new Intl.Segmenter().segment(r.match.players[1].name)].length).toBeLessThanOrEqual(
      20,
    );
    expect(
      error(
        load({
          players: [
            { id: A, name: '\u200B\u202E' },
            { id: B, name: 'Di' },
          ],
        }),
      ),
    ).toBe('bad');
  });

  it('keeps names as text: markup stays markup', () => {
    const r = load({
      players: [
        { id: A, name: '<b onx=1>' },
        { id: B, name: 'Di' },
      ],
    });
    expect(r.ok && r.match.players[0].name).toBe('<b onx=1>');
  });

  it('refuses a return address that is not on the list', () => {
    for (const returnTo of [
      'https://evil.example/#/t/t1/match/R1M1',
      'http://rack-tournaments.pages.dev/#/t/t1/match/R1M1',
      `https://user:pw@rack-tournaments.pages.dev/#/t/t1`,
      'https://rack-tournaments.pages.dev.evil.example/#/x',
      `${ORIGIN}/other/#/t/t1`,
      `${ORIGIN}/`,
      `${ORIGIN}/?x=1#/t/t1`,
      'javascript:alert(1)',
      'rack-tournaments.pages.dev',
      `${ORIGIN}/#/${'a'.repeat(400)}`,
    ]) {
      expect(error(load({ returnTo })), returnTo).toBe('origin');
    }
    expect(error(load({ returnTo: 5 }))).toBe('bad');
    expect(returnAllowed(RETURN, ORIGINS)).toBe(true);
    expect(returnAllowed(RETURN, ['https://other.example'])).toBe(false);
  });
});

describe('the fragment', () => {
  it('finds pm and nothing else', () => {
    expect(loadFromHash('#pm=abc')).toBe('abc');
    expect(loadFromHash('#s=abc')).toBeNull();
    expect(loadFromHash('')).toBeNull();
    expect(loadFromHash('#pm=')).toBeNull();
  });
});

describe('the result', () => {
  const decode = (c: string): unknown => {
    const b64 = c.replaceAll('-', '+').replaceAll('_', '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
  };

  it('has the racks, the sender key and nothing about people', () => {
    let m = started(3);
    m = scoreRack(m, A, ids(1), 2);
    m = scoreRack(m, B, ids(2), 3);
    const c = encodeResult(m);
    expect(c).not.toBeNull();
    expect(decode(c ?? '')).toEqual({
      v: 1,
      match: 'R1M1',
      racks: [
        { id: ids(1), rack: 1, winner: A },
        { id: ids(2), rack: 2, winner: B },
      ],
    });
    expect(encodeResult(m)).toBe(c);
  });

  it('after an undo sends fewer racks, with the same ids for the rest', () => {
    let m = started(3);
    m = scoreRack(m, A, ids(1), 2);
    const one = encodeResult(m);
    m = scoreRack(m, A, ids(2), 3);
    m = undoRack(m);
    expect(encodeResult(m)).toBe(one);
  });

  it('can reopen a finished match with undo before it is sent', () => {
    let m = started(1);
    m = scoreRack(m, A, ids(1), 2);
    const done = decode(encodeResult(m) ?? '') as { racks: unknown[] };
    expect(done.racks).toHaveLength(1);
    expect((decode(encodeResult(undoRack(m)) ?? '') as { racks: unknown[] }).racks).toHaveLength(0);
  });

  it('a match typed in on the phone has nothing to send', () => {
    const m = newMatch(
      {
        id: 'q',
        players: [
          { id: 'a', name: 'A' },
          { id: 'b', name: 'B' },
        ],
        raceTo: 3,
        firstBreaker: 0,
      },
      1,
    );
    expect(m && encodeResult(m)).toBeNull();
  });

  it('a race to 99 stays well under the size the app reads', () => {
    let m = started(99);
    for (let i = 1; i <= 197; i++) m = scoreRack(m, i % 2 === 0 ? A : B, ids(i), i);
    const c = encodeResult(m) ?? '';
    expect(c.length).toBeGreaterThan(1000);
    expect(c.length).toBeLessThan(32_000);
  });

  it('makes the return link from the address and the code', () => {
    expect(resultLink({ key: 'R1M1', returnTo: RETURN }, 'abc')).toBe(`${RETURN}/r/abc`);
  });
});

describe('saved match with a hand-back', () => {
  it('survives a save and a load; a bad one is dropped; an old one is unchanged', () => {
    const m = scoreRack(started(3), A, ids(1), 2);
    const back = parseMatch(JSON.parse(JSON.stringify(m)));
    expect(back).toEqual(m);
    expect(back?.previous?.handBack).toEqual(m.handBack);
    expect(parseMatch({ ...JSON.parse(JSON.stringify(m)), handBack: { key: 1 } })).toBeNull();
    const plain = JSON.parse(JSON.stringify(m)) as Record<string, unknown>;
    delete plain.handBack;
    expect(parseMatch(plain)?.handBack).toBeUndefined();
  });
});
