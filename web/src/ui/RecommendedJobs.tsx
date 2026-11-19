'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { toCard, type JobRow } from '@/lib/jobs';
import { currentRole } from '@/lib/session';
import { JobCard } from './JobCard';

/** Việc gợi ý theo kỹ năng trong hồ sơ; chỉ hiện cho freelancer và khi có kết quả. */
export function RecommendedJobs() {
  const [items, setItems] = useState<(JobRow & { match_count: number })[]>([]);
  useEffect(() => {
    if (currentRole() !== 'freelancer') return;
    call<{ items: (JobRow & { match_count: number })[] }>('GET /jobs/recommended', { query: { limit: 3 } }).then((r) => setItems(r.items)).catch(() => setItems([]));
  }, []);
  if (!items.length) return null;
  return (
    <section aria-labelledby="recommended" className="mb-8">
      <h2 id="recommended" className="mb-3 text-lg font-semibold text-text-primary">Gợi ý cho bạn</h2>
      <p className="mb-3 text-sm text-text-secondary">Việc có kỹ năng trùng với hồ sơ của bạn và bạn chưa báo giá.</p>
      <div className="flex flex-col gap-4">{items.map((j) => <JobCard key={j.id} job={toCard(j)} />)}</div>
    </section>
  );
}
