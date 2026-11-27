import { AppState, RefreshRule } from '../types';
import { Logger } from './logger';
import { RefreshEngine } from './refreshEngine';
import { RuleEngine } from './ruleEngine';

export const ALARM_PREFIX = 'tab-refresh:';
export const WATCHDOG_ALARM = 'tab-refresh-watchdog';
export const ALARM_THRESHOLD_MS = 30_000;

export interface SchedulerAdapter {
  getState: () => Promise<AppState>;
  queryTabs: () => Promise<chrome.tabs.Tab[]>;
  getTab: (tabId: number) => Promise<chrome.tabs.Tab | null>;
  createAlarm: (name: string, periodInMinutes: number) => Promise<void>;
  clearAlarm: (name: string) => Promise<void>;
  getAllAlarms: () => Promise<chrome.alarms.Alarm[]>;
  executeRefresh: (tabId: number, url: string, rule: RefreshRule) => Promise<boolean>;
  setTimer: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer: (id: ReturnType<typeof setTimeout>) => void;
}

interface TabTimerEntry {
  ruleId: string;
  intervalMs: number;
  kind: 'alarm' | 'timeout';
  timerId?: ReturnType<typeof setTimeout>;
  inFlight: boolean;
}

export class AutoRefreshScheduler {
  private readonly entries = new Map<number, TabTimerEntry>();

  constructor(private readonly adapter: SchedulerAdapter) {}

  getScheduledCount(): number {
    return this.entries.size;
  }

  getEntry(tabId: number): Readonly<TabTimerEntry> | undefined {
    return this.entries.get(tabId);
  }

  /** Reconcile all tabs incrementally without resetting unrelated active timers. */
  async syncAll(): Promise<void> {
    const state = await this.adapter.getState();

    if (!state.settings.masterSwitch) {
      await this.clearAll();
      return;
    }

    const tabs = await this.adapter.queryTabs();
    const activeTabIds = new Set<number>();

    for (const tab of tabs) {
      if (!tab.id) continue;
      activeTabIds.add(tab.id);
      await this.reconcileTab(tab, state);
    }

    for (const scheduledTabId of Array.from(this.entries.keys())) {
      if (!activeTabIds.has(scheduledTabId)) {
        await this.cancelTab(scheduledTabId);
      }
    }

    await this.syncWatchdog();
  }

  /** Reconcile a single tab's schedule without disturbing other tabs. */
  async syncTab(tabId: number): Promise<void> {
    const [state, tab] = await Promise.all([this.adapter.getState(), this.adapter.getTab(tabId)]);
    if (!tab || !state.settings.masterSwitch) {
      await this.cancelTab(tabId);
    } else {
      await this.reconcileTab(tab, state);
    }
    await this.syncWatchdog();
  }

  private async syncWatchdog(): Promise<void> {
    const hasSubMinuteTimer = Array.from(this.entries.values()).some((e) => e.kind === 'timeout');
    if (hasSubMinuteTimer) {
      await this.adapter.createAlarm(WATCHDOG_ALARM, 1);
    } else {
      await this.adapter.clearAlarm(WATCHDOG_ALARM);
    }
  }

  private async reconcileTab(tab: chrome.tabs.Tab, state: AppState): Promise<void> {
    const tabId = tab.id;
    if (!tabId || !tab.url) {
      if (tabId) await this.cancelTab(tabId);
      return;
    }

    const rule = RuleEngine.match(tab.url, state.rules);
    const interval = rule?.interval ?? 0;

    if (!rule || interval <= 0) {
      await this.cancelTab(tabId);
      return;
    }

    const existing = this.entries.get(tabId);
    const desiredKind: 'alarm' | 'timeout' = interval >= ALARM_THRESHOLD_MS ? 'alarm' : 'timeout';

    // Preserve active schedule if neither rule nor interval nor mechanism changed.
    if (existing && existing.ruleId === rule.id && existing.intervalMs === interval && existing.kind === desiredKind) {
      return;
    }

    await this.cancelTab(tabId);

    const entry: TabTimerEntry = {
      ruleId: rule.id,
      intervalMs: interval,
      kind: desiredKind,
      inFlight: false,
    };
    this.entries.set(tabId, entry);

    if (desiredKind === 'alarm') {
      await this.adapter.createAlarm(`${ALARM_PREFIX}${tabId}`, interval / 60_000);
    } else {
      this.scheduleNextTimeout(tabId, entry);
    }
  }

