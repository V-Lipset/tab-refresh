import { Storage } from './storage';

let debugEnabled = false;
let initialized = false;

export const Logger = {
  /** Initialize cached debug flag and keep it synchronized without per-log storage reads. */
  async init(): Promise<void> {
    if (initialized) return;
    initialized = true;
    try {
      const state = await Storage.getState();
      debugEnabled = state.settings.debugMode;
    } catch {
      debugEnabled = false;
    }

    Storage.onChange((changes, area) => {
      if (area === 'sync' && changes.settings?.newValue) {
        debugEnabled = Boolean((changes.settings.newValue as { debugMode?: boolean }).debugMode);
      }
    });
  },

  setDebugMode(enabled: boolean): void {
    debugEnabled = enabled;
    initialized = true;
  },

  log(message: string, data?: unknown): void {
    if (!debugEnabled) return;
    console.log(`[tabRefresh] ${message}`, data ?? '');
  },

  error(message: string, error?: unknown): void {
    if (!debugEnabled) return;
    console.error(`[tabRefresh ERROR] ${message}`, error ?? '');
  },
};
