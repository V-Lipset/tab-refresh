import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { RefreshCw } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { RuleEngine } from '../core/ruleEngine';
import { DEFAULT_SETTINGS, Storage } from '../core/storage';
import { resolveDarkTheme } from '../core/theme';
import { formatIntervalSummary, t, TranslationKey } from '../i18n';
import { RefreshBatchResult, RefreshRule, TabStatusPayload, ThemeMode, WidgetClickAction, WidgetVisibility } from '../types';
import widgetStyles from './widget.css?inline';

const HOST_ID = 'tab-refresh-widget-host';

function installSpaHistoryListeners(): void {
  const win = window as Window & { __tabRefreshHistoryHooked?: boolean };
  if (win.__tabRefreshHistoryHooked) return;
  win.__tabRefreshHistoryHooked = true;

  const notify = () => window.dispatchEvent(new Event('tab-refresh:urlchange'));

  const origPush = history.pushState.bind(history);
  const origReplace = history.replaceState.bind(history);

  history.pushState = function (...args) {
    const res = origPush(...args);
    notify();
    return res;
  };

  history.replaceState = function (...args) {
    const res = origReplace(...args);
    notify();
    return res;
  };
}

function getActionLabelKey(action: WidgetClickAction): TranslationKey {
  switch (action) {
    case 'refresh-rule':
      return 'widgetActionRefreshRule';
    case 'refresh-all':
      return 'widgetActionRefreshAll';
    case 'toggle-rule':
      return 'widgetActionToggleRule';
    case 'open-options':
      return 'widgetActionOpenOptions';
    default:
      return 'widgetActionRefreshCurrent';
  }
}

