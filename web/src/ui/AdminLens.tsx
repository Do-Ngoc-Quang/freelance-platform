'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const AGE: Record<string, string> = { under_1d: 'Dưới 1 ngày', '1d_3d': '1–3 ngày', '3d_7d': '3–7 ngày', over_7d: 'Từ 7 ngày' };
const ACCOUNT: Record<string, string> = { client: 'Khách hàng', escrow: 'Ký quỹ', freelancer: 'Freelancer', platform_fee: 'Phí nền tảng', refund: 'Hoàn tiền' };

/** Soi chất lượng: quốc gia, báo cáo theo tuổi, mức phí, mã giảm phí, số dư sổ cái, đánh giá thấp, hoạt động nhiều nhất. */
export function AdminLens() {
  const [countries, setCountries] = useState<{ country: string; total: number }[]>([]);
  const [reports, setReports] = useState<Obj | null>(null);
  const [fees, setFees] = useState<{ fee_bps: number; total: number }[]>([]);
  const [promos, setPromos] = useState<{ code: string; used_count: number; contracts: number; expired: boolean }[]>([]);
  const [ledger, setLedger] = useState<{ account: string; currency: string; balance: number }[]>([]);
  const [low, setLow] = useState<{ id: string; rating: number; comment: string | null }[]>([]);
  const [actors, setActors] = useState<{ user_id: string; full_name: string; actions: number }[]>([]);
  const [burst, setBurst] = useState<{ user_id: string; full_name: string; proposals: number }[]>([]);
  useEffect(() => {
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /admin/countries/users'), (v) => setCountries(items(v)));
    ok(call('GET /admin/reports/aging'), (v) => setReports(obj(v)));
    ok(call('GET /admin/contracts/by-fee'), (v) => setFees(items(v)));
    ok(call('GET /admin/promos/usage'), (v) => setPromos(items(v)));
    ok(call('GET /admin/ledger/accounts'), (v) => setLedger(items(v)));
    ok(call('GET /admin/reviews/low'), (v) => setLow(items(v)));
    ok(call('GET /admin/audit/top-actors'), (v) => setActors(items(v)));
    ok(call('GET /admin/proposals/burst'), (v) => setBurst(items(v)));
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  const buckets = reports ? items<{ band: string; total: number }>(reports.buckets) : [];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {countries.length > 0 && <Card><CardHeader title="Người dùng theo quốc gia" /><ul className="flex flex-col gap-1 text-sm">{countries.slice(0, 8).map((c) => <Row key={c.country} k={c.country} v={n(c.total)} />)}</ul></Card>}
      {buckets.some((b) => n(b.total) > 0) && <Card><CardHeader title="Báo cáo đang mở theo tuổi" /><ul className="flex flex-col gap-1 text-sm">{buckets.map((b) => <Row key={b.band} k={AGE[b.band] ?? b.band} v={n(b.total)} />)}</ul></Card>}
      {fees.length > 0 && <Card><CardHeader title="Hợp đồng theo mức phí" /><ul className="flex flex-col gap-1 text-sm">{fees.map((f) => <Row key={f.fee_bps} k={`${n(f.fee_bps) / 100}%`} v={n(f.total)} />)}</ul></Card>}
      {promos.length > 0 && <Card><CardHeader title="Mã giảm phí" /><ul className="flex flex-col gap-1 text-sm">{promos.slice(0, 8).map((p) => <Row key={p.code} k={p.expired ? `${p.code} (hết hạn)` : p.code} v={`${n(p.used_count)} lượt · ${n(p.contracts)} hợp đồng`} />)}</ul></Card>}
      {ledger.length > 0 && <Card><CardHeader title="Số dư sổ cái" description="Chỉ đọc" /><ul className="flex flex-col gap-1 text-sm">{ledger.map((l) => <Row key={l.account + l.currency} k={ACCOUNT[l.account] ?? l.account} v={<MoneyAmount amount={n(l.balance)} currency={l.currency} />} />)}</ul></Card>}
      {low.length > 0 && <Card><CardHeader title="Đánh giá thấp gần đây" /><ul className="flex flex-col gap-1 text-sm">{low.slice(0, 6).map((r) => <li key={r.id}>{n(r.rating)}★ {r.comment ?? ''}</li>)}</ul></Card>}
      {actors.length > 0 && <Card><CardHeader title="Hoạt động nhiều nhất 7 ngày" /><ul className="flex flex-col gap-1 text-sm">{actors.slice(0, 8).map((a) => <Row key={a.user_id} k={a.full_name} v={n(a.actions)} />)}</ul></Card>}
      {burst.length > 0 && <Card><CardHeader title="Gửi nhiều báo giá liên tục" description="Dấu hiệu spam" /><ul className="flex flex-col gap-1 text-sm">{burst.slice(0, 8).map((b) => <Row key={b.user_id} k={b.full_name} v={n(b.proposals)} />)}</ul></Card>}
    </div>
  );
}
