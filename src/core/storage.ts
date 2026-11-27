import {
  AppState,
  GlobalSettings,
  RefreshLog,
  RefreshMode,
  RefreshRule,
  ScriptWorld,
  ThemeMode,
  WidgetClickAction,
  WidgetVisibility,
} from '../types';

export const DEFAULT_SETTINGS: GlobalSettings = {
  masterSwitch: true,
  maxConcurrentRefreshes: 5,
  debugMode: false,
  language: 'zh',
  theme: 'system',
  widgetVisibility: 'matched',
  widgetClickAction: 'refresh-current',
};

const VALID_MODES = new Set<RefreshMode>(['reload', 'hard', 'dom', 'script']);
const VALID_WORLDS = new Set<ScriptWorld>(['MAIN', 'ISOLATED']);
const VALID_THEMES = new Set<ThemeMode>(['system', 'light', 'dark']);
const VALID_VISIBILITIES = new Set<WidgetVisibility>(['matched', 'all', 'off']);
const VALID_WIDGET_ACTIONS = new Set<WidgetClickAction>([
  'refresh-current',
  'refresh-rule',
  'refresh-all',
  'toggle-rule',
  'open-options',
]);

const MAX_LOGS = 100;
const PREVIEW_STATE_KEY = 'tab-refresh-preview-state';
const PREVIEW_LOGS_KEY = 'tab-refresh-preview-logs';

let logQueue: Omit<RefreshLog, 'id' | 'timestamp'>[] = [];
let isProcessingLogs = false;

export function clampConcurrency(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_SETTINGS.maxConcurrentRefreshes;
  return Math.max(1, Math.min(20, Math.round(num)));
}

export function clampNonNegativeInt(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

export function normalizeSettings(raw?: Partial<GlobalSettings> | null): GlobalSettings {
  const src = raw ?? {};
  return {
    masterSwitch: typeof src.masterSwitch === 'boolean' ? src.masterSwitch : DEFAULT_SETTINGS.masterSwitch,
    maxConcurrentRefreshes: clampConcurrency(src.maxConcurrentRefreshes),
    debugMode: typeof src.debugMode === 'boolean' ? src.debugMode : DEFAULT_SETTINGS.debugMode,
    language: src.language === 'en' || src.language === 'zh' ? src.language : DEFAULT_SETTINGS.language,
    theme: src.theme && VALID_THEMES.has(src.theme) ? src.theme : DEFAULT_SETTINGS.theme,
    widgetVisibility:
      src.widgetVisibility && VALID_VISIBILITIES.has(src.widgetVisibility)
        ? src.widgetVisibility
        : DEFAULT_SETTINGS.widgetVisibility,
    widgetClickAction:
      src.widgetClickAction && VALID_WIDGET_ACTIONS.has(src.widgetClickAction)
        ? src.widgetClickAction
        : DEFAULT_SETTINGS.widgetClickAction,
  };
}

export function normalizeRule(raw: Partial<RefreshRule>): RefreshRule {
  const fallbackId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : fallbackId,
    name: typeof raw.name === 'string' ? raw.name : '',
    domain: typeof raw.domain === 'string' ? raw.domain : '',
    isRegex: Boolean(raw.isRegex),
    mode: raw.mode && VALID_MODES.has(raw.mode) ? raw.mode : 'reload',
    selector: typeof raw.selector === 'string' ? raw.selector : '',
    script: typeof raw.script === 'string' ? raw.script : '',
    scriptWorld: raw.scriptWorld && VALID_WORLDS.has(raw.scriptWorld) ? raw.scriptWorld : 'MAIN',
    interval: clampNonNegativeInt(raw.interval, 0),
    delay: clampNonNegativeInt(raw.delay, 0),
    beforeScript: typeof raw.beforeScript === 'string' ? raw.beforeScript : '',
    afterScript: typeof raw.afterScript === 'string' ? raw.afterScript : '',
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
  };
}

export function normalizeRules(raw: unknown): RefreshRule[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Partial<RefreshRule> => typeof item === 'object' && item !== null)
    .map((item) => normalizeRule(item));
}

export type ImportParseResult =
  | { ok: true; state: AppState; warnings: string[] }
  | { ok: false; errorCode: 'invalidJson' | 'invalidSchema' };

