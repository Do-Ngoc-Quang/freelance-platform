'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { MoneyAmount } from './MoneyAmount';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);

/** Nhịp thị trường công khai ở trang chủ: việc mở, ngân sách trung vị, tỉ lệ thành công, kỹ năng thịnh hành. */
export function MarketPulse() {
  const [jobs, setJobs] = useState<Obj | null>(null);
  const [win, setWin] = useState<Obj | null>(null);
  const [load, setLoad] = useState<Obj | null>(null);
  const [trend, setTrend] = useState<{ name: string; new_jobs: number }[]>([]);
  useEffect(() => {
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /market/job-summary'), (v) => setJobs(obj(v)));
    ok(call('GET /market/win-rate'), (v) => setWin(obj(v)));
    ok(call('GET /market/proposal-load'), (v) => setLoad(obj(v)));
    ok(call('GET /skills/trending'), (v) => setTrend(items<{ name: string; new_jobs: number }>(v).slice(0, 6)));
  }, []);
  if (!jobs && !win && !load && trend.length === 0) return null;
  return (
    <section aria-labelledby="pulse-h" className="mx-auto max-w-5xl px-4 py-6">
      <h2 id="pulse-h" className="text-lg font-semibold text-text-primary">Nhịp thị trường</h2>
      <dl className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-4">
        {load && <div><dt className="text-sm text-text-secondary">Việc đang mở</dt><dd className="text-lg font-semibold tabular-nums">{n(load.openJobs)}</dd></div>}
        {load && <div><dt className="text-sm text-text-secondary">Báo giá trung bình mỗi việc</dt><dd className="text-lg font-semibold tabular-nums">{n(load.avgPerJob)}</dd></div>}
        {jobs && typeof jobs.medianBudget === 'number' && <div><dt className="text-sm text-text-secondary">Ngân sách trung vị</dt><dd className="text-lg font-semibold"><MoneyAmount amount={jobs.medianBudget} /></dd></div>}
        {win && n(win.decided) > 0 && <div><dt className="text-sm text-text-secondary">Báo giá được chọn</dt><dd className="text-lg font-semibold tabular-nums">{n(win.rate)}%</dd></div>}
      </dl>
      {trend.length > 0 && <p className="mt-3 text-sm text-text-secondary">Đang được tìm nhiều: {trend.map((t) => `${t.name} (${t.new_jobs})`).join(', ')}</p>}
    </section>
  );
}
