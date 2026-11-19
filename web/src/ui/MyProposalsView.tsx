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
import { ButtonLink } from './Button';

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
  if (items.length === 0) return <EmptyState title="Bạn chưa gửi proposal nào" description="Vào danh sách việc làm và gửi đề xuất cho việc phù hợp." action={<ButtonLink href="/jobs" variant="soft">Xem việc làm</ButtonLink>} />;
  return (
    <ul className="flex max-w-3xl flex-col gap-3">
      {items.map((p) => (
        <li key={p.id}><Card interactive className="group">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <Link href={`/jobs/${p.job_id}`} className="font-semibold text-text-primary after:absolute after:inset-0 after:rounded-xl group-hover:text-primary">{p.job_title}</Link>
            <StatusBadge kind="proposal" value={p.status} />
          </div>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-secondary">
            <span>Giá chào <MoneyAmount amount={Number(p.bid_amount)} className="font-semibold text-text-primary" /></span>
            <span>Gửi ngày {formatDate(p.created_at)}</span>
          </p>
          <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm text-text-secondary">{p.cover_letter}</p>
        </Card></li>
      ))}
    </ul>
  );
}
