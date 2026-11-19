'use client';
import { useEffect, useState } from 'react';
import { applyTheme, readTheme, type ThemePref } from '@/lib/theme';
import { Monitor, Moon, Sun, type LucideIcon } from './icons';

const OPTIONS: Array<{ value: ThemePref; label: string; icon: LucideIcon }> = [
  { value: 'system', label: 'Theo hệ thống', icon: Monitor },
  { value: 'light', label: 'Sáng', icon: Sun },
  { value: 'dark', label: 'Tối', icon: Moon },
];

/**
 * Chọn giao diện. `segmented` = ba nút cạnh nhau (máy tính, chân trang);
 * `cycle` = một nút 44px bấm để chuyển lần lượt (thanh trên điện thoại).
 */
export function ThemeToggle({ variant = 'segmented', className = '' }: { variant?: 'segmented' | 'cycle'; className?: string }) {
  const [pref, setPref] = useState<ThemePref>('system');
  useEffect(() => setPref(readTheme()), []);
  const choose = (p: ThemePref) => { setPref(p); applyTheme(p); };

  if (variant === 'cycle') {
    const i = OPTIONS.findIndex((o) => o.value === pref);
    const cur = OPTIONS[i];
    const nxt = OPTIONS[(i + 1) % OPTIONS.length];
    const Icon = cur.icon;
    return (
      <button
        type="button"
        onClick={() => choose(nxt.value)}
        className={`flex size-11 items-center justify-center rounded-lg text-text-secondary transition-colors duration-fast hover:bg-bg-subtle hover:text-text-primary ${className}`}
      >
        <Icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
        <span className="sr-only">Giao diện: {cur.label}. Bấm để chuyển sang {nxt.label}</span>
      </button>
    );
  }

  return (
    <div role="radiogroup" aria-label="Giao diện" className={`inline-flex items-center gap-0.5 rounded-lg border border-border-default bg-bg-subtle p-0.5 ${className}`}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const on = pref === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            title={label}
            onClick={() => choose(value)}
            className={`flex size-8 items-center justify-center rounded-md transition-colors duration-fast ${
              on ? 'bg-bg-surface text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Icon aria-hidden="true" className="size-4" strokeWidth={1.75} />
            <span className="sr-only">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
