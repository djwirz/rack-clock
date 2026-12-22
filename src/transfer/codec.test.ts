import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { cleanName } from '../core/names.ts';
import { elapsedMs } from '../core/clock.ts';
import { newSession, reduce } from '../core/reduce.ts';
import { add, finish, run, table } from '../core/testing.ts';
import type { SessionState } from '../core/types.ts';
import {
  MAX_PAYLOAD_CHARS,
  decodeSession,
  encodeSession,
  payloadFromHash,
  sessionLink,
} from './codec.ts';

const NOW = 50_000;

/** A mid-game session with a result, a circled person and an undo snapshot. */
function busy(): SessionState {
  let s = run([...[1, 2, 3, 4, 5].map((n) => add(`p${String(n)}`, `P${String(n)}`))]);
  s = run([{ type: 'chooseSuit', solidsId: 'p1' }, ...finish('p1')], s);
  s = run([{ type: 'decide', playerId: 'p3', choice: 'circle' }], s);
  return s;
}

async function roundTrip(
  s: SessionState,
  sentAt = NOW,
  openedAt = NOW,
): Promise<SessionState | null> {
  return decodeSession(await encodeSession(s, sentAt), openedAt);
}

describe('session link codec', () => {
  it('carries a session to the other phone', async () => {
    const s = busy();
    const got = await roundTrip(s);
    expect(got).not.toBeNull();
    expect(got).toEqual({ ...s, startedAt: got?.startedAt, previous: null });
  });

  it('carries a new, empty session', async () => {
    const s = newSession();
    expect(await roundTrip(s)).toEqual(s);
  });

  it('does not send the undo snapshot', async () => {
    const s = busy();
    expect(s.previous).not.toBeNull();
    expect((await roundTrip(s))?.previous).toBeNull();
  });

  it('keeps the game clock reading on a phone whose clock is far apart', async () => {
    const s = table('a', 'b', 'c');
    const sentAt = (s.startedAt ?? 0) + 83_000;
    const openedAt = 9_999_999_000;
    const got = await roundTrip(s, sentAt, openedAt);
    expect(elapsedMs(got?.startedAt ?? null, openedAt)).toBe(83_000);
  });

  it('carries names in any script, with emoji and marks', async () => {
    const names = ['José', '李雷', 'محمد', 'דני', '🎱', '🇨🇦', '👨‍👩‍👧‍👦', 'Zoë 👍🏽', 'a'.repeat(20)];
    let s = newSession();
    names.forEach((n, i) => {
      s = reduce(s, { type: 'addPlayer', id: `x${String(i)}`, name: n }, 1000 + i);
    });
    const got = await roundTrip(s);
    expect(got?.players.map((p) => p.name)).toEqual(names.map(cleanName));
    expect(got?.players.map((p) => p.name)).toEqual(names);
  });

  it('carries any name that passes cleanName, unchanged', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 60 }), async (raw) => {
        const name = cleanName(raw);
        fc.pre(name !== '');
        const s = reduce(newSession(), { type: 'addPlayer', id: 'a', name: raw }, 1000);
        expect((await roundTrip(s))?.players[0]?.name).toBe(name);
      }),
      { numRuns: 200 },
    );
  });

  it('never carries a running ring, which is a time on one phone only', async () => {
    const s = run(
      [
        { type: 'chooseSuit', solidsId: 'a' },
        { type: 'shotTap', side: 'left' },
      ],
      table('a', 'b', 'c'),
    );
    expect(s.shot).not.toBeNull();
    expect((await roundTrip(s))?.shot).toBeNull();
  });

  it('is short enough for a normal evening', async () => {
    expect((await encodeSession(busy(), NOW)).length).toBeLessThan(1500);
  });

  it('refuses garbage, truncation and other text', async () => {
    const good = await encodeSession(busy(), NOW);
    for (const bad of ['', 'x', '!!!', 'AAAA', good.slice(0, good.length >> 1), good + '!', 'é']) {
      expect(await decodeSession(bad, NOW)).toBeNull();
    }
  });

  it('refuses a payload that is too long', async () => {
    expect(await decodeSession('A'.repeat(MAX_PAYLOAD_CHARS + 1), NOW)).toBeNull();
  });

  it('refuses a compressed bomb without inflating it', async () => {
    const bomb = new Uint8Array(5_000_000).fill(32);
    const stream = new CompressionStream('deflate-raw');
    const w = stream.writable.getWriter();
    void w.write(bomb);
    void w.close();
    const out = new Uint8Array(await new Response(stream.readable).arrayBuffer());
    let bin = '';
    for (const b of out) bin += String.fromCharCode(b);
    const payload = btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    expect(payload.length).toBeLessThan(MAX_PAYLOAD_CHARS);
    expect(await decodeSession(payload, NOW)).toBeNull();
  });

  async function pack(obj: unknown): Promise<string> {
    const stream = new CompressionStream('deflate-raw');
    const w = stream.writable.getWriter();
    void w.write(new TextEncoder().encode(JSON.stringify(obj)));
    void w.close();
    const out = new Uint8Array(await new Response(stream.readable).arrayBuffer());
    let bin = '';
    for (const b of out) bin += String.fromCharCode(b);
    return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  }

  it('refuses valid JSON that is not a session', async () => {
    const s = { ...busy(), previous: null };
    for (const bad of [
      null,
      [],
      { v: 2, elapsedMs: 0, state: s },
      { v: 1, elapsedMs: -5, state: s },
      { v: 1, elapsedMs: 'x', state: s },
      { v: 1, elapsedMs: 1e15, state: s },
      { v: 1, elapsedMs: 0, state: { ...s, left: 'nobody' } },
      {
        v: 1,
        elapsedMs: 0,
        state: { ...s, players: [{ id: 'a', name: 'A\u202EB', status: 'waiting' }] },
      },
      {
        v: 1,
        elapsedMs: 0,
        state: { ...s, players: [{ id: 'a', name: 'x'.repeat(21), status: 'waiting' }] },
      },
    ]) {
      expect(await decodeSession(await pack(bad), NOW)).toBeNull();
    }
    expect(await decodeSession(await pack({ v: 1, elapsedMs: 0, state: s }), NOW)).not.toBeNull();
  });
});

describe('link and fragment', () => {
  it('puts the payload after the # and drops any old one', () => {
    expect(sessionLink('https://x.test/rack-clock/', 'abc')).toBe(
      'https://x.test/rack-clock/#s=abc',
    );
    expect(sessionLink('https://x.test/rack-clock/#s=old', 'abc')).toBe(
      'https://x.test/rack-clock/#s=abc',
    );
  });

  it('reads the payload from a hash', () => {
    expect(payloadFromHash('#s=abc')).toBe('abc');
    expect(payloadFromHash('#x=1&s=abc_-')).toBe('abc_-');
    expect(payloadFromHash('')).toBeNull();
    expect(payloadFromHash('#')).toBeNull();
    expect(payloadFromHash('#s=')).toBeNull();
    expect(payloadFromHash('#other')).toBeNull();
  });
});
