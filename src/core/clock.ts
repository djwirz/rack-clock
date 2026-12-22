/** Minutes and seconds (or hours too) for a duration in milliseconds. Never negative. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  const ss = String(s).padStart(2, '0');
  if (h > 0) return `${String(h)}:${String(m).padStart(2, '0')}:${ss}`;
  return `${String(m)}:${ss}`;
}

/** How long a shot-clock ring has left, never below zero; null when no ring is running. */
export function shotRemainingMs(
  shot: { readonly startedAt: number } | null,
  limitMs: number,
  now: number,
): number | null {
  return shot === null ? null : Math.max(0, limitMs - Math.max(0, now - shot.startedAt));
}

/** The beep sounds once, when a ring's time left crosses down to 10 seconds. */
export const BEEP_AT_MS = 10_000;
export function beepDue(before: number | null, after: number | null): boolean {
  return before !== null && after !== null && before > BEEP_AT_MS && after <= BEEP_AT_MS;
}

/** Elapsed time of the game from its start; zero when there is no game. */
export function elapsedMs(startedAt: number | null, now: number): number {
  return startedAt === null ? 0 : Math.max(0, now - startedAt);
}
