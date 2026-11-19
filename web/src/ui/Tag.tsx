import Link from 'next/link';

const cls = 'inline-flex items-center rounded-md border border-border-default bg-bg-subtle px-2 py-1 text-xs font-medium text-text-secondary';

/** Nhãn kỹ năng. Có `href` thì thành liên kết lọc. */
export function Tag({ children, href }: { children: string; href?: string }) {
  if (href) return <Link href={href} className={`${cls} min-h-8 transition-colors duration-fast hover:border-primary hover:text-primary`}>{children}</Link>;
  return <span className={cls}>{children}</span>;
}

export function TagList({ items, label = 'Kỹ năng', hrefFor }: { items: string[]; label?: string; hrefFor?: (s: string) => string }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={label}>
      {items.map((s) => <li key={s}><Tag href={hrefFor?.(s)}>{s}</Tag></li>)}
    </ul>
  );
}
