'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';

interface S { freelancers: number; clients: number; openJobs: number; completedContracts: number }

/** Số liệu tổng trên trang chủ; ẩn khi chưa tải được. */
export function PublicStats() {
  const [s, setS] = useState<S | null>(null);
  useEffect(() => { call<S>('GET /stats/public').then(setS).catch(() => setS(null)); }, []);
  if (!s) return null;
  const items: [string, number][] = [['Freelancer', s.freelancers], ['Khách hàng', s.clients], ['Việc đang mở', s.openJobs], ['Hợp đồng hoàn thành', s.completedContracts]];
  return (
    <dl className="mt-10 grid w-full max-w-2xl grid-cols-2 gap-4 sm:grid-cols-4">
      {items.map(([l, n]) => <div key={l} className="flex flex-col items-center"><dd className="text-2xl font-bold text-text-primary tabular-nums">{n}</dd><dt className="text-sm text-text-secondary">{l}</dt></div>)}
    </dl>
  );
}
