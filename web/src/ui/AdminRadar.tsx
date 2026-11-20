'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { Card, CardHeader } from './Card';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const ROLE: Record<string, string> = { client: 'Khách hàng', freelancer: 'Freelancer', admin: 'Quản trị' };
const AGE: Record<string, string> = { under_7d: 'Dưới 7 ngày', '7d_30d': '7–30 ngày', '30d_180d': '30–180 ngày', over_180d: 'Trên 180 ngày' };
const STATUS: Record<string, string> = { submitted: 'Đã gửi', shortlisted: 'Danh sách rút gọn', accepted: 'Được nhận', rejected: 'Bị từ chối', withdrawn: 'Đã rút' };
const mb = (b: number) => `${(b / 1048576).toFixed(1)} MB`;

/** Radar vận hành: tài khoản, trạng thái báo giá, dung lượng tệp, điểm đánh giá và độ trễ hàng đợi sự kiện. */
export function AdminRadar() {
  const [acc, setAcc] = useState<{ role: string; active: number; locked: number; anonymized: number }[]>([]);
  const [age, setAge] = useState<{ band: string; total: number }[]>([]);
  const [props, setProps] = useState<{ status: string; total: number }[]>([]);
  const [storage, setStorage] = useState<Obj | null>(null);
  const [ratings, setRatings] = useState<{ rating: number; total: number }[]>([]);
  const [lag, setLag] = useState<Obj | null>(null);
  useEffect(() => {
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /admin/accounts/status'), (v) => setAcc(items(v)));
    ok(call('GET /admin/accounts/age-bands'), (v) => setAge(items(v)));
    ok(call('GET /admin/proposals/status-mix'), (v) => setProps(items(v)));
    ok(call('GET /admin/files/storage'), (v) => setStorage(obj(v)));
    ok(call('GET /admin/reviews/ratings'), (v) => setRatings(items(v)));
    ok(call('GET /admin/outbox/lag'), (v) => setLag(obj(v)));
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {acc.length > 0 && <Card><CardHeader title="Tài khoản theo vai trò" description="Hoạt động / bị khoá / đã ẩn danh" /><ul className="flex flex-col gap-1 text-sm">{acc.map((a) => <Row key={a.role} k={ROLE[a.role] ?? a.role} v={`${n(a.active)} / ${n(a.locked)} / ${n(a.anonymized)}`} />)}</ul></Card>}
      {age.some((a) => n(a.total) > 0) && <Card><CardHeader title="Tuổi tài khoản" /><ul className="flex flex-col gap-1 text-sm">{age.map((a) => <Row key={a.band} k={AGE[a.band] ?? a.band} v={n(a.total)} />)}</ul></Card>}
      {props.some((p) => n(p.total) > 0) && <Card><CardHeader title="Báo giá theo trạng thái" /><ul className="flex flex-col gap-1 text-sm">{props.map((p) => <Row key={p.status} k={STATUS[p.status] ?? p.status} v={n(p.total)} />)}</ul></Card>}
      {ratings.some((r) => n(r.total) > 0) && <Card><CardHeader title="Phân bố điểm đánh giá" /><ul className="flex flex-col gap-1 text-sm">{ratings.map((r) => <Row key={r.rating} k={`${n(r.rating)} sao`} v={n(r.total)} />)}</ul></Card>}
      {storage && <Card><CardHeader title="Dung lượng tệp" /><ul className="flex flex-col gap-1 text-sm"><Row k="Số tệp" v={n(storage.files)} /><Row k="Tổng dung lượng" v={mb(n(storage.bytes))} /></ul></Card>}
      {lag && <Card><CardHeader title="Hàng đợi sự kiện" /><ul className="flex flex-col gap-1 text-sm"><Row k="Chưa phát" v={n(lag.pending)} /><Row k="Cũ nhất" v={lag.oldestSeconds == null ? '—' : `${n(lag.oldestSeconds)} giây`} /></ul></Card>}
    </div>
  );
}
