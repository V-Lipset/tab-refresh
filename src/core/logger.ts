import { Storage } from './storage';

export const Logger = {
  async log(message: string, data?: any) {
    const state = await Storage.getState();
    if (state.settings.debugMode) {
      console.log(`[tabRefresh] ${message}`, data || '');
    }
  },
  async error(message: string, error?: any) {
    const state = await Storage.getState();
    if (state.settings.debugMode) {
      console.error(`[tabRefresh ERROR] ${message}`, error || '');
    }
  }
};
