import { Storage } from '../core/storage';
import { RuleEngine } from '../core/ruleEngine';
import { RefreshEngine } from '../core/refreshEngine';
import { Logger } from '../core/logger';

// Auto-refresh intervals map
const intervals = new Map<number, NodeJS.Timeout>();

async function setupAutoRefresh() {
  // Clear existing intervals
  for (const timer of intervals.values()) {
    clearInterval(timer);
  }
  intervals.clear();

  const state = await Storage.getState();
  if (!state.settings.masterSwitch) return;

  const tabs = await chrome.tabs.query({});
  
  tabs.forEach(tab => {
    if (!tab.id || !tab.url) return;
    
    const rule = RuleEngine.match(tab.url, state.rules);
    if (rule && rule.interval && rule.interval > 0) {
      const timer = setInterval(() => {
        RefreshEngine.execute(tab.id!, tab.url!, rule);
      }, rule.interval);
      intervals.set(tab.id, timer);
    }
  });
}

// Listen for tab updates to re-evaluate auto-refresh
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete') {
    setupAutoRefresh();
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (intervals.has(tabId)) {
    clearInterval(intervals.get(tabId));
    intervals.delete(tabId);
  }
});

// Listen for settings changes
Storage.onChange((changes, area) => {
  if (area === 'sync') {
    setupAutoRefresh();
  }
});

// Handle commands (shortcuts)
chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'refresh-all') {
    const state = await Storage.getState();
    if (!state.settings.masterSwitch) return;

    const tabs = await chrome.tabs.query({});
    let concurrentCount = 0;
    const maxConcurrent = state.settings.maxConcurrentRefreshes;

    for (const tab of tabs) {
      if (!tab.id || !tab.url) continue;
      const rule = RuleEngine.match(tab.url, state.rules);
      if (rule) {
        // Concurrency control
        while (concurrentCount >= maxConcurrent) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        
        concurrentCount++;
        RefreshEngine.execute(tab.id, tab.url, rule).finally(() => {
          concurrentCount--;
        });
      }
    }
  }
});

// Handle messages from content script or popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'refresh-current') {
    if (sender.tab?.id && sender.tab?.url) {
      Storage.getState().then(state => {
        const rule = RuleEngine.match(sender.tab!.url!, state.rules);
        if (rule) {
          RefreshEngine.execute(sender.tab!.id!, sender.tab!.url!, rule);
          sendResponse({ success: true });
        } else {
          sendResponse({ success: false, error: 'No rule matched' });
        }
      });
      return true; // Keep message channel open for async response
    }
  } else if (message.action === 'refresh-rule-pages') {
    Storage.getState().then(state => {
      if (!state.settings.masterSwitch) return;
      chrome.tabs.query({}).then(async tabs => {
        let concurrentCount = 0;
        const maxConcurrent = state.settings.maxConcurrentRefreshes;

        for (const tab of tabs) {
          if (!tab.id || !tab.url) continue;
          const rule = RuleEngine.match(tab.url, state.rules);
          if (rule && rule.id === message.ruleId) {
            while (concurrentCount >= maxConcurrent) {
              await new Promise(resolve => setTimeout(resolve, 100));
            }
            concurrentCount++;
            RefreshEngine.execute(tab.id, tab.url, rule).finally(() => {
              concurrentCount--;
            });
          }
        }
      });
    });
  } else if (message.action === 'trigger-refresh-all') {
    Storage.getState().then(state => {
      if (!state.settings.masterSwitch) return;
      chrome.tabs.query({}).then(async tabs => {
        let concurrentCount = 0;
        const maxConcurrent = state.settings.maxConcurrentRefreshes;

        for (const tab of tabs) {
          if (!tab.id || !tab.url) continue;
          const rule = RuleEngine.match(tab.url, state.rules);
          if (rule) {
            while (concurrentCount >= maxConcurrent) {
              await new Promise(resolve => setTimeout(resolve, 100));
            }
            concurrentCount++;
            RefreshEngine.execute(tab.id, tab.url, rule).finally(() => {
              concurrentCount--;
            });
          }
        }
      });
    });
  }
});

// Init
setupAutoRefresh();
Logger.log('Background service worker initialized');
