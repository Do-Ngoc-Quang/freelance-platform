'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { currentRole } from '@/lib/session';
import type { MyProposal } from '@/lib/types';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { MoneyAmount } from './MoneyAmount';
import { Skeleton } from './Skeleton';
import { StatusBadge } from './StatusBadge';
import { Toast } from './Toast';

/** Các proposal freelancer đã gửi, kèm trạng thái. */
export function MyProposalsView() {
  const [items, setItems] = useState<MyProposal[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (currentRole() !== 'freelancer') { setErr('Chỉ tài khoản freelancer đã đăng nhập mới có danh sách proposal.'); return; }
    call<MyProposal[]>('GET /proposals/mine').then(setItems)
      .catch((e) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'));
  }, []);
  if (err) return <Toast kind="danger" message={err} />;
  if (!items) return <Skeleton className="h-32 w-full" />;
  if (items.length === 0) return <EmptyState title="Bạn chưa gửi proposal nào" description="Vào danh sách việc làm và gửi đề xuất cho việc phù hợp." action={<Link href="/jobs" className="text-primary underline">Xem việc làm</Link>} />;
  return (
    <ul className="flex max-w-3xl flex-col gap-3">
      {items.map((p) => (
        <li key={p.id}><Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href={`/jobs/${p.job_id}`} className="font-medium text-primary underline">{p.job_title}</Link>
            <span className="flex items-center gap-3"><MoneyAmount amount={Number(p.bid_amount)} /><StatusBadge kind="proposal" value={p.status} /></span>
          </div>
          <p className="mt-1 text-sm text-text-secondary">Gửi ngày {formatDate(p.created_at)}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-text-secondary">{p.cover_letter}</p>
        </Card></li>
      ))}
    </ul>
  );
}
