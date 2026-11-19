import type { ReactNode } from 'react';
import { Inbox } from './icons';

interface Props { title: string; description?: string; action?: ReactNode; icon?: ReactNode }

export function EmptyState({ title, description, action, icon }: Props) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border-control bg-bg-surface px-6 py-10 text-center">
      <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft [&_svg]:size-6">
        {icon ?? <Inbox />}
      </span>
      <h2 className="text-base font-semibold text-text-primary">{title}</h2>
      {description ? <p className="max-w-prose text-sm text-text-secondary">{description}</p> : null}
      {action}
    </div>
  );
}
