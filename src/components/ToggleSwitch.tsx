import React from 'react';

interface ToggleSwitchProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  id,
  checked,
  onChange,
  ariaLabel,
  size = 'md',
  disabled = false,
}) => {
  const trackSize = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11';
  const thumbSize = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const thumbTranslate =
    size === 'sm' ? (checked ? 'translate-x-4' : 'translate-x-1') : checked ? 'translate-x-5' : 'translate-x-1';

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      className={`relative inline-flex shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-blue-400 ${trackSize} ${
        checked
          ? 'border-blue-600 bg-blue-600 dark:border-blue-500 dark:bg-blue-600'
          : 'border-[var(--border-strong)] bg-[var(--bg-subtle)]'
      }`}
    >
      <span
        className={`pointer-events-none inline-block transform rounded-full bg-white shadow-xs transition-transform ${thumbSize} ${thumbTranslate}`}
      />
    </button>
  );
};
