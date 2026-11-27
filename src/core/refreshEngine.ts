import { RefreshBatchResult, RefreshLog, RefreshRule, ScriptWorld } from '../types';
import { Logger } from './logger';
import { RuleEngine } from './ruleEngine';
import { clampConcurrency, Storage } from './storage';

export interface ScriptExecutionResult {
  ok: boolean;
  error?: string;
}

export interface RefreshAdapter {
  reloadTab: (tabId: number, bypassCache: boolean) => Promise<void>;
  waitForTabComplete: (tabId: number, timeoutMs: number) => Promise<void>;
  getTab: (tabId: number) => Promise<chrome.tabs.Tab | null>;
  isUserScriptsAvailable: () => Promise<boolean>;
  executeUserScript: (tabId: number, code: string, world: ScriptWorld) => Promise<void>;
  executeFallbackScript: (tabId: number, code: string, world: ScriptWorld) => Promise<void>;
  executeDomSwap: (tabId: number, selector: string) => Promise<number>;
  addLog: (entry: Omit<RefreshLog, 'id' | 'timestamp'>) => Promise<void>;
}

const DEFAULT_RELOAD_WAIT_TIMEOUT_MS = 15_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Self-contained function executed inside the target page to fetch & swap matching containers. */
async function inPageFetchAndSwap(selector: string): Promise<{ ok: true; updated: number } | { ok: false; error: string }> {
  try {
    const currentNodes = document.querySelectorAll(selector);
    if (currentNodes.length === 0) {
      return { ok: false, error: `Selector "${selector}" matched no elements on current page` };
    }

    const response = await fetch(window.location.href, {
      cache: 'no-store',
      credentials: 'same-origin',
    });

    if (!response.ok) {
      return { ok: false, error: `DOM refresh HTTP ${response.status} ${response.statusText}` };
    }

    if (response.redirected) {
      const targetUrl = new URL(response.url, window.location.href);
      if (targetUrl.origin !== window.location.origin || targetUrl.pathname !== window.location.pathname) {
        return { ok: false, error: `Aborted DOM refresh: redirected to ${response.url}` };
      }
    }

    const html = await response.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const nextNodes = doc.querySelectorAll(selector);

    if (nextNodes.length === 0) {
      return { ok: false, error: `Selector "${selector}" not found in fetched HTML` };
    }

    const count = Math.min(currentNodes.length, nextNodes.length);
    for (let i = 0; i < count; i++) {
      currentNodes[i].innerHTML = nextNodes[i].innerHTML;
    }

    return { ok: true, updated: count };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Fallback script runner when chrome.userScripts is disabled by the user. */
function inPageFallbackRunner(scriptCode: string): ScriptExecutionResult {
  try {
    const fn = new Function(scriptCode);
    fn();
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isCspEval =
      err instanceof EvalError ||
      /unsafe-eval|Content Security Policy/i.test(msg);
    return {
      ok: false,
      error: isCspEval
        ? `${msg} (Enable "Allow user scripts" in extension details to bypass page CSP)`
        : msg,
    };
  }
}

export const defaultRefreshAdapter: RefreshAdapter = {
  async reloadTab(tabId, bypassCache) {
    await chrome.tabs.reload(tabId, { bypassCache });
  },

  waitForTabComplete(tabId, timeoutMs) {
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpdated);
        chrome.tabs.onRemoved.removeListener(onRemoved);
        resolve();
      };

      const onUpdated = (updatedId: number, changeInfo: chrome.tabs.OnUpdatedInfo) => {
        if (updatedId === tabId && changeInfo.status === 'complete') {
          done();
        }
      };

      const onRemoved = (removedId: number) => {
        if (removedId === tabId) done();
      };

      const timer = setTimeout(done, timeoutMs);
      chrome.tabs.onUpdated.addListener(onUpdated);
      chrome.tabs.onRemoved.addListener(onRemoved);
    });
  },

  async getTab(tabId) {
    try {
      return await chrome.tabs.get(tabId);
    } catch {
      return null;
    }
  },

  async isUserScriptsAvailable() {
    try {
      if (typeof chrome === 'undefined' || !chrome.userScripts?.execute || !chrome.userScripts?.getScripts) {
        return false;
      }
      await chrome.userScripts.getScripts();
      return true;
    } catch {
      return false;
    }
  },

  async executeUserScript(tabId, code, world) {
    const wrappedCode = `(function () {\n${code}\n})();`;
    const results = await chrome.userScripts.execute({
      target: { tabId },
      world: world === 'ISOLATED' ? 'USER_SCRIPT' : 'MAIN',
      js: [{ code: wrappedCode }],
    });
    const first = results?.[0];
    if (first && 'error' in first && first.error) {
      throw new Error(first.error);
    }
  },

  async executeFallbackScript(tabId, code, world) {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      world: world === 'ISOLATED' ? 'ISOLATED' : 'MAIN',
      func: inPageFallbackRunner,
      args: [code],
    });
    const res = results?.[0]?.result as ScriptExecutionResult | undefined;
    if (res && !res.ok) {
      throw new Error(res.error || 'Script execution failed');
    }
  },

  async executeDomSwap(tabId, selector) {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'ISOLATED',
      func: inPageFetchAndSwap,
      args: [selector],
    });
    const res = results?.[0]?.result as { ok: boolean; updated?: number; error?: string } | undefined;
    if (!res) {
      throw new Error('DOM refresh returned no result from page');
    }
    if (!res.ok) {
      throw new Error(res.error || 'DOM refresh failed');
    }
    return res.updated ?? 0;
  },

  addLog: (entry) => Storage.addLog(entry),
};

