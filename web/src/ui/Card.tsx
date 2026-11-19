import type { HTMLAttributes } from 'react';

interface Props extends HTMLAttributes<HTMLDivElement> {
  /** interactive = nổi lên khi rê chuột (thẻ có liên kết phủ toàn thẻ). */
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const pads = { none: '', sm: 'p-4', md: 'p-5', lg: 'p-6 sm:p-8' };

export function Card({ className = '', interactive, padding = 'md', ...rest }: Props) {
  const hover = interactive ? 'relative transition-all duration-base hover:-translate-y-0.5 hover:border-primary hover:shadow-lg' : '';
  return <div className={`rounded-xl border border-border-default bg-bg-surface shadow-sm ${pads[padding]} ${hover} ${className}`} {...rest} />;
}

/** Tiêu đề khu vực trong thẻ: tiêu đề + mô tả + hành động bên phải. */
export function CardHeader({ title, description, action, as: H = 'h2', id }: { title: string; description?: string; action?: React.ReactNode; as?: 'h2' | 'h3'; id?: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <H id={id} className="text-base font-semibold text-text-primary">{title}</H>
        {description ? <p className="mt-1 text-sm text-text-secondary">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
