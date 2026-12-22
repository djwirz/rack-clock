// Device settings: how this phone behaves, kept apart from the session so that New session and
// a session moved in a link leave them alone (ADR 0008).
import type { KeyValueStore } from './persist.ts';

export interface Settings {
  readonly shotClock: boolean;
  /** Length of one ring, in seconds. */
  readonly shotSeconds: number;
  /** A tone when 10 seconds remain on a ring. */
  readonly beep: boolean;
  readonly keepAwake: boolean;
}

export const SETTINGS_KEY = 'rack-clock:settings';
export const MIN_SHOT_SECONDS = 30;
export const MAX_SHOT_SECONDS = 300;
export const SHOT_STEP_SECONDS = 15;

export const defaultSettings: Settings = {
  shotClock: false,
  shotSeconds: 120,
  beep: false,
  keepAwake: true,
};

const bool = (x: unknown, fallback: boolean): boolean => (typeof x === 'boolean' ? x : fallback);

/** Each field on its own: a bad value falls back to its default and the rest are kept. */
export function parseSettings(x: unknown): Settings {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return defaultSettings;
  const o = x as Record<string, unknown>;
  const secs = o.shotSeconds;
  const shotSeconds =
    typeof secs === 'number' && Number.isFinite(secs)
      ? Math.min(MAX_SHOT_SECONDS, Math.max(MIN_SHOT_SECONDS, Math.round(secs)))
      : defaultSettings.shotSeconds;
  return {
    shotClock: bool(o.shotClock, defaultSettings.shotClock),
    shotSeconds,
    beep: bool(o.beep, defaultSettings.beep),
    keepAwake: bool(o.keepAwake, defaultSettings.keepAwake),
  };
}

export function loadSettings(store: KeyValueStore): Settings {
  try {
    const raw = store.getItem(SETTINGS_KEY);
    return raw === null ? defaultSettings : parseSettings(JSON.parse(raw));
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(store: KeyValueStore, settings: Settings): void {
  try {
    store.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // The settings still apply until the page closes.
  }
}
