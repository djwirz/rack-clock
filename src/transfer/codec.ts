// Moving a session to another phone inside a link (ADR 0007). The session is JSON, deflated,
// written as base64url and put after the # of the app's own address, which browsers never send
// to a server. Everything read back is untrusted and goes through the saved-state checks.
import type { SessionState } from '../core/types.ts';
import { parseSession } from '../store/persist.ts';

/** Longest link payload we will read or write, in characters. */
export const MAX_PAYLOAD_CHARS = 20_000;
/** Largest the JSON may be once inflated; the reader stops there, so a bomb cannot grow. */
export const MAX_JSON_BYTES = 200_000;
/** The key of the fragment: `#s=...`. */
const KEY = 's';
const MAX_ELAPSED_MS = 7 * 24 * 3600 * 1000;

export function canTransfer(): boolean {
  return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const bin = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
  max: number,
) {
  const writer = stream.writable.getWriter();
  // Do not wait for the write: the stream waits for us to read.
  writer.write(bytes as Uint8Array<ArrayBuffer>).catch(() => undefined);
  writer.close().catch(() => undefined);
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = (await reader.read()) as ReadableStreamReadResult<Uint8Array>;
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** The state as it travels: no undo snapshot, and the game clock as time played so far. */
export async function encodeSession(state: SessionState, now: number): Promise<string> {
  const elapsedMs = state.startedAt === null ? null : Math.max(0, now - state.startedAt);
  const json = JSON.stringify({
    v: 1,
    elapsedMs,
    state: { ...state, previous: null, shot: null },
  });
  const packed = await pipe(
    new TextEncoder().encode(json),
    new CompressionStream('deflate-raw'),
    MAX_JSON_BYTES,
  );
  if (packed === null) throw new Error('The session is too big to share.');
  return toBase64Url(packed);
}

/** The session in a payload, with its clock restarted from `now`; null if it is not valid. */
export async function decodeSession(payload: string, now: number): Promise<SessionState | null> {
  if (payload === '' || payload.length > MAX_PAYLOAD_CHARS) return null;
  const bytes = fromBase64Url(payload);
  if (bytes === null) return null;
  try {
    const json = await pipe(bytes, new DecompressionStream('deflate-raw'), MAX_JSON_BYTES);
    if (json === null) return null;
    const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json));
    if (typeof data !== 'object' || data === null) return null;
    const { v, elapsedMs, state } = data as Record<string, unknown>;
    if (v !== 1) return null;
    if (elapsedMs !== null && (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs)))
      return null;
    if (typeof elapsedMs === 'number' && (elapsedMs < 0 || elapsedMs > MAX_ELAPSED_MS)) return null;
    const parsed = parseSession(state);
    if (parsed === null) return null;
    return { ...parsed, startedAt: elapsedMs === null ? null : now - elapsedMs, previous: null };
  } catch {
    return null;
  }
}

/** `base` is the app's address without any # part. */
export function sessionLink(base: string, payload: string): string {
  return `${base.split('#')[0] ?? base}#${KEY}=${payload}`;
}

/** The payload in a location.hash, or null if there is none. */
export function payloadFromHash(hash: string): string | null {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const p = params.get(KEY);
  return p === null || p === '' ? null : p;
}
