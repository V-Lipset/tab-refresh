import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RuleEngine } from '../src/core/ruleEngine';
import { ALARM_PREFIX, AutoRefreshScheduler, SchedulerAdapter, WATCHDOG_ALARM } from '../src/core/scheduler';
import { DEFAULT_SETTINGS } from '../src/core/storage';
import { AppState } from '../src/types';

describe('AutoRefreshScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function createHarness(initialState: AppState, initialTabs: chrome.tabs.Tab[]) {
    let state = initialState;
    let tabs = initialTabs;
    const alarms = new Map<string, number>();
    const refreshes: { tabId: number; url: string; ruleId: string }[] = [];

    const adapter: SchedulerAdapter = {
      getState: async () => state,
      queryTabs: async () => tabs,
      getTab: async (tabId) => tabs.find((t) => t.id === tabId) ?? null,
      createAlarm: vi.fn(async (name, period) => {
        alarms.set(name, period);
      }),
      clearAlarm: vi.fn(async (name) => {
        alarms.delete(name);
      }),
      getAllAlarms: async () => Array.from(alarms.keys()).map((name) => ({ name, scheduledTime: 0 })),
      executeRefresh: vi.fn(async (tabId, url, rule) => {
        refreshes.push({ tabId, url, ruleId: rule.id });
        return true;
      }),
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (id) => clearTimeout(id),
    };

    return {
      scheduler: new AutoRefreshScheduler(adapter),
      adapter,
      alarms,
      refreshes,
      setState: (next: AppState) => {
        state = next;
      },
      setTabs: (next: chrome.tabs.Tab[]) => {
        tabs = next;
      },
    };
  }

  it('uses alarms for >=30s rules and setTimeout + watchdog for <30s rules', async () => {
    const fastRule = RuleEngine.createRule({ id: 'fast', domain: 'localhost:3000', interval: 5_000 });
    const slowRule = RuleEngine.createRule({ id: 'slow', domain: 'example.com', interval: 60_000 });

    const h = createHarness(
      { rules: [fastRule, slowRule], settings: { ...DEFAULT_SETTINGS } },
      [
        { id: 1, url: 'http://localhost:3000/app', status: 'complete' } as chrome.tabs.Tab,
        { id: 2, url: 'https://example.com/dash', status: 'complete' } as chrome.tabs.Tab,
      ],
    );

    await h.scheduler.syncAll();

    expect(h.scheduler.getEntry(1)?.kind).toBe('timeout');
    expect(h.scheduler.getEntry(2)?.kind).toBe('alarm');
    expect(h.alarms.has(`${ALARM_PREFIX}2`)).toBe(true);
    expect(h.alarms.has(WATCHDOG_ALARM)).toBe(true);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(h.refreshes).toEqual([{ tabId: 1, url: 'http://localhost:3000/app', ruleId: 'fast' }]);

    await h.scheduler.handleAlarm(`${ALARM_PREFIX}2`);
    expect(h.refreshes).toHaveLength(2);
    expect(h.refreshes[1].tabId).toBe(2);
  });

  it('does not reset untouched tab timers when syncing or adding another tab', async () => {
    const fastRule = RuleEngine.createRule({ id: 'fast', domain: 'localhost:3000', interval: 4_000 });
    const h = createHarness(
      { rules: [fastRule], settings: { ...DEFAULT_SETTINGS } },
      [{ id: 1, url: 'http://localhost:3000/a', status: 'complete' } as chrome.tabs.Tab],
    );

    await h.scheduler.syncAll();
    const originalTimer = h.scheduler.getEntry(1)?.timerId;

    await vi.advanceTimersByTimeAsync(2_000);
    h.setTabs([
      { id: 1, url: 'http://localhost:3000/a', status: 'complete' } as chrome.tabs.Tab,
      { id: 2, url: 'http://localhost:3000/b', status: 'complete' } as chrome.tabs.Tab,
    ]);
    await h.scheduler.syncTab(2);

    // Tab 1 keeps its exact remaining timer and fires at t=4000ms total.
    expect(h.scheduler.getEntry(1)?.timerId).toBe(originalTimer);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(h.refreshes.map((r) => r.tabId)).toContain(1);
  });

  it('skips loading tabs and wakes discarded tabs cleanly', async () => {
    const rule = RuleEngine.createRule({ id: 'r1', domain: 'example.com', interval: 2_000 });
    const h = createHarness(
      { rules: [rule], settings: { ...DEFAULT_SETTINGS } },
      [
        { id: 1, url: 'https://example.com/loading', status: 'loading' } as chrome.tabs.Tab,
        { id: 2, url: 'https://example.com/sleeping', status: 'unloaded', discarded: true } as chrome.tabs.Tab,
      ],
    );

    await h.scheduler.syncAll();
    await vi.advanceTimersByTimeAsync(2_000);

    expect(h.refreshes).toEqual([{ tabId: 2, url: 'https://example.com/sleeping', ruleId: 'r1' }]);
  });

  it('clears all scheduled timers and alarms when masterSwitch turns off', async () => {
    const rule = RuleEngine.createRule({ id: 'r1', domain: 'localhost:3000', interval: 5_000 });
    const h = createHarness(
      { rules: [rule], settings: { ...DEFAULT_SETTINGS } },
      [{ id: 1, url: 'http://localhost:3000', status: 'complete' } as chrome.tabs.Tab],
    );

    await h.scheduler.syncAll();
    expect(h.scheduler.getScheduledCount()).toBe(1);

    h.setState({ rules: [rule], settings: { ...DEFAULT_SETTINGS, masterSwitch: false } });
    await h.scheduler.syncAll();

    expect(h.scheduler.getScheduledCount()).toBe(0);
    expect(h.alarms.size).toBe(0);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(h.refreshes).toHaveLength(0);
  });
});
