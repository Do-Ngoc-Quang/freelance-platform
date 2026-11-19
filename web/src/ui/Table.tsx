import type { ReactNode } from 'react';

export interface Column<T> { key: string; header: string; cell: (row: T) => ReactNode; align?: 'left' | 'right' }

interface Props<T> { caption: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; empty?: ReactNode }

/** Bảng có chú thích cho trình đọc màn hình; cuộn ngang trên màn hình hẹp. */
export function Table<T>({ caption, columns, rows, rowKey, empty }: Props<T>) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  return (
    <div className="overflow-x-auto rounded-xl border border-border-default bg-bg-surface shadow-sm">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-bg-subtle text-xs uppercase tracking-wide text-text-secondary">
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`px-4 py-3 font-semibold ${c.align === 'right' ? 'text-right' : 'text-left'}`}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className="border-t border-border-default transition-colors duration-fast hover:bg-bg-subtle">
              {columns.map((c) => (
                <td key={c.key} className={`px-4 py-3 text-text-primary ${c.align === 'right' ? 'text-right' : 'text-left'}`}>{c.cell(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
