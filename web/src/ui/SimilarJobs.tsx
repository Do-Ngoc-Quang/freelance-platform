'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';

interface Similar { id: string; title: string; budget_min: string | null; budget_max: string | null; shared_skills: number }

/** Việc đang mở có chung kỹ năng; ẩn hoàn toàn khi không có kết quả. */
export function SimilarJobs({ jobId }: { jobId: string }) {
  const [items, setItems] = useState<Similar[]>([]);
  useEffect(() => {
    call<{ items: Similar[] }>('GET /jobs/{id}/similar', { params: { id: jobId } }).then((r) => setItems(r.items)).catch(() => setItems([]));
  }, [jobId]);
  if (!items.length) return null;
  return (
    <Card>
      <CardHeader title="Việc tương tự" description="Có chung kỹ năng với việc này." />
      <ul className="flex flex-col gap-3 text-sm">
        {items.map((j) => (
          <li key={j.id}>
            <Link href={`/jobs/${j.id}`} className="font-medium text-primary hover:underline">{j.title}</Link>
            <p className="text-text-secondary">
              {j.budget_max != null ? <MoneyAmount amount={Number(j.budget_max)} /> : 'Thỏa thuận'} · {j.shared_skills} kỹ năng trùng
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
