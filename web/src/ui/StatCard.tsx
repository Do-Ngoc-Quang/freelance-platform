import type { ReactNode } from 'react';

const tones = {
  primary: 'bg-primary-soft text-on-primary-soft',
  accent: 'bg-accent-soft text-on-accent-soft',
  warning: 'bg-warning-soft text-on-warning-soft',
  success: 'bg-success-soft text-on-success-soft',
};

/** Ô số liệu cho trang tổng quan. */
export function StatCard({ label, value, icon, tone = 'primary', hint }: { label: string; value: ReactNode; icon: ReactNode; tone?: keyof typeof tones; hint?: string }) {
  return (
    <div className="flex items-start gap-4 rounded-xl border border-border-default bg-bg-surface p-5 shadow-sm">
      <span aria-hidden="true" className={`flex size-10 shrink-0 items-center justify-center rounded-lg [&_svg]:size-5 ${tones[tone]}`}>{icon}</span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-text-secondary">{label}</p>
        <p className="mt-1 truncate text-2xl font-semibold tabular-nums text-text-primary">{value}</p>
        {hint ? <p className="mt-1 text-xs text-text-secondary">{hint}</p> : null}
      </div>
    </div>
  );
}
