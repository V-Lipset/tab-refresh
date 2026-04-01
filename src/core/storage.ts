import { AppState, RefreshRule, GlobalSettings, RefreshLog } from '../types';

const DEFAULT_SETTINGS: GlobalSettings = {
  masterSwitch: true,
  maxConcurrentRefreshes: 5,
  debugMode: false,
  language: 'zh',
};

let logQueue: Omit<RefreshLog, 'id' | 'timestamp'>[] = [];
let isProcessingLogs = false;

export const Storage = {
  async getState(): Promise<AppState> {
    if (!chrome?.storage) return { rules: [], settings: DEFAULT_SETTINGS };
    const data = await chrome.storage.sync.get(['rules', 'settings']);
    return {
      rules: (data.rules as RefreshRule[]) || [],
      settings: { ...DEFAULT_SETTINGS, ...(data.settings as GlobalSettings) },
    };
  },

  async saveRules(rules: RefreshRule[]): Promise<void> {
    if (!chrome?.storage) return;
    await chrome.storage.sync.set({ rules });
  },

  async saveSettings(settings: GlobalSettings): Promise<void> {
    if (!chrome?.storage) return;
    await chrome.storage.sync.set({ settings });
  },

  async addLog(log: Omit<RefreshLog, 'id' | 'timestamp'>): Promise<void> {
    if (!chrome?.storage) return;
    logQueue.push(log);
    this._processLogQueue();
  },

  async _processLogQueue() {
    if (isProcessingLogs || logQueue.length === 0) return;
    isProcessingLogs = true;

    try {
      const data = await chrome.storage.local.get('logs');
      let logs = (data.logs as RefreshLog[]) || [];
      
      while (logQueue.length > 0) {
        const log = logQueue.shift()!;
        const newLog: RefreshLog = {
          ...log,
          id: crypto.randomUUID(),
          timestamp: Date.now(),
        };
        logs = [newLog, ...logs];
      }
      
      // Keep last 100 logs
      logs = logs.slice(0, 100);
      await chrome.storage.local.set({ logs });
    } finally {
      isProcessingLogs = false;
      if (logQueue.length > 0) {
        this._processLogQueue();
      }
    }
  },

  async getLogs(): Promise<RefreshLog[]> {
    if (!chrome?.storage) return [];
    const data = await chrome.storage.local.get('logs');
    return (data.logs as RefreshLog[]) || [];
  },

  async clearLogs(): Promise<void> {
    if (!chrome?.storage) return;
    await chrome.storage.local.remove('logs');
  },
  
  onChange(callback: (changes: { [key: string]: chrome.storage.StorageChange }, areaName: string) => void) {
    if (!chrome?.storage) return () => {};
    chrome.storage.onChanged.addListener(callback);
    return () => chrome.storage.onChanged.removeListener(callback);
  }
};
