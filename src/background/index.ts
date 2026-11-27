import { Logger } from '../core/logger';
import { RefreshEngine } from '../core/refreshEngine';
import { RuleEngine } from '../core/ruleEngine';
import { createChromeScheduler } from '../core/scheduler';
import { Storage } from '../core/storage';
import { TabStatusPayload } from '../types';

const scheduler = createChromeScheduler(() => Storage.getState());

Logger.init();

async function buildTabStatus(targetTab?: chrome.tabs.Tab): Promise<TabStatusPayload> {
  const [state, allTabs, userScriptsAvailable] = await Promise.all([
    Storage.getState(),
    chrome.tabs.query({}),
    RefreshEngine.isUserScriptsAvailable(),
  ]);

  let activeTab = targetTab;
  if (!activeTab) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tab;
  }

  const url = activeTab?.url;
  const hostPattern = url ? RuleEngine.extractHostPattern(url) : '';
  const matchedRule = url ? RuleEngine.match(url, state.rules) : undefined;

  let ruleMatchedTabCount = 0;
  let totalMatchedTabCount = 0;

  for (const tab of allTabs) {
    if (!tab.url) continue;
    const rule = RuleEngine.match(tab.url, state.rules);
    if (rule) {
      totalMatchedTabCount++;
      if (matchedRule && rule.id === matchedRule.id) {
        ruleMatchedTabCount++;
      }
    }
  }

  return {
    tabId: activeTab?.id,
    url,
    hostPattern,
    masterSwitch: state.settings.masterSwitch,
    matchedRule,
    ruleMatchedTabCount,
    totalMatchedTabCount,
    userScriptsAvailable,
  };
}

chrome.runtime.onInstalled.addListener(() => {
  scheduler.syncAll();
});

chrome.runtime.onStartup.addListener(() => {
  scheduler.syncAll();
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    scheduler.syncTab(tabId);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  scheduler.cancelTab(tabId);
});

if (chrome.alarms) {
  chrome.alarms.onAlarm.addListener((alarm) => {
    scheduler.handleAlarm(alarm.name);
  });
}

Storage.onChange((_changes, area) => {
  if (area === 'sync') {
    scheduler.syncAll();
  }
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === 'tab-refresh-keepalive') {
    port.onDisconnect.addListener(() => {
      // Keep-alive port closed when tab unloads; watchdog alarm re-syncs if needed.
    });
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'refresh-all') return;
  const state = await Storage.getState();
  if (!state.settings.masterSwitch) return;
  const tabs = await chrome.tabs.query({});
  await RefreshEngine.refreshTabs(tabs, state.rules, state.settings.maxConcurrentRefreshes);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handleAsync = async () => {
    switch (message?.action) {
      case 'get-tab-status': {
        const status = await buildTabStatus(sender.tab);
        return { success: true, status };
      }

      case 'refresh-current': {
        const tabId = typeof message.tabId === 'number' ? message.tabId : sender.tab?.id;
        let url = typeof message.url === 'string' ? message.url : sender.tab?.url;

        if (!tabId) {
          return { success: false, error: 'Missing tab id' };
        }

        const state = await Storage.getState();
        if (!url) {
          const tab = await chrome.tabs.get(tabId).catch(() => null);
          url = tab?.url;
        }
        if (!url) {
          return { success: false, error: 'Missing tab URL' };
        }

        const rule = RuleEngine.match(url, state.rules);
        if (!rule) {
          if (message.fallbackReload) {
            await chrome.tabs.reload(tabId, { bypassCache: false });
            return { success: true };
          }
          return { success: false, error: 'No rule matched' };
        }

        const ok = await RefreshEngine.execute(tabId, url, rule);
        return { success: ok, error: ok ? undefined : 'Refresh failed; check Debug Logs' };
      }

      case 'refresh-rule-pages': {
        const state = await Storage.getState();
        if (!state.settings.masterSwitch) {
          return { success: false, error: 'Master switch disabled', triggered: 0, succeeded: 0, failed: 0 };
        }
        const tabs = await chrome.tabs.query({});
        const result = await RefreshEngine.refreshTabs(
          tabs,
          state.rules,
          state.settings.maxConcurrentRefreshes,
          (rule) => rule.id === message.ruleId,
        );
        return { success: true, ...result };
      }

      case 'trigger-refresh-all': {
        const state = await Storage.getState();
        if (!state.settings.masterSwitch) {
          return { success: false, error: 'Master switch disabled', triggered: 0, succeeded: 0, failed: 0 };
        }
        const tabs = await chrome.tabs.query({});
        const result = await RefreshEngine.refreshTabs(
          tabs,
          state.rules,
          state.settings.maxConcurrentRefreshes,
        );
        return { success: true, ...result };
      }

      case 'open-extension-details': {
        await chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
        return { success: true };
      }

      case 'open-options': {
        await chrome.runtime.openOptionsPage();
        return { success: true };
      }

      case 'open-shortcuts': {
        await chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
        return { success: true };
      }

      case 'keepalive-ping': {
        return { success: true };
      }

      default:
        return { success: false, error: 'Unknown action' };
    }
  };

  handleAsync()
    .then(sendResponse)
    .catch((err) => sendResponse({ success: false, error: err instanceof Error ? err.message : String(err) }));

  return true;
});

scheduler.syncAll();
Logger.log('Background service worker initialized');
