'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { Card, CardHeader } from './Card';

const AGE: Record<string, string> = { under_1d: 'Dưới 1 ngày', '1d_3d': '1–3 ngày', '3d_7d': '3–7 ngày', '7d_30d': '7–30 ngày', over_30d: 'Trên 30 ngày' };
const BID: Record<string, string> = { under_5m: 'Dưới 5 triệu', '5m_20m': '5–20 triệu', '20m_50m': '20–50 triệu', over_50m: 'Từ 50 triệu' };
type Band = { band: string; total: number };
type Month = { month: string; total: number };

/** Bản đồ thị trường công khai: cung cầu theo kỹ năng, tuổi việc, giá chào, việc và hợp đồng theo tháng, freelancer theo quốc gia. */
export function MarketAtlas() {
  const [ages, setAges] = useState<Band[]>([]);
  const [bids, setBids] = useState<Band[]>([]);
  const [jobs, setJobs] = useState<Month[]>([]);
  const [contracts, setContracts] = useState<Month[]>([]);
  const [sd, setSd] = useState<{ name: string; open_jobs: number; freelancers: number }[]>([]);
  const [countries, setCountries] = useState<{ country: string; total: number }[]>([]);
  useEffect(() => {
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /market/job-ages'), (v) => setAges(items(v)));
    ok(call('GET /market/bid-bands'), (v) => setBids(items(v)));
    ok(call('GET /market/jobs-monthly'), (v) => setJobs(items(v)));
    ok(call('GET /market/contracts-monthly'), (v) => setContracts(items(v)));
    ok(call('GET /market/supply-demand'), (v) => setSd(items(v)));
    ok(call('GET /market/freelancers-by-country'), (v) => setCountries(items(v)));
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {sd.length > 0 && <Card><CardHeader title="Cung cầu theo kỹ năng" description="Việc đang mở / freelancer" /><ul className="flex flex-col gap-1 text-sm">{sd.slice(0, 10).map((s) => <Row key={s.name} k={s.name} v={`${n(s.open_jobs)} / ${n(s.freelancers)}`} />)}</ul></Card>}
      {ages.some((a) => n(a.total) > 0) && <Card><CardHeader title="Việc đang mở theo tuổi" /><ul className="flex flex-col gap-1 text-sm">{ages.map((a) => <Row key={a.band} k={AGE[a.band] ?? a.band} v={n(a.total)} />)}</ul></Card>}
      {bids.some((a) => n(a.total) > 0) && <Card><CardHeader title="Báo giá theo mức chào" /><ul className="flex flex-col gap-1 text-sm">{bids.map((a) => <Row key={a.band} k={BID[a.band] ?? a.band} v={n(a.total)} />)}</ul></Card>}
      {jobs.length > 0 && <Card><CardHeader title="Việc đăng theo tháng" /><ul className="flex flex-col gap-1 text-sm">{jobs.map((m) => <Row key={m.month} k={m.month} v={n(m.total)} />)}</ul></Card>}
      {contracts.length > 0 && <Card><CardHeader title="Hợp đồng mới theo tháng" /><ul className="flex flex-col gap-1 text-sm">{contracts.map((m) => <Row key={m.month} k={m.month} v={n(m.total)} />)}</ul></Card>}
      {countries.length > 0 && <Card><CardHeader title="Freelancer theo quốc gia" /><ul className="flex flex-col gap-1 text-sm">{countries.slice(0, 8).map((c) => <Row key={c.country} k={c.country} v={n(c.total)} />)}</ul></Card>}
    </div>
  );
}
