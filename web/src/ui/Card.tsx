import type { HTMLAttributes } from 'react';

export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-lg border border-border-default bg-bg-surface p-4 shadow-sm ${className}`} {...rest} />;
}
