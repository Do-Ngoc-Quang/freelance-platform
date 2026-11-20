'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';

interface Summary { count: number; average: number; distribution: Record<string, number> }

/** Phân bố số sao của một người dùng; ẩn khi chưa có đánh giá. */
export function RatingBreakdown({ userId }: { userId: string }) {
  const [s, setS] = useState<Summary | null>(null);
  useEffect(() => { call<Summary>('GET /users/{id}/rating-summary', { params: { id: userId } }).then(setS).catch(() => setS(null)); }, [userId]);
  if (!s || s.count === 0) return null;
  return (
    <ul aria-label="Phân bố số sao" className="flex flex-col gap-1 text-xs text-text-secondary">
      {[5, 4, 3, 2, 1].map((n) => {
        const c = s.distribution[String(n)] ?? 0;
        return (
          <li key={n} className="flex items-center gap-2">
            <span className="w-10 shrink-0">{n} sao</span>
            <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-bg-subtle"><span className="block h-full bg-warning" style={{ width: `${(c / s.count) * 100}%` }} /></span>
            <span className="w-6 text-right tabular-nums">{c}</span>
          </li>
        );
      })}
    </ul>
  );
}
