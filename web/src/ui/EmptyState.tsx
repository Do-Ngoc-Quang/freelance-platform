import type { ReactNode } from 'react';

interface Props { title: string; description?: string; action?: ReactNode }

export function EmptyState({ title, description, action }: Props) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-control bg-bg-surface p-8 text-center">
      <h2 className="text-lg font-semibold text-text-primary">{title}</h2>
      {description ? <p className="max-w-prose text-sm text-text-secondary">{description}</p> : null}
      {action}
    </div>
  );
}
