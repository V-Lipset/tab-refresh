import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Globe,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { DurationInput } from '../components/DurationInput';
import { ToggleSwitch } from '../components/ToggleSwitch';
import { RuleEngine } from '../core/ruleEngine';
import { formatDurationCompact, formatIntervalSummary, Language, t } from '../i18n';
import { RefreshMode, RefreshRule, ScriptWorld } from '../types';

interface RulesViewProps {
  rules: RefreshRule[];
  lang: Language;
  userScriptsAvailable: boolean;
  onChangeRules: (nextRules: RefreshRule[], immediate?: boolean) => void;
  onDeleteRule: (ruleId: string) => void;
  onOpenExtensionDetails: () => void;
}

const MODE_OPTIONS: RefreshMode[] = ['reload', 'hard', 'dom', 'script'];

function formatPatternError(lang: Language, pattern: string, isRegex: boolean): string | null {
  const res = RuleEngine.validatePattern(pattern, isRegex);
  if (res.valid) return null;
  switch (res.errorCode) {
    case 'empty':
      return t(lang, 'patternErrEmpty');
    case 'whitespace':
      return t(lang, 'patternErrWhitespace');
    case 'invalidRegex':
      return t(lang, 'patternErrInvalidRegex', { detail: res.errorMessage ?? '' });
    default:
      return t(lang, 'patternErrInvalidPattern');
  }
}

