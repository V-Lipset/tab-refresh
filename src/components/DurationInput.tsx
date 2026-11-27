import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Language, t } from '../i18n';

export type DurationUnit = 'ms' | 's' | 'min';

interface DurationPreset {
  label: string;
  ms: number;
}

interface DurationInputProps {
  id: string;
  label: string;
  valueMs: number;
  onChangeMs: (ms: number) => void;
  lang: Language;
  presets: DurationPreset[];
  warnBelowMs?: number;
}

function inferUnit(ms: number): DurationUnit {
  if (ms >= 60_000 && ms % 60_000 === 0) return 'min';
  if (ms >= 1_000 && ms % 1_000 === 0) return 's';
  if (ms === 0) return 's';
  return 'ms';
}

function toDisplayValue(ms: number, unit: DurationUnit): string {
  if (ms <= 0) return '0';
  if (unit === 'min') return String(Number((ms / 60_000).toFixed(2)));
  if (unit === 's') return String(Number((ms / 1_000).toFixed(2)));
  return String(ms);
}

function unitMultiplier(unit: DurationUnit): number {
  if (unit === 'min') return 60_000;
  if (unit === 's') return 1_000;
  return 1;
}

export const DurationInput: React.FC<DurationInputProps> = ({
  id,
  label,
  valueMs,
  onChangeMs,
  lang,
  presets,
  warnBelowMs,
}) => {
  const [unit, setUnit] = useState<DurationUnit>(() => inferUnit(valueMs));
  const [draft, setDraft] = useState<string>(() => toDisplayValue(valueMs, inferUnit(valueMs)));

  useEffect(() => {
    setDraft(toDisplayValue(valueMs, unit));
  }, [valueMs, unit]);

  const handleNumberChange = (raw: string) => {
    setDraft(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      onChangeMs(0);
      return;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0) return;
    onChangeMs(Math.round(num * unitMultiplier(unit)));
  };

  const handleUnitChange = (nextUnit: DurationUnit) => {
    setUnit(nextUnit);
    setDraft(toDisplayValue(valueMs, nextUnit));
  };

  const handlePreset = (ms: number) => {
    const nextUnit = inferUnit(ms);
    setUnit(nextUnit);
    setDraft(toDisplayValue(ms, nextUnit));
    onChangeMs(ms);
  };

  const showLowWarning = Boolean(warnBelowMs && valueMs > 0 && valueMs < warnBelowMs);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-[var(--text-secondary)]">
          {label}
        </label>
        <div className="flex flex-wrap gap-1" role="group" aria-label={`${label} presets`}>
          {presets.map((preset) => {
            const active = valueMs === preset.ms;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => handlePreset(preset.ms)}
                className={`rounded-md px-2 py-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-stretch gap-2">
        <input
          id={id}
          type="number"
          min={0}
          step={unit === 'ms' ? 100 : 1}
          value={draft}
          onChange={(e) => handleNumberChange(e.target.value)}
          className="w-full min-w-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm font-mono tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30"
        />
        <div
          className="inline-flex shrink-0 overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)]"
          role="group"
          aria-label="Duration unit"
        >
          {(['ms', 's', 'min'] as const).map((u) => {
            const active = unit === u;
            const unitText = u === 'ms' ? t(lang, 'unitMs') : u === 's' ? t(lang, 'unitSec') : t(lang, 'unitMin');
            return (
              <button
                key={u}
                type="button"
                onClick={() => handleUnitChange(u)}
                className={`px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                {unitText}
              </button>
            );
          })}
        </div>
      </div>

      {showLowWarning && (
        <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{t(lang, 'intervalLowWarning')}</span>
        </p>
      )}
    </div>
  );
};
