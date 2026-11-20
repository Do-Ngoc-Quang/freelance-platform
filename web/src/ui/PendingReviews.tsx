'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { Card, CardHeader } from './Card';

/** Hợp đồng đã xong mà bạn chưa đánh giá; ẩn khi không có. */
export function PendingReviews() {
  const [items, setItems] = useState<{ contract_id: string; job_title: string }[]>([]);
  useEffect(() => { call<{ items: typeof items }>('GET /me/reviews/pending').then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  if (!items.length) return null;
  return (
    <Card>
      <CardHeader title="Chờ bạn đánh giá" description={`${items.length} hợp đồng đã hoàn thành`} />
      <ul className="flex flex-col gap-2 text-sm">
        {items.slice(0, 5).map((i) => <li key={i.contract_id}><Link href={`/contracts/${i.contract_id}`} className="font-medium text-primary hover:underline">{i.job_title}</Link></li>)}
      </ul>
    </Card>
  );
}