export const RulesView: React.FC<RulesViewProps> = ({
  rules,
  lang,
  userScriptsAvailable,
  onChangeRules,
  onDeleteRule,
  onOpenExtensionDetails,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(() => rules[0]?.id ?? null);
  const [openAdvancedIds, setOpenAdvancedIds] = useState<Record<string, boolean>>({});
  const [openTabs, setOpenTabs] = useState<{ id?: number; title: string; url: string }[]>([]);
  const [customTestUrl, setCustomTestUrl] = useState('https://localhost:3000/dashboard');

  const refreshOpenTabs = () => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      chrome.tabs
        .query({})
        .then((tabs) => {
          const supported = tabs
            .filter((tab) => tab.url && RuleEngine.isSupportedUrl(tab.url))
            .map((tab) => ({
              id: tab.id,
              title: tab.title || tab.url || '',
              url: tab.url || '',
            }));
          setOpenTabs(supported);
        })
        .catch(() => setOpenTabs([]));
    } else {
      setOpenTabs([
        { id: 1, title: 'Local Vite App', url: 'http://localhost:3000/dashboard' },
        { id: 2, title: 'Admin Staging', url: 'https://staging.example.com/admin/users' },
      ]);
    }
  };

  useEffect(() => {
    refreshOpenTabs();
  }, [expandedId]);

  const handleAddRule = () => {
    const newRule = RuleEngine.createRule({
      domain: 'localhost:3000',
      mode: 'reload',
      enabled: true,
    });
    const next = [newRule, ...rules];
    onChangeRules(next, true);
    setExpandedId(newRule.id);
  };

  const updateRule = (id: string, patch: Partial<RefreshRule>, immediate = false) => {
    const next = rules.map((r) => (r.id === id ? { ...r, ...patch } : r));
    onChangeRules(next, immediate);
  };

  const moveRule = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= rules.length) return;
    const next = [...rules];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChangeRules(next, true);
  };

  const duplicateRule = (index: number) => {
    const source = rules[index];
    const copy = RuleEngine.createRule({
      ...source,
      id: undefined,
      name: source.name ? `${source.name} (Copy)` : '',
    });
    const next = [...rules];
    next.splice(index + 1, 0, copy);
    onChangeRules(next, true);
    setExpandedId(copy.id);
  };

  const usesScriptExecution = rules.some(
    (r) =>
      r.enabled &&
      (r.mode === 'script' || Boolean(r.beforeScript?.trim()) || Boolean(r.afterScript?.trim())),
  );

  const intervalPresets = [
    { label: t(lang, 'presetOff'), ms: 0 },
    { label: '1s', ms: 1_000 },
    { label: '5s', ms: 5_000 },
    { label: '30s', ms: 30_000 },
    { label: '1m', ms: 60_000 },
    { label: '5m', ms: 300_000 },
  ];

  const delayPresets = [
    { label: '0ms', ms: 0 },
    { label: '200ms', ms: 200 },
    { label: '1s', ms: 1_000 },
    { label: '3s', ms: 3_000 },
  ];

  const getModeLabel = (mode: RefreshMode) => {
    if (mode === 'reload') return t(lang, 'modeReload');
    if (mode === 'hard') return t(lang, 'modeHard');
    if (mode === 'dom') return t(lang, 'modeDom');
    return t(lang, 'modeScript');
  };

  const getModeHint = (mode: RefreshMode) => {
    if (mode === 'reload') return t(lang, 'modeReloadHint');
    if (mode === 'hard') return t(lang, 'modeHardHint');
    if (mode === 'dom') return t(lang, 'modeDomHint');
    return t(lang, 'modeScriptHint');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">{t(lang, 'rulesTitle')}</h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{t(lang, 'rulesSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={handleAddRule}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] dark:focus-visible:ring-blue-400"
        >
          <Plus className="h-4 w-4" />
          <span>{t(lang, 'addRule')}</span>
        </button>
      </div>

      {!userScriptsAvailable && usesScriptExecution && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-200"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t(lang, 'userScriptsDisabledBanner')}</span>
          </div>
          <button
            type="button"
            onClick={onOpenExtensionDetails}
            className="shrink-0 cursor-pointer rounded-md border border-amber-400 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-amber-600 dark:bg-amber-900/50 dark:text-amber-100 dark:hover:bg-amber-900"
          >
            {t(lang, 'openExtensionDetails')}
          </button>
        </div>
      )}

      {rules.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-14 text-center">
          <p className="text-base font-medium text-[var(--text-primary)]">{t(lang, 'emptyRulesTitle')}</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--text-secondary)]">{t(lang, 'emptyRulesDesc')}</p>
          <button
            type="button"
            onClick={handleAddRule}
            className="mt-5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
          >
            <Plus className="h-4 w-4" />
            <span>{t(lang, 'emptyRulesAction')}</span>
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          {rules.map((rule, index) => {
            const isExpanded = expandedId === rule.id;
            const patternError = formatPatternError(lang, rule.domain, rule.isRegex);
            const isAdvancedOpen = Boolean(openAdvancedIds[rule.id]);
            const intervalSummary = formatIntervalSummary(rule.interval ?? 0, lang);
            const delaySummary = rule.delay && rule.delay > 0
              ? t(lang, 'summaryDelay', { duration: formatDurationCompact(rule.delay, lang) })
              : '';
            const customMatched = customTestUrl ? RuleEngine.matchRule(customTestUrl, { ...rule, enabled: true }) : false;

            return (
              <div key={rule.id} className="transition-colors">
                <div className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-[var(--bg-muted)]/50">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => moveRule(index, -1)}
                      disabled={index === 0}
                      aria-label={t(lang, 'moveUp')}
                      title={t(lang, 'moveUp')}
                      className="rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveRule(index, 1)}
                      disabled={index === rules.length - 1}
                      aria-label={t(lang, 'moveDown')}
                      title={t(lang, 'moveDown')}
                      className="rounded p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <ToggleSwitch
                    size="sm"
                    checked={rule.enabled}
                    onChange={(enabled) => updateRule(rule.id, { enabled }, true)}
                    ariaLabel={`${rule.name || rule.domain || t(lang, 'ruleDefaultName')} - ${t(lang, 'enabledLabel')}`}
                  />

                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : rule.id)}
                    aria-expanded={isExpanded}
                    className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md py-0.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`truncate text-sm font-medium ${
                            rule.name?.trim() ? '' : 'font-mono'
                          } ${rule.enabled ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] line-through'}`}
                        >
                          {rule.name?.trim() || rule.domain || t(lang, 'ruleDefaultName')}
                        </span>
                        {rule.name?.trim() && (
                          <code className="max-w-[260px] truncate rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-xs font-mono text-[var(--text-secondary)]">
                            {rule.domain || '—'}
                          </code>
                        )}
                        {rule.isRegex && (
                          <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] font-mono text-[var(--text-secondary)]">
                            /.*/
                          </span>
                        )}
                        {patternError && (
                          <span className="inline-flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950/70 dark:text-red-300">
                            <AlertCircle className="h-3 w-3" />
                            <span>!</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-0.5 font-medium text-[var(--text-primary)]">
                        {getModeLabel(rule.mode)}
                      </span>
                      <span className="tabular-nums">{intervalSummary}</span>
                      {delaySummary && <span className="hidden tabular-nums sm:inline">· {delaySummary}</span>}
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => duplicateRule(index)}
                      aria-label={t(lang, 'duplicateRule')}
                      title={t(lang, 'duplicateRule')}
                      className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule.id)}
                      aria-label={t(lang, 'deleteRule')}
                      title={t(lang, 'deleteRule')}
                      className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : rule.id)}
                      aria-label={isExpanded ? t(lang, 'collapseRule') : t(lang, 'expandRule')}
                      className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-5 py-5 space-y-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label htmlFor={`rule-name-${rule.id}`} className="block text-xs font-medium text-[var(--text-secondary)]">
                          {t(lang, 'fieldRuleName')}
                        </label>
                        <input
                          id={`rule-name-${rule.id}`}
                          type="text"
                          value={rule.name ?? ''}
                          onChange={(e) => updateRule(rule.id, { name: e.target.value })}
                          placeholder={t(lang, 'fieldRuleNamePlaceholder')}
                          className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor={`rule-pattern-${rule.id}`} className="text-xs font-medium text-[var(--text-secondary)]">
                            {t(lang, 'fieldPattern')}
                          </label>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-[var(--text-secondary)]">{t(lang, 'fieldRegex')}</span>
                            <ToggleSwitch
                              size="sm"
                              checked={rule.isRegex}
                              onChange={(isRegex) => updateRule(rule.id, { isRegex })}
                              ariaLabel={t(lang, 'fieldRegex')}
                            />
                          </div>
                        </div>
                        <input
                          id={`rule-pattern-${rule.id}`}
                          type="text"
                          value={rule.domain}
                          onChange={(e) => updateRule(rule.id, { domain: e.target.value })}
                          placeholder={t(lang, 'fieldPatternPlaceholder')}
                          aria-invalid={Boolean(patternError)}
                          className={`w-full rounded-lg border px-3 py-1.5 text-sm font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 ${
                            patternError
                              ? 'border-red-500 bg-red-50/40 focus-visible:ring-red-500/30 dark:bg-red-950/20'
                              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] focus-visible:border-blue-600 focus-visible:ring-blue-600/30'
                          }`}
                        />
                        {patternError ? (
                          <p className="flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-300">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>{patternError}</span>
                          </p>
                        ) : (
                          <p className="text-xs text-[var(--text-muted)]">{t(lang, 'fieldPatternHelp')}</p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                      <span className="block text-xs font-medium text-[var(--text-secondary)]">{t(lang, 'fieldMode')}</span>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {MODE_OPTIONS.map((mode) => {
                          const active = rule.mode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => updateRule(rule.id, { mode }, true)}
                              className={`cursor-pointer rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                                active
                                  ? 'border-blue-600 bg-[var(--accent-soft)] text-[var(--accent-text)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                              }`}
                            >
                              {getModeLabel(mode)}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-xs text-[var(--text-secondary)]">{getModeHint(rule.mode)}</p>
                    </div>

                    {rule.mode === 'dom' && (
                      <div className="space-y-1.5">
                        <label htmlFor={`rule-selector-${rule.id}`} className="block text-xs font-medium text-[var(--text-secondary)]">
                          {t(lang, 'fieldSelector')}
                        </label>
                        <input
                          id={`rule-selector-${rule.id}`}
                          type="text"
                          value={rule.selector ?? ''}
                          onChange={(e) => updateRule(rule.id, { selector: e.target.value })}
                          placeholder={t(lang, 'fieldSelectorPlaceholder')}
                          className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
                        />
                        {!rule.selector?.trim() && (
                          <p className="text-xs text-amber-700 dark:text-amber-300">{t(lang, 'selectorRequiredHint')}</p>
                        )}
                      </div>
                    )}

                    {rule.mode === 'script' && (
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <label htmlFor={`rule-script-${rule.id}`} className="block text-xs font-medium text-[var(--text-secondary)]">
                            {t(lang, 'fieldScript')}
                          </label>
                          <textarea
                            id={`rule-script-${rule.id}`}
                            rows={4}
                            value={rule.script ?? ''}
                            onChange={(e) => updateRule(rule.id, { script: e.target.value })}
                            placeholder={t(lang, 'fieldScriptPlaceholder')}
                            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
                          />
                          {!rule.script?.trim() && (
                            <p className="text-xs text-amber-700 dark:text-amber-300">{t(lang, 'scriptRequiredHint')}</p>
                          )}
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
                          <div className="space-y-1.5">
                            <label htmlFor={`rule-world-${rule.id}`} className="block text-xs font-medium text-[var(--text-secondary)]">
                              {t(lang, 'fieldScriptWorld')}
                            </label>
                            <div className="relative">
                              <select
                                id={`rule-world-${rule.id}`}
                                value={rule.scriptWorld ?? 'MAIN'}
                                onChange={(e) => updateRule(rule.id, { scriptWorld: e.target.value as ScriptWorld }, true)}
                                className="w-full appearance-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pl-3 pr-8 text-sm text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
                              >
                                <option value="MAIN">{t(lang, 'worldMain')}</option>
                                <option value="ISOLATED">{t(lang, 'worldIsolated')}</option>
                              </select>
                              <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                            </div>
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">{t(lang, 'worldHelp')}</p>
                        </div>
                      </div>
                    )}

                    <div className="grid gap-5 border-t border-[var(--border-subtle)] pt-4 md:grid-cols-2">
                      <DurationInput
                        id={`rule-interval-${rule.id}`}
                        label={t(lang, 'fieldInterval')}
                        valueMs={rule.interval ?? 0}
                        onChangeMs={(interval) => updateRule(rule.id, { interval })}
                        lang={lang}
                        presets={intervalPresets}
                        warnBelowMs={500}
                      />
                      <DurationInput
                        id={`rule-delay-${rule.id}`}
                        label={t(lang, 'fieldDelay')}
                        valueMs={rule.delay ?? 0}
                        onChangeMs={(delay) => updateRule(rule.id, { delay })}
                        lang={lang}
                        presets={delayPresets}
                      />
                    </div>

                    <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                          <Globe className="h-3.5 w-3.5" />
                          <span>{t(lang, 'testMatchTitle')}</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="url"
                          aria-label={t(lang, 'testMatchTitle')}
                          value={customTestUrl}
                          onChange={(e) => setCustomTestUrl(e.target.value)}
                          placeholder={t(lang, 'testUrlPlaceholder')}
                          className="min-w-[220px] flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-mono text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
                        />
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                            customMatched
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {customMatched ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                          <span>{customMatched ? t(lang, 'testMatched') : t(lang, 'testUnmatched')}</span>
                        </span>
                      </div>

                      {openTabs.length > 0 ? (
                        <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                          {openTabs.slice(0, 5).map((tab, i) => {
                            const matched = RuleEngine.matchRule(tab.url, { ...rule, enabled: true });
                            return (
                              <div key={`${tab.id ?? i}-${tab.url}`} className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs">
                                <div className="min-w-0 flex-1">
                                  <span className="block truncate font-mono text-[var(--text-primary)]">{tab.url}</span>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ${
                                      matched
                                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                        : 'text-[var(--text-muted)]'
                                    }`}
                                  >
                                    {matched ? t(lang, 'testMatched') : t(lang, 'testUnmatched')}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateRule(rule.id, {
                                        domain: RuleEngine.extractHostPattern(tab.url),
                                        isRegex: false,
                                      })
                                    }
                                    className="cursor-pointer rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-text)] hover:bg-[var(--accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                                  >
                                    {t(lang, 'pickTabButton')}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--text-muted)]">{t(lang, 'noOpenTabs')}</p>
                      )}
                    </div>

                    <div className="border-t border-[var(--border-subtle)] pt-3">
                      <button
                        type="button"
                        onClick={() => setOpenAdvancedIds((prev) => ({ ...prev, [rule.id]: !prev[rule.id] }))}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                      >
                        {isAdvancedOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                        <span>{t(lang, 'advancedHooks')}</span>
                      </button>

                      {isAdvancedOpen && (
                        <div className="mt-3 space-y-3">
                          {rule.mode !== 'script' && (
                            <div className="space-y-1.5">
                              <label htmlFor={`rule-hook-world-${rule.id}`} className="block text-xs font-medium text-[var(--text-secondary)]">
                                {t(lang, 'fieldScriptWorld')}
                              </label>
                              <div className="relative max-w-xs">
                                <select
                                  id={`rule-hook-world-${rule.id}`}
                                  value={rule.scriptWorld ?? 'MAIN'}
                                  onChange={(e) => updateRule(rule.id, { scriptWorld: e.target.value as ScriptWorld }, true)}
                                  className="w-full appearance-none rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pl-3 pr-8 text-sm text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
                                >
                                  <option value="MAIN">{t(lang, 'worldMain')}</option>
                                  <option value="ISOLATED">{t(lang, 'worldIsolated')}</option>
                                </select>
                                <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
                              </div>
                            </div>
                          )}

                          <div className="grid gap-3 md:grid-cols-2">
                            <div className="space-y-1.5">
                              <label htmlFor={`rule-before-${rule.id}`} className="block text-xs font-medium text-[var(--text-secondary)]">
                                {t(lang, 'fieldBeforeScript')}
                              </label>
                              <textarea
                                id={`rule-before-${rule.id}`}
                                rows={3}
                                value={rule.beforeScript ?? ''}
                                onChange={(e) => updateRule(rule.id, { beforeScript: e.target.value })}
                                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label htmlFor={`rule-after-${rule.id}`} className="block text-xs font-medium text-[var(--text-secondary)]">
                                {t(lang, 'fieldAfterScript')}
                              </label>
                              <textarea
                                id={`rule-after-${rule.id}`}
                                rows={3}
                                value={rule.afterScript ?? ''}
                                onChange={(e) => updateRule(rule.id, { afterScript: e.target.value })}
                                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
