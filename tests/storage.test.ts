import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clampConcurrency,
  DEFAULT_SETTINGS,
  normalizeRule,
  normalizeSettings,
  Storage,
} from '../src/core/storage';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  } as globalThis.Storage;
}

describe('Storage & Normalization', () => {
  beforeEach(() => {
    vi.stubGlobal('chrome', undefined);
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('clamps maxConcurrentRefreshes into [1, 20]', () => {
    expect(clampConcurrency(0)).toBe(1);
    expect(clampConcurrency(-10)).toBe(1);
    expect(clampConcurrency(99)).toBe(20);
    expect(clampConcurrency(4.6)).toBe(5);
    expect(clampConcurrency('not-a-number')).toBe(DEFAULT_SETTINGS.maxConcurrentRefreshes);
  });

  it('normalizes partial/legacy settings and rule shapes safely', () => {
    const settings = normalizeSettings({
      masterSwitch: false,
      maxConcurrentRefreshes: 50,
      language: 'en',
      theme: 'invalid' as never,
      widgetVisibility: 'invalid' as never,
      widgetClickAction: 'invalid' as never,
    });

    expect(settings).toEqual({
      masterSwitch: false,
      maxConcurrentRefreshes: 20,
      debugMode: false,
      language: 'en',
      theme: 'system',
      widgetVisibility: 'matched',
      widgetClickAction: 'refresh-current',
    });

    expect(normalizeSettings({ widgetClickAction: 'toggle-rule' }).widgetClickAction).toBe('toggle-rule');

    const rule = normalizeRule({
      domain: 'localhost:3000',
      interval: -200,
      delay: 150.4,
      scriptWorld: 'UNKNOWN' as never,
    });

    expect(rule.id).toBeTruthy();
    expect(rule.interval).toBe(0);
    expect(rule.delay).toBe(150);
    expect(rule.scriptWorld).toBe('MAIN');
    expect(rule.mode).toBe('reload');
    expect(rule.enabled).toBe(true);
  });

  it('parses and normalizes import backups and rejects malformed JSON or schemas', () => {
    expect(Storage.parseImportPayload('{bad')).toEqual({ ok: false, errorCode: 'invalidJson' });
    expect(Storage.parseImportPayload('{"rules": "nope"}')).toEqual({ ok: false, errorCode: 'invalidSchema' });

    const valid = Storage.parseImportPayload(
      JSON.stringify({
        rules: [{ id: '1', domain: 'example.com', mode: 'dom', selector: '#main' }],
        settings: { masterSwitch: true, maxConcurrentRefreshes: 42, language: 'zh' },
      }),
    );

    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.warnings).toContain('clampedConcurrency');
      expect(valid.state.settings.maxConcurrentRefreshes).toBe(20);
      expect(valid.state.settings.widgetVisibility).toBe('matched');
      expect(valid.state.rules[0].selector).toBe('#main');
    }
  });

  it('serializes concurrent log writes and enforces the 100-entry cap', async () => {
    await Storage.clearLogs();

    await Promise.all(
      Array.from({ length: 120 }, (_, idx) =>
        Storage.addLog({
          url: `https://example.com/${idx}`,
          ruleId: 'rule-1',
          ruleName: 'Example',
          mode: 'reload',
          status: idx % 2 === 0 ? 'success' : 'error',
          error: idx % 2 === 1 ? `err-${idx}` : undefined,
        }),
      ),
    );

    const logs = await Storage.getLogs();
    expect(logs).toHaveLength(100);

    await Storage.clearLogs();
    expect(await Storage.getLogs()).toEqual([]);
  });

  it('persists and reads rules/settings via chrome.storage.sync when present', async () => {
    const syncStore: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        sync: {
          get: async (keys: string[]) => {
            const out: Record<string, unknown> = {};
            for (const k of keys) out[k] = syncStore[k];
            return out;
          },
          set: async (data: Record<string, unknown>) => {
            Object.assign(syncStore, data);
          },
        },
        local: {
          get: async () => ({}),
          set: async () => {},
          remove: async () => {},
        },
      },
    });

    await Storage.saveState({
      rules: [normalizeRule({ id: 'r1', domain: 'localhost:5173', mode: 'hard' })],
      settings: { ...DEFAULT_SETTINGS, theme: 'dark', widgetVisibility: 'all' },
    });

    const loaded = await Storage.getState();
    expect(loaded.settings.theme).toBe('dark');
    expect(loaded.settings.widgetVisibility).toBe('all');
    expect(loaded.rules).toHaveLength(1);
    expect(loaded.rules[0].domain).toBe('localhost:5173');
  });
});
