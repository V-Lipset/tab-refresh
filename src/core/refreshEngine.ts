import { RefreshRule } from '../types';
import { Logger } from './logger';
import { Storage } from './storage';

export const RefreshEngine = {
  async execute(tabId: number, url: string, rule: RefreshRule) {
    try {
      await Logger.log(`Executing refresh for tab ${tabId}`, rule);
      
      if (rule.delay && rule.delay > 0) {
        await new Promise(resolve => setTimeout(resolve, rule.delay!));
      }

      if (rule.beforeScript) {
        await this.injectScript(tabId, rule.beforeScript);
      }

      switch (rule.mode) {
        case 'reload':
          await chrome.tabs.reload(tabId, { bypassCache: false });
          break;
        case 'hard':
          await chrome.tabs.reload(tabId, { bypassCache: true });
          break;
        case 'dom':
          if (rule.selector) {
            await this.injectScript(tabId, `
              const el = document.querySelector('${rule.selector.replace(/'/g, "\\'")}');
              if (el) {
                const clone = el.cloneNode(true);
                el.parentNode.replaceChild(clone, el);
              }
            `);
          }
          break;
        case 'script':
          if (rule.script) {
            await this.injectScript(tabId, rule.script);
          }
          break;
      }

      if (rule.afterScript) {
        if (rule.mode === 'dom' || rule.mode === 'script') {
          await this.injectScript(tabId, rule.afterScript);
        }
      }

      await Storage.addLog({
        url,
        ruleId: rule.id,
        mode: rule.mode,
        status: 'success'
      });

    } catch (error: any) {
      await Logger.error(`Refresh failed for tab ${tabId}`, error);
      await Storage.addLog({
        url,
        ruleId: rule.id,
        mode: rule.mode,
        status: 'error',
        error: error.message
      });
    }
  },

  async injectScript(tabId: number, code: string) {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (scriptCode) => {
        try {
          const fn = new Function(scriptCode);
          fn();
        } catch (e) {
          console.error('[tabRefresh] Script execution error:', e);
        }
      },
      args: [code]
    });
  }
};
