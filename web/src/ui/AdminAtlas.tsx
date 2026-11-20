'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { Card, CardHeader } from './Card';

const AGE: Record<string, string> = { under_1d: 'Dưới 1 ngày', '1d_3d': '1–3 ngày', '3d_7d': '3–7 ngày', '7d_30d': '7–30 ngày', over_30d: 'Trên 30 ngày' };
const VAL: Record<string, string> = { under_5m: 'Dưới 5 triệu', '5m_20m': '5–20 triệu', '20m_50m': '20–50 triệu', over_50m: 'Từ 50 triệu' };
const OUT: Record<string, string> = { resolved_client: 'Nghiêng về khách hàng', resolved_freelancer: 'Nghiêng về freelancer', resolved_split: 'Chia đôi' };
const ROLE: Record<string, string> = { client: 'Khách hàng', freelancer: 'Freelancer', admin: 'Quản trị' };
type Band = { band: string; total: number };

/** Bản đồ vận hành: đăng ký theo vai trò, việc theo tuổi, giá trị hợp đồng, kết cục tranh chấp, freelancer không hoạt động, KYC theo quốc gia. */
export function AdminAtlas() {
  const [signups, setSignups] = useState<{ month: string; role: string; total: number }[]>([]);
  const [ages, setAges] = useState<Band[]>([]);
  const [vals, setVals] = useState<Band[]>([]);
  const [outcomes, setOutcomes] = useState<{ status: string; total: number }[]>([]);
  const [dormant, setDormant] = useState<{ id: string; full_name: string }[]>([]);
  const [backlog, setBacklog] = useState<{ type: string; total: number }[]>([]);
  const [busy, setBusy] = useState<{ contract_id: string; title: string; messages: number }[]>([]);
  const [kyc, setKyc] = useState<{ country: string; total: number; percent: number }[]>([]);
  useEffect(() => {
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /admin/signups/by-role'), (v) => setSignups(items(v)));
    ok(call('GET /admin/jobs/by-age'), (v) => setAges(items(v)));
    ok(call('GET /admin/contracts/value-bands'), (v) => setVals(items(v)));
    ok(call('GET /admin/disputes/outcomes'), (v) => setOutcomes(items(v)));
    ok(call('GET /admin/dormant-freelancers'), (v) => setDormant(items(v)));
    ok(call('GET /admin/notifications/unread-backlog'), (v) => setBacklog(items(v)));
    ok(call('GET /admin/messages/busiest'), (v) => setBusy(items(v)));
    ok(call('GET /admin/kyc/by-country'), (v) => setKyc(items(v)));
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {signups.length > 0 && <Card><CardHeader title="Đăng ký theo tháng và vai trò" /><ul className="flex flex-col gap-1 text-sm">{signups.slice(-8).map((s) => <Row key={s.month + s.role} k={`${s.month} · ${ROLE[s.role] ?? s.role}`} v={n(s.total)} />)}</ul></Card>}
      {ages.some((a) => n(a.total) > 0) && <Card><CardHeader title="Việc đang mở theo tuổi" /><ul className="flex flex-col gap-1 text-sm">{ages.map((a) => <Row key={a.band} k={AGE[a.band] ?? a.band} v={n(a.total)} />)}</ul></Card>}
      {vals.some((a) => n(a.total) > 0) && <Card><CardHeader title="Hợp đồng theo giá trị" /><ul className="flex flex-col gap-1 text-sm">{vals.map((a) => <Row key={a.band} k={VAL[a.band] ?? a.band} v={n(a.total)} />)}</ul></Card>}
      {outcomes.length > 0 && <Card><CardHeader title="Kết cục tranh chấp" /><ul className="flex flex-col gap-1 text-sm">{outcomes.map((o) => <Row key={o.status} k={OUT[o.status] ?? o.status} v={n(o.total)} />)}</ul></Card>}
      {dormant.length > 0 && <Card><CardHeader title="Freelancer không báo giá 60 ngày" /><ul className="flex flex-col gap-1 text-sm">{dormant.slice(0, 8).map((d) => <li key={d.id}>{d.full_name}</li>)}</ul></Card>}
      {backlog.length > 0 && <Card><CardHeader title="Thông báo chưa đọc theo loại" /><ul className="flex flex-col gap-1 text-sm">{backlog.map((b) => <Row key={b.type} k={b.type} v={n(b.total)} />)}</ul></Card>}
      {busy.length > 0 && <Card><CardHeader title="Hợp đồng nhiều tin nhắn nhất" /><ul className="flex flex-col gap-1 text-sm">{busy.slice(0, 8).map((b) => <Row key={b.contract_id} k={b.title} v={n(b.messages)} />)}</ul></Card>}
      {kyc.length > 0 && <Card><CardHeader title="Xác minh theo quốc gia" /><ul className="flex flex-col gap-1 text-sm">{kyc.slice(0, 8).map((k) => <Row key={k.country} k={k.country} v={`${n(k.percent)}% / ${n(k.total)}`} />)}</ul></Card>}
    </div>
  );
}
