import '../index.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Monitor, Moon, Settings2, SlidersHorizontal, Sun, Terminal } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { ToggleSwitch } from '../components/ToggleSwitch';
import { RefreshEngine } from '../core/refreshEngine';
import { RuleEngine } from '../core/ruleEngine';
import { DEFAULT_SETTINGS, Storage } from '../core/storage';
import { watchSystemTheme } from '../core/theme';
import { t } from '../i18n';
import { AppState, GlobalSettings, RefreshLog, RefreshRule, ThemeMode } from '../types';
import { LogsView } from './LogsView';
import { RulesView } from './RulesView';
import { SettingsView } from './SettingsView';

type TabKey = 'rules' | 'settings' | 'logs';

interface ToastState {
  id: number;
  message: string;
  tone: 'info' | 'error';
  undoAction?: () => void;
}

const OptionsApp: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('rules');
  const [rules, setRules] = useState<RefreshRule[]>([]);
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_SETTINGS);
  const [logs, setLogs] = useState<RefreshLog[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [syncState, setSyncState] = useState<'synced' | 'saving' | 'blocked'>('synced');
  const [userScriptsAvailable, setUserScriptsAvailable] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lang = settings.language;

  const showToast = (message: string, tone: 'info' | 'error' = 'info', undoAction?: () => void) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone, undoAction });
    toastTimerRef.current = setTimeout(() => setToast(null), undoAction ? 6000 : 3500);
  };

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      const [state, initialLogs, canRunUserScripts] = await Promise.all([
        Storage.getState(),
        Storage.getLogs(),
        typeof chrome !== 'undefined' && chrome.userScripts
          ? RefreshEngine.isUserScriptsAvailable()
          : Promise.resolve(true),
      ]);
      if (!active) return;
      setRules(state.rules);
      setSettings(state.settings);
      setLogs(initialLogs);
      setUserScriptsAvailable(canRunUserScripts);
      setLoaded(true);
    };
    loadAll();

    const unsubscribe = Storage.onChange((changes, area) => {
      if (area === 'local' && changes.logs) {
        Storage.getLogs().then(setLogs);
      }
      if (area === 'sync' && changes.settings?.newValue) {
        setSettings((prev) => ({ ...prev, ...(changes.settings.newValue as Partial<GlobalSettings>) }));
      }
    });

    const handleFocus = () => {
      if (typeof chrome !== 'undefined' && chrome.userScripts) {
        RefreshEngine.isUserScriptsAvailable().then(setUserScriptsAvailable);
      }
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('focus', handleFocus);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    return watchSystemTheme(settings.theme, () => {});
  }, [settings.theme]);

  const hasInvalidRules = useMemo(
    () => rules.some((rule) => !RuleEngine.validatePattern(rule.domain, rule.isRegex).valid),
    [rules],
  );

  const persistRules = (nextRules: RefreshRule[], immediate = false) => {
    setRules(nextRules);
    const invalid = nextRules.some((rule) => !RuleEngine.validatePattern(rule.domain, rule.isRegex).valid);
    if (invalid) {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setSyncState('blocked');
      return;
    }

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setSyncState('saving');

    const commit = async () => {
      await Storage.saveRules(nextRules);
      setSyncState('synced');
    };

    if (immediate) {
      commit();
    } else {
      saveTimerRef.current = setTimeout(commit, 400);
    }
  };

  const handleDeleteRule = (ruleId: string) => {
    const idx = rules.findIndex((r) => r.id === ruleId);
    if (idx === -1) return;
    const removed = rules[idx];
    const next = rules.filter((r) => r.id !== ruleId);
    persistRules(next, true);

    const displayName = removed.name?.trim() || removed.domain || t(lang, 'ruleDefaultName');
    showToast(t(lang, 'ruleDeletedToast', { name: displayName }), 'info', () => {
      setRules((current) => {
        const restored = [...current];
        restored.splice(Math.min(idx, restored.length), 0, removed);
        if (!restored.some((r) => !RuleEngine.validatePattern(r.domain, r.isRegex).valid)) {
          Storage.saveRules(restored).then(() => setSyncState('synced'));
        }
        return restored;
      });
      showToast(t(lang, 'ruleRestoredToast'));
    });
  };

  const handleUpdateSettings = async (patch: Partial<GlobalSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    setSyncState('saving');
    await Storage.saveSettings(next);
    setSyncState(hasInvalidRules ? 'blocked' : 'synced');
  };

  const handleImportState = async (state: AppState) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setRules(state.rules);
    setSettings(state.settings);
    setSyncState('saving');
    await Storage.saveState(state);
    setSyncState('synced');
  };

  const cycleTheme = () => {
    const order: ThemeMode[] = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(settings.theme) + 1) % order.length];
    handleUpdateSettings({ theme: next });
  };

  const sendBackgroundAction = (action: string) => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ action });
    }
  };

  const ThemeIcon = settings.theme === 'dark' ? Moon : settings.theme === 'light' ? Sun : Monitor;

  if (!loaded) {
    return <div className="min-h-screen bg-[var(--bg-canvas)]" />;
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Header */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandMark size={22} className="text-[var(--text-primary)]" />
            <span className="text-base font-semibold tracking-tight text-[var(--text-primary)]">{t(lang, 'appName')}</span>
            <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[11px] font-mono text-[var(--text-secondary)]">
              v1.1.0
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span
              aria-live="polite"
              className={`hidden rounded-md px-2 py-1 text-xs font-medium sm:inline-flex ${
                syncState === 'blocked'
                  ? 'bg-red-50 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                  : syncState === 'saving'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
              }`}
            >
              {syncState === 'blocked'
                ? t(lang, 'syncBlocked')
                : syncState === 'saving'
                  ? t(lang, 'syncSaving')
                  : t(lang, 'syncSynced')}
            </span>

            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`${t(lang, 'themeLabel')}: ${settings.theme}`}
              title={`${t(lang, 'themeLabel')}: ${settings.theme}`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <ThemeIcon className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {settings.theme === 'dark'
                  ? t(lang, 'themeDark')
                  : settings.theme === 'light'
                    ? t(lang, 'themeLight')
                    : t(lang, 'themeSystem')}
              </span>
            </button>

            <div className="flex items-center gap-2 border-l border-[var(--border-subtle)] pl-3">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {settings.masterSwitch ? t(lang, 'masterSwitchRunning') : t(lang, 'masterSwitchPaused')}
              </span>
              <ToggleSwitch
                size="sm"
                checked={settings.masterSwitch}
                onChange={(masterSwitch) => handleUpdateSettings({ masterSwitch })}
                ariaLabel={t(lang, 'masterSwitch')}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Shell */}
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 md:flex-row">
        <nav aria-label="Options navigation" className="flex shrink-0 gap-1 md:w-52 md:flex-col">
          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              activeTab === 'rules'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] ring-1 ring-[var(--border-subtle)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 shrink-0" />
              <span>{t(lang, 'navRules')}</span>
            </span>
            <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-xs font-mono tabular-nums text-[var(--text-secondary)]">
              {rules.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              activeTab === 'settings'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] ring-1 ring-[var(--border-subtle)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Settings2 className="h-4 w-4 shrink-0" />
            <span>{t(lang, 'navSettings')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('logs');
              Storage.getLogs().then(setLogs);
            }}
            className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              activeTab === 'logs'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] ring-1 ring-[var(--border-subtle)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="flex items-center gap-2">
              <Terminal className="h-4 w-4 shrink-0" />
              <span>{t(lang, 'navLogs')}</span>
            </span>
            {logs.length > 0 && (
              <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                {logs.length}
              </span>
            )}
          </button>
        </nav>

        <main className="min-w-0 flex-1 max-w-4xl">
          {activeTab === 'rules' && (
            <RulesView
              rules={rules}
              lang={lang}
              userScriptsAvailable={userScriptsAvailable}
              onChangeRules={persistRules}
              onDeleteRule={handleDeleteRule}
              onOpenExtensionDetails={() => sendBackgroundAction('open-extension-details')}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              rules={rules}
              lang={lang}
              onUpdateSettings={handleUpdateSettings}
              onImportState={handleImportState}
              onOpenShortcuts={() => sendBackgroundAction('open-shortcuts')}
              onNotify={(msg, tone) => showToast(msg, tone)}
            />
          )}

          {activeTab === 'logs' && (
            <LogsView
              logs={logs}
              lang={lang}
              onClearLogs={async () => {
                await Storage.clearLogs();
                setLogs([]);
                showToast(t(lang, 'logsClearedToast'));
              }}
            />
          )}
        </main>
      </div>

      {/* Live Toast Bar */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border px-4 py-2.5 text-sm shadow-lg ${
            toast.tone === 'error'
              ? 'border-red-400 bg-red-600 text-white'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
          }`}
        >
          <span>{toast.message}</span>
          {toast.undoAction && (
            <button
              type="button"
              onClick={() => {
                toast.undoAction?.();
                setToast(null);
              }}
              className="cursor-pointer rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              {t(lang, 'undo')}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<OptionsApp />);
}
