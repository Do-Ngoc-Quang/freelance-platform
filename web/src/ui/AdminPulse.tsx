'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const KYC: Record<string, string> = { none: 'Chưa xác minh', pending: 'Đang chờ', verified: 'Đã xác minh', rejected: 'Bị từ chối' };

/** Nhịp vận hành: giữ chân người dùng, phễu việc, sức khỏe hợp đồng, tranh chấp theo tuổi, phí theo tháng, KYC, hợp đồng im lặng. */
export function AdminPulse() {
  const [ret, setRet] = useState<Obj | null>(null);
  const [funnel, setFunnel] = useState<Obj | null>(null);
  const [health, setHealth] = useState<Obj | null>(null);
  const [aging, setAging] = useState<Obj | null>(null);
  const [fees, setFees] = useState<{ month: string; currency: string; fees: number }[]>([]);
  const [kyc, setKyc] = useState<{ status: string; total: number }[]>([]);
  const [quiet, setQuiet] = useState<{ contract_id: string; title: string }[]>([]);
  const [locked, setLocked] = useState<{ id: string; full_name: string }[]>([]);
  useEffect(() => {
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /admin/retention'), (v) => setRet(obj(v)));
    ok(call('GET /admin/jobs/funnel'), (v) => setFunnel(obj(v)));
    ok(call('GET /admin/contracts/health'), (v) => setHealth(obj(v)));
    ok(call('GET /admin/disputes/aging'), (v) => setAging(obj(v)));
    ok(call('GET /admin/fees/monthly'), (v) => setFees(items(v)));
    ok(call('GET /admin/kyc/summary'), (v) => setKyc(items(v)));
    ok(call('GET /admin/contracts/quiet'), (v) => setQuiet(items(v)));
    ok(call('GET /admin/locked-users'), (v) => setLocked(items(v)));
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {ret && <Card><CardHeader title="Người dùng hoạt động" /><ul className="flex flex-col gap-1 text-sm"><Row k="Tổng đang hoạt động" v={n(ret.total)} /><Row k="Đăng nhập 7 ngày" v={n(ret.active7)} /><Row k="Đăng nhập 30 ngày" v={n(ret.active30)} /></ul></Card>}
      {funnel && <Card><CardHeader title="Phễu việc" /><ul className="flex flex-col gap-1 text-sm"><Row k="Đã đăng" v={n(funnel.posted)} /><Row k="Có báo giá" v={n(funnel.withProposals)} /><Row k="Có hợp đồng" v={n(funnel.withContract)} /><Row k="Hoàn thành" v={n(funnel.completed)} /></ul></Card>}
      {health && <Card><CardHeader title="Sức khỏe hợp đồng" description={`${n(health.total)} hợp đồng · ${n(health.problemRate)}% bị hủy hoặc tranh chấp`} /></Card>}
      {aging && <Card><CardHeader title="Tranh chấp đang mở theo tuổi" /><ul className="flex flex-col gap-1 text-sm"><Row k="Dưới 3 ngày" v={n(aging.d0_2)} /><Row k="3–6 ngày" v={n(aging.d3_6)} /><Row k="7–13 ngày" v={n(aging.d7_13)} /><Row k="Từ 14 ngày" v={n(aging.d14_plus)} /></ul></Card>}
      {fees.length > 0 && <Card><CardHeader title="Phí nền tảng theo tháng" /><ul className="flex flex-col gap-1 text-sm">{fees.map((f) => <Row key={f.month + f.currency} k={f.month} v={<MoneyAmount amount={n(f.fees)} currency={f.currency} />} />)}</ul></Card>}
      {kyc.length > 0 && <Card><CardHeader title="Xác minh danh tính" /><ul className="flex flex-col gap-1 text-sm">{kyc.map((k) => <Row key={k.status} k={KYC[k.status] ?? k.status} v={n(k.total)} />)}</ul></Card>}
      {quiet.length > 0 && <Card><CardHeader title="Hợp đồng im lặng" description="Đang chạy, không có tin nhắn 14 ngày" /><ul className="flex flex-col gap-1 text-sm">{quiet.slice(0, 8).map((q) => <li key={q.contract_id}><a className="text-primary underline" href={`/contracts/${q.contract_id}`}>{q.title}</a></li>)}</ul></Card>}
      {locked.length > 0 && <Card><CardHeader title="Tài khoản đang khóa" /><ul className="flex flex-col gap-1 text-sm">{locked.slice(0, 8).map((l) => <li key={l.id}>{l.full_name}</li>)}</ul></Card>}
    </div>
  );
}
