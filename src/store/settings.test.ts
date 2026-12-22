import { describe, expect, it } from 'vitest';
import type { KeyValueStore } from './persist.ts';
import {
  SETTINGS_KEY,
  defaultSettings,
  loadSettings,
  parseSettings,
  saveSettings,
} from './settings.ts';

function fakeStore(initial?: string): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(SETTINGS_KEY, initial);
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

describe('settings', () => {
  it('start as decided: shot clock off at 2 minutes, beep off, screen awake on', () => {
    expect(defaultSettings).toEqual({
      shotClock: false,
      shotSeconds: 120,
      beep: false,
      keepAwake: true,
    });
    expect(loadSettings(fakeStore())).toEqual(defaultSettings);
  });

  it('round-trip', () => {
    const store = fakeStore();
    const s = { shotClock: true, shotSeconds: 90, beep: true, keepAwake: false };
    saveSettings(store, s);
    expect(loadSettings(store)).toEqual(s);
  });

  it('keep the good fields and default the bad ones', () => {
    expect(parseSettings({ shotClock: 'yes', shotSeconds: 60, beep: true })).toEqual({
      ...defaultSettings,
      shotSeconds: 60,
      beep: true,
    });
  });

  it('keep the time within 30 seconds and 5 minutes, in whole seconds', () => {
    expect(parseSettings({ shotSeconds: 5 }).shotSeconds).toBe(30);
    expect(parseSettings({ shotSeconds: 99_999 }).shotSeconds).toBe(300);
    expect(parseSettings({ shotSeconds: 45.4 }).shotSeconds).toBe(45);
    expect(parseSettings({ shotSeconds: NaN }).shotSeconds).toBe(120);
    expect(parseSettings({ shotSeconds: '60' }).shotSeconds).toBe(120);
  });

  it('survive junk and a store that throws', () => {
    for (const raw of ['', '{', 'null', '[]', '7']) {
      expect(loadSettings(fakeStore(raw))).toEqual(defaultSettings);
    }
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
      removeItem: () => undefined,
    };
    expect(loadSettings(broken)).toEqual(defaultSettings);
    expect(() => {
      saveSettings(broken, defaultSettings);
    }).not.toThrow();
  });
});
