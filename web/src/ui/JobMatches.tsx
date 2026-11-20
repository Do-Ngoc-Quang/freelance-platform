'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { Card, CardHeader } from './Card';

interface M { id: string; full_name: string; headline: string; shared_skills: number }

/** Freelancer đang rảnh, hợp với việc này (chỉ chủ việc thấy). */
export function JobMatches({ jobId }: { jobId: string }) {
  const [items, setItems] = useState<M[]>([]);
  useEffect(() => { call<{ items: M[] }>('GET /jobs/{id}/matches', { params: { id: jobId } }).then((r) => setItems(r.items)).catch(() => setItems([])); }, [jobId]);
  if (!items.length) return null;
  return (
    <Card>
      <CardHeader title="Freelancer phù hợp" description="Đang rảnh và chưa báo giá cho việc này." />
      <ul className="flex flex-col gap-2 text-sm">
        {items.map((m) => (
          <li key={m.id}><Link href={`/freelancers/${m.id}`} className="font-medium text-primary hover:underline">{m.full_name}</Link><span className="block text-text-secondary">{m.headline} · {m.shared_skills} kỹ năng trùng</span></li>
        ))}
      </ul>
    </Card>
  );
}
