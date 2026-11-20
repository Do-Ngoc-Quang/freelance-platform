'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';

interface Conv { contract_id: string; job_title: string; other_name: string; last_body: string; last_at: string; unread: number }

/** Hộp thư: mỗi hợp đồng một hội thoại, tin mới nhất và số tin chưa đọc. */
export function ConversationsView() {
  const [items, setItems] = useState<Conv[] | null>(null);
  useEffect(() => { call<{ items: Conv[] }>('GET /me/conversations').then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  if (!items) return <Skeleton className="h-40 w-full" />;
  if (!items.length) return <EmptyState title="Chưa có hội thoại" description="Hội thoại xuất hiện khi hợp đồng của bạn có tin nhắn." />;
  return (
    <ul className="flex flex-col gap-2">
      {items.map((c) => (
        <li key={c.contract_id}>
          <Link href={`/contracts/${c.contract_id}`} className="flex items-start gap-3 rounded-xl border border-border-default bg-bg-surface p-4 shadow-sm hover:border-primary">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium text-text-primary">{c.other_name} · {c.job_title}</span>
              <span className="block truncate text-sm text-text-secondary">{c.last_body}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1 text-xs text-text-secondary">
              {formatDate(c.last_at)}
              {c.unread > 0 && <span className="rounded-full bg-primary px-2 py-0.5 font-semibold text-on-primary">{c.unread} mới</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
