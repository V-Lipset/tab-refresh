import React, { useRef, useState } from 'react';
import { ChevronDown, Download, ExternalLink, Upload } from 'lucide-react';
import { ToggleSwitch } from '../components/ToggleSwitch';
import { clampConcurrency, Storage } from '../core/storage';
import { Language, t } from '../i18n';
import { AppState, GlobalSettings, RefreshRule, ThemeMode, WidgetClickAction, WidgetVisibility } from '../types';

interface SettingsViewProps {
  settings: GlobalSettings;
  rules: RefreshRule[];
  lang: Language;
  onUpdateSettings: (patch: Partial<GlobalSettings>) => void;
  onImportState: (state: AppState) => Promise<void>;
  onOpenShortcuts: () => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  rules,
  lang,
  onUpdateSettings,
  onImportState,
  onOpenShortcuts,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<{ state: AppState; warnings: string[] } | null>(null);

  const handleExport = () => {
    const payload = JSON.stringify({ rules, settings }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tab-refresh-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify(t(lang, 'exportSuccess'));
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const parsed = Storage.parseImportPayload(content);
      if (!parsed.ok) {
        onNotify(
          t(lang, parsed.errorCode === 'invalidJson' ? 'importErrInvalidJson' : 'importErrInvalidSchema'),
          'error',
        );
        return;
      }
      setPendingImport({ state: parsed.state, warnings: parsed.warnings });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    const count = pendingImport.state.rules.length;
    await onImportState(pendingImport.state);
    setPendingImport(null);
    onNotify(t(lang, 'importSuccess', { count }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">{t(lang, 'navSettings')}</h1>
        <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{t(lang, 'settingsSubtitle')}</p>
      </div>

      {/* Execution & Scheduler Card */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">{t(lang, 'settingsExecutionTitle')}</h2>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{t(lang, 'settingsExecutionDesc')}</p>
        </div>
        <div className="divide-y divide-[var(--border-subtle)] px-5">
          <div className="flex items-center justify-between gap-4 py-4">
            <div>
              <label htmlFor="setting-master-switch" className="text-sm font-medium text-[var(--text-primary)]">
                {t(lang, 'masterSwitch')}
              </label>
              <p className="text-xs text-[var(--text-secondary)]">{t(lang, 'masterSwitchDesc')}</p>
            </div>
            <ToggleSwitch
              id="setting-master-switch"
              checked={settings.masterSwitch}
              onChange={(masterSwitch) => onUpdateSettings({ masterSwitch })}
              ariaLabel={t(lang, 'masterSwitch')}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <label htmlFor="setting-concurrency" className="text-sm font-medium text-[var(--text-primary)]">
                {t(lang, 'maxConcurrent')}
              </label>
              <p className="text-xs text-[var(--text-secondary)]">{t(lang, 'maxConcurrentDesc')}</p>
            </div>
            <input
              id="setting-concurrency"
              type="number"
              min={1}
              max={20}
              value={settings.maxConcurrentRefreshes}
              onChange={(e) => onUpdateSettings({ maxConcurrentRefreshes: clampConcurrency(e.target.value) })}
              className="w-24 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-right text-sm font-mono tabular-nums text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-4">
            <div>
              <label htmlFor="setting-debug-mode" className="text-sm font-medium text-[var(--text-primary)]">
                {t(lang, 'debugMode')}
              </label>
              <p className="text-xs text-[var(--text-secondary)]">{t(lang, 'debugModeDesc')}</p>
            </div>
            <ToggleSwitch
              id="setting-debug-mode"
              checked={settings.debugMode}
              onChange={(debugMode) => onUpdateSettings({ debugMode })}
              ariaLabel={t(lang, 'debugMode')}
            />
          </div>
        </div>
      </section>

      {/* Widget, Appearance & Shortcuts Card */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">{t(lang, 'settingsWidgetTitle')}</h2>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{t(lang, 'settingsWidgetDesc')}</p>
        </div>
        <div className="divide-y divide-[var(--border-subtle)] px-5">
          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <label htmlFor="setting-widget-visibility" className="text-sm font-medium text-[var(--text-primary)]">
                {t(lang, 'widgetVisibility')}
              </label>
              <p className="text-xs text-[var(--text-secondary)]">{t(lang, 'widgetVisibilityDesc')}</p>
            </div>
            <div className="relative min-w-[230px]">
              <select
                id="setting-widget-visibility"
                value={settings.widgetVisibility}
                onChange={(e) => onUpdateSettings({ widgetVisibility: e.target.value as WidgetVisibility })}
                className="w-full appearance-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pl-3 pr-8 text-sm text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
              >
                <option value="matched">{t(lang, 'widgetMatched')}</option>
                <option value="all">{t(lang, 'widgetAll')}</option>
                <option value="off">{t(lang, 'widgetOff')}</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <label htmlFor="setting-widget-click-action" className="text-sm font-medium text-[var(--text-primary)]">
                {t(lang, 'widgetClickAction')}
              </label>
              <p className="text-xs text-[var(--text-secondary)]">{t(lang, 'widgetClickActionDesc')}</p>
            </div>
            <div className="relative min-w-[230px]">
              <select
                id="setting-widget-click-action"
                value={settings.widgetClickAction}
                onChange={(e) => onUpdateSettings({ widgetClickAction: e.target.value as WidgetClickAction })}
                className="w-full appearance-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pl-3 pr-8 text-sm text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
              >
                <option value="refresh-current">{t(lang, 'widgetActionRefreshCurrent')}</option>
                <option value="refresh-rule">{t(lang, 'widgetActionRefreshRule')}</option>
                <option value="refresh-all">{t(lang, 'widgetActionRefreshAll')}</option>
                <option value="toggle-rule">{t(lang, 'widgetActionToggleRule')}</option>
                <option value="open-options">{t(lang, 'widgetActionOpenOptions')}</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <label htmlFor="setting-theme" className="text-sm font-medium text-[var(--text-primary)]">
              {t(lang, 'themeLabel')}
            </label>
            <div className="relative min-w-[160px]">
              <select
                id="setting-theme"
                value={settings.theme}
                onChange={(e) => onUpdateSettings({ theme: e.target.value as ThemeMode })}
                className="w-full appearance-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pl-3 pr-8 text-sm text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
              >
                <option value="system">{t(lang, 'themeSystem')}</option>
                <option value="light">{t(lang, 'themeLight')}</option>
                <option value="dark">{t(lang, 'themeDark')}</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <label htmlFor="setting-language" className="text-sm font-medium text-[var(--text-primary)]">
              {t(lang, 'languageLabel')}
            </label>
            <div className="relative min-w-[160px]">
              <select
                id="setting-language"
                value={settings.language}
                onChange={(e) => onUpdateSettings({ language: e.target.value as Language })}
                className="w-full appearance-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pl-3 pr-8 text-sm text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
              >
                <option value="zh">简体中文</option>
                <option value="en">English</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">{t(lang, 'shortcutLabel')}</p>
              <p className="text-xs text-[var(--text-secondary)]">{t(lang, 'shortcutDesc')}</p>
            </div>
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <span>{t(lang, 'openShortcuts')}</span>
              <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </button>
          </div>
        </div>
      </section>

      {/* Backup & Restore Card */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">{t(lang, 'settingsBackupTitle')}</h2>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{t(lang, 'settingsBackupDesc')}</p>
        </div>
        <div className="space-y-3 px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Download className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>{t(lang, 'exportConfig')}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Upload className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>{t(lang, 'importConfig')}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFilePick}
              className="sr-only"
              aria-label={t(lang, 'importConfig')}
            />
          </div>

          {pendingImport && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-100">
              <p className="font-medium">
                {t(lang, 'importConfirmMsg', { count: pendingImport.state.rules.length })}
              </p>
              {pendingImport.warnings.includes('clampedConcurrency') && (
                <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">{t(lang, 'importClampedNote')}</p>
              )}
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={confirmImport}
                  className="cursor-pointer rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {t(lang, 'confirmAction')}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingImport(null)}
                  className="cursor-pointer rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {t(lang, 'cancelAction')}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
