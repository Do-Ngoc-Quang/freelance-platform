import Link from 'next/link';

interface Props { page: number; totalPages: number; hrefFor: (page: number) => string }

const item = 'flex min-h-11 min-w-11 items-center justify-center rounded-lg px-3 text-sm font-medium';

export function Pagination({ page, totalPages, hrefFor }: Props) {
  if (totalPages <= 1) return null;
  const prev = page > 1;
  const next = page < totalPages;
  return (
    <nav aria-label="Phân trang" className="flex items-center justify-between gap-2">
      {prev ? (
        <Link href={hrefFor(page - 1)} className={`${item} border border-border-control bg-bg-surface text-text-primary hover:bg-bg-subtle`}>Trước</Link>
      ) : (
        <span aria-disabled="true" className={`${item} border border-border-default text-text-placeholder`}>Trước</span>
      )}
      <span className="text-sm text-text-secondary" aria-live="polite">Trang {page} / {totalPages}</span>
      {next ? (
        <Link href={hrefFor(page + 1)} className={`${item} border border-border-control bg-bg-surface text-text-primary hover:bg-bg-subtle`}>Sau</Link>
      ) : (
        <span aria-disabled="true" className={`${item} border border-border-default text-text-placeholder`}>Sau</span>
      )}
    </nav>
  );
}
