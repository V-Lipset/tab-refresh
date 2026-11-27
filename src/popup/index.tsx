import '../index.css';
import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Check,
  ExternalLink,
  Keyboard,
  Layers,
  Plus,
  RefreshCw,
  Settings,
  XCircle,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { ToggleSwitch } from '../components/ToggleSwitch';
import { RuleEngine } from '../core/ruleEngine';
import { DEFAULT_SETTINGS, Storage } from '../core/storage';
import { watchSystemTheme } from '../core/theme';
import { formatIntervalSummary, t } from '../i18n';
import { RefreshBatchResult, RefreshRule, TabStatusPayload } from '../types';

const isExtensionRuntime = typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id && chrome.runtime?.sendMessage);

function sendRuntimeMessage<T>(payload: Record<string, unknown>): Promise<T> {
  return chrome.runtime.sendMessage(payload) as Promise<T>;
}

const PopupApp: React.FC = () => {
  const [status, setStatus] = useState<TabStatusPayload | null>(null);
  const [rules, setRules] = useState<RefreshRule[]>([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [busyAction, setBusyAction] = useState<'current' | 'rule' | 'all' | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  const lang = settings.language;

  const loadPopupData = useCallback(async () => {
    const appState = await Storage.getState();
    setRules(appState.rules);
    setSettings(appState.settings);

    if (isExtensionRuntime) {
      try {
        const res = await sendRuntimeMessage<{ success: boolean; status?: TabStatusPayload }>({
          action: 'get-tab-status',
        });
        if (res?.success && res.status) {
          setStatus(res.status);
          return;
        }
      } catch {
        // Fallback below if worker woke mid-call
      }
    }

    const previewUrl = window.location.href;
    const hostPattern = RuleEngine.extractHostPattern(previewUrl);
    const matchedRule = RuleEngine.match(previewUrl, appState.rules);
    setStatus({
      tabId: 1,
      url: previewUrl,
      hostPattern,
      masterSwitch: appState.settings.masterSwitch,
      matchedRule,
      ruleMatchedTabCount: matchedRule ? 1 : 0,
      totalMatchedTabCount: appState.rules.some((r) => r.enabled) ? 1 : 0,
      userScriptsAvailable: true,
    });
  }, []);

  useEffect(() => {
    loadPopupData();
    const unsubscribe = Storage.onChange(() => {
      loadPopupData();
    });
    return unsubscribe;
  }, [loadPopupData]);

  useEffect(() => {
    return watchSystemTheme(settings.theme, () => {});
  }, [settings.theme]);

  const showNotice = (text: string, tone: 'success' | 'error' = 'success') => {
    setFeedback({ text, tone });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const handleToggleMaster = async (masterSwitch: boolean) => {
    const next = { ...settings, masterSwitch };
    setSettings(next);
    await Storage.saveSettings(next);
    await loadPopupData();
  };

  const handleToggleRule = async (ruleId: string, enabled: boolean) => {
    const next = rules.map((r) => (r.id === ruleId ? { ...r, enabled } : r));
    setRules(next);
    await Storage.saveRules(next);
    await loadPopupData();
  };

  const handleQuickAddRule = async () => {
    if (!status?.hostPattern) return;
    const newRule = RuleEngine.createRule({
      domain: status.hostPattern,
      mode: 'reload',
      enabled: true,
    });
    const next = [newRule, ...rules];
    setRules(next);
    await Storage.saveRules(next);
    await loadPopupData();
    showNotice(t(lang, 'popupQuickRuleAdded', { host: status.hostPattern }));
  };

  const handleRefreshCurrent = async () => {
    if (!status) return;
    setBusyAction('current');
    try {
      if (isExtensionRuntime) {
        const res = await sendRuntimeMessage<{ success: boolean; error?: string }>({
          action: 'refresh-current',
          tabId: status.tabId,
          url: status.url,
        });
        if (res.success) {
          showNotice(t(lang, 'popupActionOk'));
        } else {
          showNotice(res.error || 'Failed', 'error');
        }
      } else {
        showNotice(t(lang, 'popupActionOk'));
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshRulePages = async () => {
    if (!status?.matchedRule) return;
    setBusyAction('rule');
    try {
      if (isExtensionRuntime) {
        const res = await sendRuntimeMessage<{ success: boolean; error?: string } & Partial<RefreshBatchResult>>({
          action: 'refresh-rule-pages',
          ruleId: status.matchedRule.id,
        });
        if (res.success) {
          showNotice(
            t(lang, 'popupBatchSummary', {
              triggered: res.triggered ?? 0,
              succeeded: res.succeeded ?? 0,
              failed: res.failed ?? 0,
            }),
            (res.failed ?? 0) > 0 ? 'error' : 'success',
          );
        } else {
          showNotice(res.error || t(lang, 'popupAllPausedHint'), 'error');
        }
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshAll = async () => {
    setBusyAction('all');
    try {
      if (isExtensionRuntime) {
        const res = await sendRuntimeMessage<{ success: boolean; error?: string } & Partial<RefreshBatchResult>>({
          action: 'trigger-refresh-all',
        });
        if (res.success) {
          showNotice(
            t(lang, 'popupBatchSummary', {
              triggered: res.triggered ?? 0,
              succeeded: res.succeeded ?? 0,
              failed: res.failed ?? 0,
            }),
            (res.failed ?? 0) > 0 ? 'error' : 'success',
          );
        } else {
          showNotice(res.error || t(lang, 'popupAllPausedHint'), 'error');
        }
      } else {
        showNotice(t(lang, 'popupBatchSummary', { triggered: 1, succeeded: 1, failed: 0 }));
      }
    } finally {
      setBusyAction(null);
    }
  };

  const openOptions = () => {
    if (isExtensionRuntime) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open('./options.html', '_blank');
    }
  };

  const openShortcuts = () => {
    if (isExtensionRuntime) {
      sendRuntimeMessage({ action: 'open-shortcuts' });
    }
  };

  const urlSupported = status?.url ? RuleEngine.isSupportedUrl(status.url) : false;
  const matchedRule = status?.matchedRule;

  return (
    <div className="w-[340px] bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
        <div className="flex items-center gap-2">
          <BrandMark size={18} className="text-[var(--text-primary)]" />
          <h1 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">{t(lang, 'appName')}</h1>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span
              className={`text-xs font-medium ${
                settings.masterSwitch
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              {settings.masterSwitch ? t(lang, 'masterSwitchRunning') : t(lang, 'masterSwitchPaused')}
            </span>
            <ToggleSwitch
              size="sm"
              checked={settings.masterSwitch}
              onChange={handleToggleMaster}
              ariaLabel={t(lang, 'masterSwitch')}
            />
          </div>

          <button
            type="button"
            onClick={openOptions}
            aria-label={t(lang, 'popupOpenOptions')}
            title={t(lang, 'popupOpenOptions')}
            className="cursor-pointer rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="space-y-3 p-3.5">
        {/* Active Tab Context Card */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-3">
          {!urlSupported ? (
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--text-secondary)]">{t(lang, 'popupSubtitleUnsupported')}</p>
              <p className="text-xs text-[var(--text-muted)]">{t(lang, 'popupUnsupportedDesc')}</p>
            </div>
          ) : matchedRule ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      {t(lang, 'popupSubtitleMatched')}
                    </span>
                  </div>
                  <p className={`truncate text-sm font-semibold text-[var(--text-primary)] ${matchedRule.name?.trim() ? '' : 'font-mono'}`}>
                    {matchedRule.name?.trim() || matchedRule.domain}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    {matchedRule.name?.trim() && (
                      <code className="truncate rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono">
                        {matchedRule.domain}
                      </code>
                    )}
                    <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[var(--accent-text)]">
                      {matchedRule.mode}
                    </span>
                    <span className="tabular-nums">
                      {formatIntervalSummary(matchedRule.interval ?? 0, lang)}
                    </span>
                  </div>
                </div>
                <ToggleSwitch
                  size="sm"
                  checked={matchedRule.enabled}
                  onChange={(enabled) => handleToggleRule(matchedRule.id, enabled)}
                  ariaLabel={t(lang, 'enabledLabel')}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleRefreshCurrent}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'current' ? 'animate-spin' : ''}`} />
                  <span>{t(lang, 'popupRefreshCurrent')}</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null || !settings.masterSwitch}
                  onClick={handleRefreshRulePages}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] tabular-nums transition-colors hover:bg-[var(--bg-muted)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{t(lang, 'popupRefreshRulePages', { count: status?.ruleMatchedTabCount ?? 0 })}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-2.5">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">{t(lang, 'popupSubtitleUnmatched')}</p>
                <p className="mt-0.5 truncate font-mono text-xs text-[var(--text-primary)]">
                  {status?.hostPattern || status?.url}
                </p>
              </div>
              {status?.hostPattern && (
                <button
                  type="button"
                  onClick={handleQuickAddRule}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-muted)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="truncate">{t(lang, 'popupQuickAdd', { host: status.hostPattern })}</span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Global Refresh CTA */}
        <div className="space-y-1.5">
          <button
            type="button"
            disabled={
              busyAction !== null ||
              !settings.masterSwitch ||
              (status?.totalMatchedTabCount ?? 0) === 0
            }
            onClick={handleRefreshAll}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2.5 text-sm font-medium text-white tabular-nums transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]"
          >
            <RefreshCw className={`h-4 w-4 ${busyAction === 'all' ? 'animate-spin' : ''}`} />
            <span>{t(lang, 'popupRefreshAll', { count: status?.totalMatchedTabCount ?? 0 })}</span>
          </button>

          {!settings.masterSwitch ? (
            <p className="text-center text-[11px] text-[var(--text-muted)]">{t(lang, 'popupAllPausedHint')}</p>
          ) : (status?.totalMatchedTabCount ?? 0) === 0 ? (
            <p className="text-center text-[11px] text-[var(--text-muted)]">{t(lang, 'popupNoMatchedTabsHint')}</p>
          ) : null}
        </div>

        {/* Live Action Feedback */}
        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
              feedback.tone === 'error'
                ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-700/60 dark:bg-red-950/60 dark:text-red-200'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-200'
            }`}
          >
            {feedback.tone === 'error' ? (
              <XCircle className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Check className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">{feedback.text}</span>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
        <button
          type="button"
          onClick={openShortcuts}
          className="inline-flex cursor-pointer items-center gap-1 hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          <Keyboard className="h-3.5 w-3.5" />
          <span>{t(lang, 'popupShortcutHint', { key: 'Alt+R' })}</span>
        </button>

        <button
          type="button"
          onClick={openOptions}
          className="inline-flex cursor-pointer items-center gap-1 font-medium text-[var(--accent-text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          <span>{t(lang, 'popupOpenOptions')}</span>
          <ExternalLink className="h-3 w-3" />
        </button>
      </footer>
    </div>
  );
};

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<PopupApp />);
}