function getLocalStorageFallback(): globalThis.Storage | undefined {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

export const Storage = {
  /** Parse and normalize an exported JSON backup payload safely. */
  parseImportPayload(content: string): ImportParseResult {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      return { ok: false, errorCode: 'invalidJson' };
    }

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !Array.isArray((parsed as { rules?: unknown }).rules) ||
      typeof (parsed as { settings?: unknown }).settings !== 'object' ||
      (parsed as { settings?: unknown }).settings === null
    ) {
      return { ok: false, errorCode: 'invalidSchema' };
    }

    const raw = parsed as { rules: unknown[]; settings: Partial<GlobalSettings> };
    const warnings: string[] = [];

    const rawConcurrency = raw.settings.maxConcurrentRefreshes;
    if (
      typeof rawConcurrency !== 'number' ||
      !Number.isFinite(rawConcurrency) ||
      rawConcurrency < 1 ||
      rawConcurrency > 20
    ) {
      warnings.push('clampedConcurrency');
    }

    return {
      ok: true,
      state: {
        rules: normalizeRules(raw.rules),
        settings: normalizeSettings(raw.settings),
      },
      warnings,
    };
  },

  async getState(): Promise<AppState> {
    if (typeof chrome !== 'undefined' && chrome?.storage?.sync) {
      const data = await chrome.storage.sync.get(['rules', 'settings']);
      return {
        rules: normalizeRules(data.rules),
        settings: normalizeSettings(data.settings as Partial<GlobalSettings> | undefined),
      };
    }

    const ls = getLocalStorageFallback();
    if (ls) {
      try {
        const raw = ls.getItem(PREVIEW_STATE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<AppState>;
          return {
            rules: normalizeRules(parsed.rules),
            settings: normalizeSettings(parsed.settings),
          };
        }
      } catch {
        // Ignore corrupt preview data
      }
    }

    return { rules: [], settings: { ...DEFAULT_SETTINGS } };
  },

  async saveRules(rules: RefreshRule[]): Promise<void> {
    const normalized = normalizeRules(rules);
    if (typeof chrome !== 'undefined' && chrome?.storage?.sync) {
      await chrome.storage.sync.set({ rules: normalized });
      return;
    }

    const ls = getLocalStorageFallback();
    if (ls) {
      const current = await this.getState();
      ls.setItem(PREVIEW_STATE_KEY, JSON.stringify({ ...current, rules: normalized }));
    }
  },

  async saveSettings(settings: GlobalSettings): Promise<void> {
    const normalized = normalizeSettings(settings);
    if (typeof chrome !== 'undefined' && chrome?.storage?.sync) {
      await chrome.storage.sync.set({ settings: normalized });
      return;
    }

    const ls = getLocalStorageFallback();
    if (ls) {
      const current = await this.getState();
      ls.setItem(PREVIEW_STATE_KEY, JSON.stringify({ ...current, settings: normalized }));
    }
  },

  async saveState(state: AppState): Promise<void> {
    const normalized: AppState = {
      rules: normalizeRules(state.rules),
      settings: normalizeSettings(state.settings),
    };
    if (typeof chrome !== 'undefined' && chrome?.storage?.sync) {
      await chrome.storage.sync.set(normalized);
      return;
    }

    const ls = getLocalStorageFallback();
    if (ls) {
      ls.setItem(PREVIEW_STATE_KEY, JSON.stringify(normalized));
    }
  },

  async addLog(log: Omit<RefreshLog, 'id' | 'timestamp'>): Promise<void> {
    logQueue.push(log);
    await this._processLogQueue();
  },

  async _processLogQueue(): Promise<void> {
    if (isProcessingLogs || logQueue.length === 0) return;
    isProcessingLogs = true;

    try {
      const existing = await this.getLogs();
      let logs = [...existing];

      while (logQueue.length > 0) {
        const entry = logQueue.shift()!;
        const id =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        const newLog: RefreshLog = {
          ...entry,
          id,
          timestamp: Date.now(),
        };
        logs = [newLog, ...logs];
      }

      logs = logs.slice(0, MAX_LOGS);

      if (typeof chrome !== 'undefined' && chrome?.storage?.local) {
        await chrome.storage.local.set({ logs });
      } else {
        const ls = getLocalStorageFallback();
        ls?.setItem(PREVIEW_LOGS_KEY, JSON.stringify(logs));
      }
    } finally {
      isProcessingLogs = false;
      if (logQueue.length > 0) {
        await this._processLogQueue();
      }
    }
  },

  async getLogs(): Promise<RefreshLog[]> {
    if (typeof chrome !== 'undefined' && chrome?.storage?.local) {
      const data = await chrome.storage.local.get('logs');
      return Array.isArray(data.logs) ? (data.logs as RefreshLog[]) : [];
    }

    const ls = getLocalStorageFallback();
    if (ls) {
      try {
        const raw = ls.getItem(PREVIEW_LOGS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? (parsed as RefreshLog[]) : [];
        }
      } catch {
        return [];
      }
    }
    return [];
  },

  async clearLogs(): Promise<void> {
    logQueue = [];
    if (typeof chrome !== 'undefined' && chrome?.storage?.local) {
      await chrome.storage.local.remove('logs');
      return;
    }

    const ls = getLocalStorageFallback();
    ls?.removeItem(PREVIEW_LOGS_KEY);
  },

  onChange(
    callback: (changes: { [key: string]: chrome.storage.StorageChange }, areaName: string) => void,
  ): () => void {
    if (typeof chrome === 'undefined' || !chrome?.storage?.onChanged) return () => {};
    chrome.storage.onChanged.addListener(callback);
    return () => chrome.storage.onChanged.removeListener(callback);
  },
};
