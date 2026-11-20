'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { Card, CardHeader } from './Card';

const FAST: Record<string, string> = { under_1h: 'Dưới 1 giờ', '1h_1d': '1 giờ – 1 ngày', '1d_3d': '1–3 ngày', over_3d: 'Trên 3 ngày' };
const SLOW: Record<string, string> = { under_7d: 'Dưới 7 ngày', '7d_30d': '7–30 ngày', '30d_90d': '30–90 ngày', over_90d: 'Trên 90 ngày' };
type Band = { band: string; total: number };

/** Nhịp xử lý công khai: báo giá đầu tiên đến sau bao lâu, bao lâu được nhận, tuổi việc và hợp đồng, thời gian xử lý tranh chấp. */
export function MarketTempo() {
  const [d, setD] = useState<Record<string, Band[]>>({});
  const [months, setMonths] = useState<{ month: string; total: number }[]>([]);
  const [ratings, setRatings] = useState<{ month: string; avg: number }[]>([]);
  useEffect(() => {
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    const put = (k: string) => (v: unknown) => setD((o) => ({ ...o, [k]: items(v) }));
    ok(call('GET /market/timing/first-proposal'), put('first'));
    ok(call('GET /market/timing/proposal-to-accept'), put('accept'));
    ok(call('GET /market/timing/open-job-age'), put('jobAge'));
    ok(call('GET /market/timing/active-contract-age'), put('contractAge'));
    ok(call('GET /market/timing/review-delay'), put('review'));
    ok(call('GET /market/timing/dispute-resolution'), put('dispute'));
    ok(call('GET /market/timing/proposals-monthly'), (v) => setMonths(items(v)));
    ok(call('GET /market/timing/rating-monthly'), (v) => setRatings(items(v)));
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  const list = (title: string, key: string, map: Record<string, string>) => (d[key] ?? []).some((r) => n(r.total) > 0) && <Card><CardHeader title={title} /><ul className="flex flex-col gap-1 text-sm">{d[key].map((r) => <Row key={r.band} k={map[r.band] ?? r.band} v={n(r.total)} />)}</ul></Card>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {list('Từ lúc đăng việc đến báo giá đầu tiên', 'first', FAST)}
      {list('Từ lúc gửi báo giá đến lúc được nhận', 'accept', FAST)}
      {list('Tuổi các việc đang mở', 'jobAge', SLOW)}
      {list('Tuổi các hợp đồng đang chạy', 'contractAge', SLOW)}
      {list('Từ hợp đồng đến đánh giá đầu tiên', 'review', SLOW)}
      {list('Thời gian xử lý tranh chấp', 'dispute', FAST)}
      {months.some((m) => n(m.total) > 0) && <Card><CardHeader title="Báo giá theo tháng" /><ul className="flex flex-col gap-1 text-sm">{months.map((m) => <Row key={m.month} k={m.month} v={n(m.total)} />)}</ul></Card>}
      {ratings.length > 0 && <Card><CardHeader title="Điểm đánh giá trung bình theo tháng" /><ul className="flex flex-col gap-1 text-sm">{ratings.map((m) => <Row key={m.month} k={m.month} v={n(m.avg).toFixed(1)} />)}</ul></Card>}
    </div>
  );
}