export const RefreshEngine = {
  async isUserScriptsAvailable(adapter: RefreshAdapter = defaultRefreshAdapter): Promise<boolean> {
    return adapter.isUserScriptsAvailable();
  },

  async injectScript(
    tabId: number,
    code: string,
    world: ScriptWorld = 'MAIN',
    adapter: RefreshAdapter = defaultRefreshAdapter,
  ): Promise<void> {
    if (!code.trim()) return;
    const canUseUserScripts = await adapter.isUserScriptsAvailable();
    if (canUseUserScripts) {
      await adapter.executeUserScript(tabId, code, world);
    } else {
      await adapter.executeFallbackScript(tabId, code, world);
    }
  },

  /** Execute one rule refresh lifecycle (delay -> beforeScript -> mode -> afterScript -> log). */
  async execute(
    tabId: number,
    url: string,
    rule: RefreshRule,
    adapter: RefreshAdapter = defaultRefreshAdapter,
  ): Promise<boolean> {
    const world: ScriptWorld = rule.scriptWorld ?? 'MAIN';
    try {
      Logger.log(`Executing ${rule.mode} refresh for tab ${tabId}`, { ruleId: rule.id, url });

      if (rule.delay && rule.delay > 0) {
        await sleep(rule.delay);
        const tabAfterDelay = await adapter.getTab(tabId);
        if (!tabAfterDelay) {
          throw new Error(`Tab ${tabId} closed before refresh started`);
        }
      }

      if (rule.beforeScript?.trim()) {
        await this.injectScript(tabId, rule.beforeScript, world, adapter);
      }

      switch (rule.mode) {
        case 'reload': {
          const waitPromise = adapter.waitForTabComplete(tabId, DEFAULT_RELOAD_WAIT_TIMEOUT_MS);
          await adapter.reloadTab(tabId, false);
          await waitPromise;
          break;
        }
        case 'hard': {
          const waitPromise = adapter.waitForTabComplete(tabId, DEFAULT_RELOAD_WAIT_TIMEOUT_MS);
          await adapter.reloadTab(tabId, true);
          await waitPromise;
          break;
        }
        case 'dom': {
          const selector = rule.selector?.trim();
          if (!selector) {
            throw new Error('CSS selector is required for DOM refresh mode');
          }
          await adapter.executeDomSwap(tabId, selector);
          break;
        }
        case 'script': {
          const code = rule.script?.trim();
          if (!code) {
            throw new Error('Custom JavaScript is required for script mode');
          }
          await this.injectScript(tabId, code, world, adapter);
          break;
        }
      }

      if (rule.afterScript?.trim()) {
        await this.injectScript(tabId, rule.afterScript, world, adapter);
      }

      await adapter.addLog({
        url,
        ruleId: rule.id,
        ruleName: rule.name || undefined,
        mode: rule.mode,
        status: 'success',
      });
      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      Logger.error(`Refresh failed for tab ${tabId}`, errorMessage);
      await adapter.addLog({
        url,
        ruleId: rule.id,
        ruleName: rule.name || undefined,
        mode: rule.mode,
        status: 'error',
        error: errorMessage,
      });
      return false;
    }
  },

  /** Refresh matching tabs with bounded worker-pool concurrency (shared across all triggers). */
  async refreshTabs(
    tabs: chrome.tabs.Tab[],
    rules: RefreshRule[],
    maxConcurrentRefreshes: number,
    rulePredicate?: (rule: RefreshRule, tab: chrome.tabs.Tab) => boolean,
    adapter: RefreshAdapter = defaultRefreshAdapter,
  ): Promise<RefreshBatchResult> {
    const queue: { tabId: number; url: string; rule: RefreshRule }[] = [];

    for (const tab of tabs) {
      if (!tab.id || !tab.url) continue;
      const rule = RuleEngine.match(tab.url, rules);
      if (!rule) continue;
      if (rulePredicate && !rulePredicate(rule, tab)) continue;
      queue.push({ tabId: tab.id, url: tab.url, rule });
    }

    if (queue.length === 0) {
      return { triggered: 0, succeeded: 0, failed: 0 };
    }

    const workerCount = Math.min(clampConcurrency(maxConcurrentRefreshes), queue.length);
    let cursor = 0;
    let succeeded = 0;
    let failed = 0;

    const worker = async () => {
      while (cursor < queue.length) {
        const index = cursor++;
        const item = queue[index];
        const ok = await this.execute(item.tabId, item.url, item.rule, adapter);
        if (ok) {
          succeeded++;
        } else {
          failed++;
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    return { triggered: queue.length, succeeded, failed };
  },
};
