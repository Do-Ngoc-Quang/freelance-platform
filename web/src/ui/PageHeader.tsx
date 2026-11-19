import type { ReactNode } from 'react';

interface Props { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }

/** Đầu trang thống nhất: tiêu đề (h1), mô tả ngắn, hành động chính góc phải. */
export function PageHeader({ title, description, actions, eyebrow }: Props) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-2 text-sm font-medium text-text-secondary">{eyebrow}</div> : null}
        <h1 className="text-2xl font-semibold text-text-primary sm:text-3xl">{title}</h1>
        {description ? <p className="mt-2 max-w-prose text-base text-text-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
