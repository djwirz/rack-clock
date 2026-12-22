// Keep the screen awake with the Screen Wake Lock API, where the browser has it. The browser
// drops the lock whenever the page is hidden, so the app asks again when it is visible.
let sentinel: WakeLockSentinel | null = null;

export function wakeSupported(): boolean {
  return 'wakeLock' in navigator;
}

export function wakeHeld(): boolean {
  return sentinel !== null && !sentinel.released;
}

export async function holdWake(): Promise<void> {
  if (!wakeSupported() || wakeHeld() || document.visibilityState !== 'visible') return;
  try {
    sentinel = await navigator.wakeLock.request('screen');
  } catch {
    // Refused (low battery, no tap yet): the next tap or visible moment tries again.
    sentinel = null;
  }
}

export async function releaseWake(): Promise<void> {
  const s = sentinel;
  sentinel = null;
  try {
    await s?.release();
  } catch {
    // Already released.
  }
}