const FloatingButton: React.FC = () => {
  const [status, setStatus] = useState<TabStatusPayload | null>(null);
  const [visibility, setVisibility] = useState<WidgetVisibility>(DEFAULT_SETTINGS.widgetVisibility);
  const [clickAction, setClickAction] = useState<WidgetClickAction>(DEFAULT_SETTINGS.widgetClickAction);
  const [lang, setLang] = useState<'en' | 'zh'>(DEFAULT_SETTINGS.language);
  const [theme, setTheme] = useState<ThemeMode>(DEFAULT_SETTINGS.theme);
  const [isDark, setIsDark] = useState<boolean>(() => resolveDarkTheme(DEFAULT_SETTINGS.theme));
  const [pausedRuleSnapshot, setPausedRuleSnapshot] = useState<RefreshRule | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const portRef = useRef<chrome.runtime.Port | null>(null);
  const toggledRuleIdRef = useRef<string | null>(null);

  const syncStatus = useCallback(async () => {
    try {
      const [state, res] = await Promise.all([
        Storage.getState(),
        chrome.runtime.sendMessage({ action: 'get-tab-status' }) as Promise<{
          success: boolean;
          status?: TabStatusPayload;
        }>,
      ]);

      setVisibility(state.settings.widgetVisibility);
      setClickAction(state.settings.widgetClickAction);
      setLang(state.settings.language);
      setTheme(state.settings.theme);
      setIsDark(resolveDarkTheme(state.settings.theme));

      if (res?.success && res.status) {
        setStatus(res.status);
        if (res.status.matchedRule) {
          toggledRuleIdRef.current = null;
          setPausedRuleSnapshot(null);
        } else if (toggledRuleIdRef.current) {
          const pausedRule = state.rules.find((r) => r.id === toggledRuleIdRef.current);
          if (pausedRule && RuleEngine.matchRule(window.location.href, { ...pausedRule, enabled: true })) {
            setPausedRuleSnapshot(pausedRule);
          } else {
            toggledRuleIdRef.current = null;
            setPausedRuleSnapshot(null);
          }
        }
      }
    } catch {
      // Extension context may be reloading
    }
  }, []);

  useEffect(() => {
    installSpaHistoryListeners();
    syncStatus();

    const onUrlChange = () => syncStatus();
    window.addEventListener('tab-refresh:urlchange', onUrlChange);
    window.addEventListener('popstate', onUrlChange);
    window.addEventListener('hashchange', onUrlChange);

    const unsubscribe = Storage.onChange(() => {
      syncStatus();
    });

    const mql = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onSystemThemeChange = () => {
      setIsDark((prev) => (theme === 'system' ? resolveDarkTheme('system') : prev));
    };
    mql?.addEventListener('change', onSystemThemeChange);

    return () => {
      window.removeEventListener('tab-refresh:urlchange', onUrlChange);
      window.removeEventListener('popstate', onUrlChange);
      window.removeEventListener('hashchange', onUrlChange);
      mql?.removeEventListener('change', onSystemThemeChange);
      unsubscribe();
    };
  }, [syncStatus, theme]);

  // Keep MV3 service worker awake only when this tab runs an active sub-30s auto-refresh rule.
  useEffect(() => {
    const interval = status?.matchedRule?.interval ?? 0;
    const needsKeepAlive = Boolean(status?.masterSwitch && status?.matchedRule?.enabled && interval > 0 && interval < 30_000);

    if (!needsKeepAlive) {
      if (portRef.current) {
        portRef.current.disconnect();
        portRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const connect = () => {
      if (cancelled || portRef.current) return;
      try {
        const port = chrome.runtime.connect({ name: 'tab-refresh-keepalive' });
        portRef.current = port;
        port.onDisconnect.addListener(() => {
          portRef.current = null;
          if (!cancelled) {
            setTimeout(connect, 1000);
          }
        });
      } catch {
        // Ignore if runtime unavailable
      }
    };

    connect();
    return () => {
      cancelled = true;
      portRef.current?.disconnect();
      portRef.current = null;
    };
  }, [status?.masterSwitch, status?.matchedRule?.id, status?.matchedRule?.enabled, status?.matchedRule?.interval]);

  const effectiveRule = status?.matchedRule ?? pausedRuleSnapshot ?? undefined;

  if (visibility === 'off' || !status) {
    return null;
  }

  if (visibility === 'matched' && !effectiveRule) {
    return null;
  }

  const isMatchedActive = Boolean(status.masterSwitch && status.matchedRule?.enabled);
  const dotClass = isMatchedActive
    ? 'tr-dot tr-dot-active'
    : effectiveRule
      ? 'tr-dot tr-dot-paused'
      : 'tr-dot';

  const showFeedback = (text: string) => {
    setFeedback(text);
    setTimeout(() => setFeedback((prev) => (prev === text ? null : prev)), 2500);
  };

  const handlePrimaryClick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      switch (clickAction) {
        case 'refresh-current': {
          const res = (await chrome.runtime.sendMessage({
            action: 'refresh-current',
            tabId: status.tabId,
            url: window.location.href,
            fallbackReload: true,
          })) as { success: boolean; error?: string };
          if (res.success) {
            showFeedback(t(lang, 'popupActionOk'));
          } else {
            showFeedback(res.error || 'Error');
          }
          break;
        }

        case 'refresh-rule': {
          if (!status.matchedRule) {
            showFeedback(t(lang, 'widgetUnmatchedShort'));
            break;
          }
          const res = (await chrome.runtime.sendMessage({
            action: 'refresh-rule-pages',
            ruleId: status.matchedRule.id,
          })) as { success: boolean; error?: string } & Partial<RefreshBatchResult>;
          showFeedback(
            res.success
              ? t(lang, 'popupBatchSummary', {
                  triggered: res.triggered ?? 0,
                  succeeded: res.succeeded ?? 0,
                  failed: res.failed ?? 0,
                })
              : res.error || t(lang, 'widgetStatusPaused'),
          );
          break;
        }

        case 'refresh-all': {
          const res = (await chrome.runtime.sendMessage({
            action: 'trigger-refresh-all',
          })) as { success: boolean; error?: string } & Partial<RefreshBatchResult>;
          showFeedback(
            res.success
              ? t(lang, 'popupBatchSummary', {
                  triggered: res.triggered ?? 0,
                  succeeded: res.succeeded ?? 0,
                  failed: res.failed ?? 0,
                })
              : res.error || t(lang, 'widgetStatusPaused'),
          );
          break;
        }

        case 'toggle-rule': {
          const target = status.matchedRule ?? pausedRuleSnapshot;
          if (!target) {
            showFeedback(t(lang, 'widgetUnmatchedShort'));
            break;
          }
          const state = await Storage.getState();
          const nextEnabled = !target.enabled;
          if (!nextEnabled) {
            toggledRuleIdRef.current = target.id;
            setPausedRuleSnapshot({ ...target, enabled: false });
          } else {
            toggledRuleIdRef.current = null;
            setPausedRuleSnapshot(null);
          }
          const nextRules = state.rules.map((r) => (r.id === target.id ? { ...r, enabled: nextEnabled } : r));
          await Storage.saveRules(nextRules);
          await syncStatus();
          showFeedback(t(lang, nextEnabled ? 'widgetRuleEnabledMsg' : 'widgetRulePausedMsg'));
          break;
        }

        case 'open-options': {
          await chrome.runtime.sendMessage({ action: 'open-options' });
          break;
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const ruleSummary = effectiveRule
    ? `${effectiveRule.name?.trim() || effectiveRule.domain} (${effectiveRule.mode} · ${
        effectiveRule.enabled ? formatIntervalSummary(effectiveRule.interval ?? 0, lang) : t(lang, 'widgetStatusPaused')
      })`
    : t(lang, 'widgetUnmatchedShort');
  const actionLabel = t(lang, getActionLabelKey(clickAction));
  const tooltipText = `${t(lang, 'appName')} · ${ruleSummary}\n${actionLabel}`;

  return (
    <div className={`tr-root ${isDark ? 'tr-dark' : ''}`}>
      <div className="tr-fab-wrap">
        {feedback && (
          <div className="tr-toast" role="status" aria-live="polite">
            {feedback}
          </div>
        )}

        <div className="tr-fab-slot">
          <button
            type="button"
            className="tr-fab"
            disabled={busy}
            onClick={handlePrimaryClick}
            title={tooltipText}
            aria-label={tooltipText}
          >
            {busy ? <RefreshCw size={18} className="tr-spin" /> : <BrandMark size={20} />}
          </button>
          <span className={dotClass} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
};

function mountWidget(): void {
  if (!RuleEngine.isSupportedUrl(window.location.href)) return;
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  (document.body || document.documentElement).appendChild(host);

  const shadowRoot = host.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = widgetStyles;
  shadowRoot.appendChild(styleEl);

  const appContainer = document.createElement('div');
  shadowRoot.appendChild(appContainer);

  createRoot(appContainer).render(<FloatingButton />);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountWidget, { once: true });
} else {
  mountWidget();
}
