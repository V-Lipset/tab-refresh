import React, { useMemo, useState } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import { Language, t } from '../i18n';
import { RefreshLog, RefreshMode } from '../types';

interface LogsViewProps {
  logs: RefreshLog[];
  lang: Language;
  onClearLogs: () => Promise<void>;
}

export const LogsView: React.FC<LogsViewProps> = ({ logs, lang, onClearLogs }) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'error'>('all');
  const [modeFilter, setModeFilter] = useState<'all' | RefreshMode>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const filteredLogs = useMemo(() => {
    return logs.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (modeFilter !== 'all' && entry.mode !== modeFilter) return false;
      return true;
    });
  }, [logs, statusFilter, modeFilter]);

  const handleClear = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 4000);
      return;
    }
    setConfirmClear(false);
    await onClearLogs();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">{t(lang, 'logsTitle')}</h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{t(lang, 'logsSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <select
              aria-label={t(lang, 'logsFilterStatus')}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'success' | 'error')}
              className="appearance-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pl-3 pr-8 text-xs font-medium text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
            >
              <option value="all">{t(lang, 'logsFilterStatus')}: {t(lang, 'logsAll')}</option>
              <option value="success">{t(lang, 'logsSuccess')}</option>
              <option value="error">{t(lang, 'logsError')}</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
          </div>

          <div className="relative">
            <select
              aria-label={t(lang, 'logsFilterMode')}
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as 'all' | RefreshMode)}
              className="appearance-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pl-3 pr-8 text-xs font-medium text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
            >
              <option value="all">{t(lang, 'logsFilterMode')}: {t(lang, 'logsAll')}</option>
              <option value="reload">reload</option>
              <option value="hard">hard</option>
              <option value="dom">dom</option>
              <option value="script">script</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
          </div>

          <button
            type="button"
            disabled={logs.length === 0}
            onClick={handleClear}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              confirmClear
                ? 'border-red-500 bg-red-600 text-white hover:bg-red-700'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{confirmClear ? t(lang, 'confirmClearLogs') : t(lang, 'clearLogs')}</span>
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {filteredLogs.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-[var(--text-secondary)]">
            {t(lang, 'logsEmpty')}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] max-h-[600px] overflow-y-auto">
            {filteredLogs.map((log) => (
              <div key={log.id} className="px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour12: false })}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                      log.status === 'success'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                        : 'bg-red-50 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                    }`}
                  >
                    {log.status}
                  </span>
                  <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                    {log.mode}
                  </span>
                  {log.ruleName && (
                    <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-text)]">
                      {log.ruleName}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate font-mono text-[var(--text-secondary)]" title={log.url}>
                    {log.url}
                  </span>
                </div>
                {log.error && (
                  <p className="mt-1.5 rounded bg-red-50 px-2.5 py-1.5 font-mono text-[11px] text-red-800 dark:bg-red-950/50 dark:text-red-200">
                    {log.error}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
