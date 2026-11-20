'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';

const LEVEL: Record<string, string> = { none: 'Chưa có báo giá nào, bạn có thể là người đầu tiên', low: 'Ít cạnh tranh', medium: 'Cạnh tranh vừa', high: 'Cạnh tranh cao' };

/** Số báo giá hiện có của việc (không lộ danh tính người gửi). */
export function CompetitionBadge({ jobId }: { jobId: string }) {
  const [c, setC] = useState<{ proposals: number; level: string } | null>(null);
  useEffect(() => { call<{ proposals: number; level: string }>('GET /jobs/{id}/competition', { params: { id: jobId } }).then(setC).catch(() => setC(null)); }, [jobId]);
  if (!c) return null;
  return <p className="text-sm text-text-secondary">{c.proposals} báo giá · {LEVEL[c.level] ?? c.level}</p>;
}
