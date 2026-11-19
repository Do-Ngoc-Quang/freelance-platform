'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

interface Invite { id: string; job_id: string; job_title: string; job_status: string; message: string | null; created_at: string; proposed: boolean }

/** Lời mời báo giá mà freelancer nhận được từ khách hàng. */
export function InvitesView() {
  const [items, setItems] = useState<Invite[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { call<{ items: Invite[] }>('GET /invites').then((r) => setItems(r.items)).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ')); }, []);
  if (err) return <Toast kind="danger" message={err} />;
  if (!items) return <Skeleton className="h-32 w-full" />;
  if (!items.length) return <EmptyState title="Chưa có lời mời" description="Khi khách hàng mời bạn báo giá cho một việc, lời mời sẽ hiện ở đây." />;
  return (
    <Card padding="none" className="max-w-3xl"><ul className="divide-y divide-border-default">
      {items.map((i) => (
        <li key={i.id} className="px-5 py-4">
          <Link href={`/jobs/${i.job_id}`} className="font-semibold text-text-primary hover:text-primary hover:underline">{i.job_title}</Link>
          <p className="mt-0.5 text-sm text-text-secondary">Mời ngày {formatDate(i.created_at)} · {i.proposed ? 'Bạn đã gửi báo giá' : i.job_status === 'open' ? 'Chưa báo giá' : 'Việc không còn mở'}</p>
          {i.message && <p className="mt-2 whitespace-pre-wrap text-sm text-text-primary">{i.message}</p>}
        </li>
      ))}
    </ul></Card>
  );
}