  private scheduleNextTimeout(tabId: number, entry: TabTimerEntry): void {
    if (this.entries.get(tabId) !== entry) return;

    entry.timerId = this.adapter.setTimer(async () => {
      await this.runTick(tabId);
      if (this.entries.get(tabId) === entry) {
        this.scheduleNextTimeout(tabId, entry);
      }
    }, entry.intervalMs);
  }

  /** Execute one scheduled tick with fresh tab/rule checks (skips loading tabs, wakes discarded tabs). */
  async runTick(tabId: number): Promise<void> {
    const entry = this.entries.get(tabId);
    if (!entry || entry.inFlight) return;

    entry.inFlight = true;
    try {
      const [state, tab] = await Promise.all([this.adapter.getState(), this.adapter.getTab(tabId)]);

      if (!tab || !tab.url || !state.settings.masterSwitch) {
        await this.cancelTab(tabId);
        return;
      }

      const rule = RuleEngine.match(tab.url, state.rules);
      if (!rule || !rule.interval || rule.interval <= 0) {
        await this.cancelTab(tabId);
        return;
      }

      if (tab.status === 'loading') {
        Logger.log(`Skipping scheduled refresh while tab ${tabId} is still loading`);
        return;
      }

      await this.adapter.executeRefresh(tabId, tab.url, rule);
    } finally {
      entry.inFlight = false;
    }
  }

  async handleAlarm(alarmName: string): Promise<void> {
    if (alarmName === WATCHDOG_ALARM) {
      await this.syncAll();
      return;
    }

    if (!alarmName.startsWith(ALARM_PREFIX)) return;
    const tabId = Number(alarmName.slice(ALARM_PREFIX.length));
    if (!Number.isInteger(tabId) || tabId <= 0) return;

    if (!this.entries.has(tabId)) {
      await this.syncTab(tabId);
    }
    await this.runTick(tabId);
  }

  async cancelTab(tabId: number): Promise<void> {
    const entry = this.entries.get(tabId);
    if (entry?.timerId !== undefined) {
      this.adapter.clearTimer(entry.timerId);
    }
    this.entries.delete(tabId);
    await this.adapter.clearAlarm(`${ALARM_PREFIX}${tabId}`);
  }

  async clearAll(): Promise<void> {
    for (const [tabId, entry] of this.entries.entries()) {
      if (entry.timerId !== undefined) {
        this.adapter.clearTimer(entry.timerId);
      }
      this.entries.delete(tabId);
    }

    const alarms = await this.adapter.getAllAlarms();
    for (const alarm of alarms) {
      if (alarm.name.startsWith(ALARM_PREFIX) || alarm.name === WATCHDOG_ALARM) {
        await this.adapter.clearAlarm(alarm.name);
      }
    }
  }
}

export function createChromeScheduler(getStateFn: () => Promise<AppState>): AutoRefreshScheduler {
  return new AutoRefreshScheduler({
    getState: getStateFn,
    queryTabs: () => chrome.tabs.query({}),
    getTab: async (tabId) => {
      try {
        return await chrome.tabs.get(tabId);
      } catch {
        return null;
      }
    },
    createAlarm: async (name, periodInMinutes) => {
      if (!chrome?.alarms) return;
      await chrome.alarms.create(name, { periodInMinutes: Math.max(0.5, periodInMinutes) });
    },
    clearAlarm: async (name) => {
      if (!chrome?.alarms) return;
      await chrome.alarms.clear(name);
    },
    getAllAlarms: async () => {
      if (!chrome?.alarms) return [];
      return chrome.alarms.getAll();
    },
    executeRefresh: (tabId, url, rule) => RefreshEngine.execute(tabId, url, rule),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (id) => clearTimeout(id),
  });
}
