'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const BUDGET: Record<string, string> = { under_5m: 'Dưới 5 triệu', '5m_20m': '5–20 triệu', '20m_50m': '20–50 triệu', over_50m: 'Từ 50 triệu' };
const RATE: Record<string, string> = { under_100k: 'Dưới 100 nghìn/giờ', '100k_300k': '100–300 nghìn/giờ', '300k_600k': '300–600 nghìn/giờ', over_600k: 'Từ 600 nghìn/giờ' };

/** Mặt bằng thị trường ở trang chủ: dải ngân sách, dải giá giờ, tỉ lệ hoàn thành, thời gian có báo giá đầu. */
export function MarketLens() {
  const [bands, setBands] = useState<{ band: string; total: number }[]>([]);
  const [rates, setRates] = useState<{ band: string; total: number }[]>([]);
  const [done, setDone] = useState<Obj | null>(null);
  const [first, setFirst] = useState<Obj | null>(null);
  useEffect(() => {
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /market/budget-bands'), (v) => setBands(items(v)));
    ok(call('GET /market/rate-bands'), (v) => setRates(items(v)));
    ok(call('GET /market/completion-rate'), (v) => setDone(obj(v)));
    ok(call('GET /market/first-response'), (v) => setFirst(obj(v)));
  }, []);
  const hasBands = bands.some((b) => n(b.total) > 0);
  const hasRates = rates.some((b) => n(b.total) > 0);
  const hasDone = done && n(done.completed) + n(done.cancelled) > 0;
  const hasFirst = first && typeof first.medianHours === 'number';
  if (!hasBands && !hasRates && !hasDone && !hasFirst) return null;
  return (
    <section aria-labelledby="lens-h" className="mx-auto max-w-5xl px-4 py-6">
      <h2 id="lens-h" className="text-lg font-semibold text-text-primary">Mặt bằng thị trường</h2>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        {hasBands && <div><h3 className="text-sm font-medium text-text-secondary">Việc đang mở theo ngân sách</h3><ul className="mt-1 flex flex-col gap-1 text-sm">{bands.map((b) => <li key={b.band} className="flex justify-between"><span>{BUDGET[b.band] ?? b.band}</span><span className="tabular-nums">{n(b.total)}</span></li>)}</ul></div>}
        {hasRates && <div><h3 className="text-sm font-medium text-text-secondary">Freelancer theo giá giờ</h3><ul className="mt-1 flex flex-col gap-1 text-sm">{rates.map((b) => <li key={b.band} className="flex justify-between"><span>{RATE[b.band] ?? b.band}</span><span className="tabular-nums">{n(b.total)}</span></li>)}</ul></div>}
      </div>
      <p className="mt-3 text-sm text-text-secondary">
        {hasDone && `Hợp đồng hoàn thành: ${n(done.rate)}%. `}
        {hasFirst && `Báo giá đầu tiên thường đến sau ${n(first.medianHours)} giờ.`}
      </p>
    </section>
  );
}
