'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { currentRole, type Role } from '@/lib/session';
import { Card, CardHeader } from './Card';

type Obj = Record<string, unknown>;
type Band = { band: string; total: number };
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const FAST: Record<string, string> = { under_1h: 'Dưới 1 giờ', '1h_1d': '1 giờ – 1 ngày', '1d_3d': '1–3 ngày', over_3d: 'Trên 3 ngày' };
const SLOW: Record<string, string> = { under_7d: 'Dưới 7 ngày', '7d_30d': '7–30 ngày', '30d_90d': '30–90 ngày', over_90d: 'Trên 90 ngày' };
const DUE: Record<string, string> = { overdue: 'Quá hạn', within_7d: 'Trong 7 ngày', within_30d: 'Trong 30 ngày', later: 'Xa hơn', no_date: 'Chưa đặt hạn' };
const MS: Record<string, string> = { pending: 'Chờ', funded: 'Đã ký quỹ', submitted: 'Đã nộp', approved: 'Đã duyệt', released: 'Đã giải ngân', refunded: 'Đã hoàn', disputed: 'Tranh chấp' };
const JOB: Record<string, string> = { draft: 'Nháp', open: 'Đang mở', in_progress: 'Đang làm', closed: 'Đã đóng', cancelled: 'Đã huỷ' };
const AMT: Record<string, string> = { under_5m: 'Dưới 5 triệu', '5m_20m': '5–20 triệu', '20m_50m': '20–50 triệu', over_50m: 'Từ 50 triệu' };

/** Nhịp xử lý của tôi: hạn các mốc, tuổi hợp đồng và thông báo chưa đọc; kèm số liệu riêng từng vai trò. */
export function PaceView() {
  const [role, setRole] = useState<Role | null>(null);
  const [d, setD] = useState<Record<string, Band[]>>({});
  const [o, setO] = useState<Record<string, Obj | null>>({});
  const [ms, setMs] = useState<{ status: string; total: number }[]>([]);
  const [jobs, setJobs] = useState<{ status: string; total: number }[]>([]);
  const [demand, setDemand] = useState<{ name: string; openJobs: number }[]>([]);
  useEffect(() => {
    const r = currentRole(); setRole(r);
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    const b = (k: string) => (v: unknown) => setD((x) => ({ ...x, [k]: items(v) }));
    const s = (k: string) => (v: unknown) => setO((x) => ({ ...x, [k]: obj(v) }));
    ok(call('GET /me/pace/milestones-due'), b('due'));
    ok(call('GET /me/pace/contract-age'), b('cage'));
    ok(call('GET /me/pace/unread-age'), b('unread'));
    ok(call('GET /me/pace/milestone-amounts'), b('amt'));
    ok(call('GET /me/pace/milestone-status'), (v) => setMs(items(v)));
    ok(call('GET /me/pace/active-days'), s('days'));
    ok(call('GET /me/pace/reviews-given-received'), s('rv'));
    ok(call('GET /me/pace/first-contract'), s('first'));
    if (r === 'freelancer') {
      ok(call('GET /me/pace/pending-proposal-age'), b('pend'));
      ok(call('GET /me/pace/accept-delay'), b('acc'));
      ok(call('GET /me/pace/rate-vs-market'), s('rate'));
      ok(call('GET /me/pace/invite-follow-up'), s('inv'));
      ok(call('GET /me/pace/skill-demand'), (v) => setDemand(items(v)));
    } else if (r === 'client') {
      ok(call('GET /me/pace/open-job-age'), b('jage'));
      ok(call('GET /me/pace/first-proposal'), b('fp'));
      ok(call('GET /me/pace/hire-delay'), b('hire'));
      ok(call('GET /me/pace/job-status'), (v) => setJobs(items(v)));
      ok(call('GET /me/pace/proposal-backlog'), s('back'));
    }
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  const list = (title: string, key: string, map: Record<string, string>) => (d[key] ?? []).some((r) => n(r.total) > 0) && <Card><CardHeader title={title} /><ul className="flex flex-col gap-1 text-sm">{d[key].map((r) => <Row key={r.band} k={map[r.band] ?? r.band} v={n(r.total)} />)}</ul></Card>;
  const days = o.days, rv = o.rv, first = o.first, rate = o.rate, inv = o.inv, back = o.back;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {list('Hạn các mốc chưa xong', 'due', DUE)}
      {list('Tuổi hợp đồng đang chạy', 'cage', SLOW)}
      {list('Thông báo chưa đọc theo tuổi', 'unread', FAST)}
      {list('Giá trị các mốc thanh toán', 'amt', AMT)}
      {ms.some((m) => n(m.total) > 0) && <Card><CardHeader title="Mốc thanh toán theo trạng thái" /><ul className="flex flex-col gap-1 text-sm">{ms.map((m) => <Row key={m.status} k={MS[m.status] ?? m.status} v={n(m.total)} />)}</ul></Card>}
      {(days || rv || first) && <Card><CardHeader title="Hoạt động của tôi" /><ul className="flex flex-col gap-1 text-sm">
        {days && <Row k="Ngày có nhắn tin (30 ngày)" v={n(days.activeDays)} />}
        {days && <Row k="Chuỗi ngày liên tiếp" v={n(days.streak)} />}
        {rv && <Row k="Đánh giá đã viết / đã nhận" v={`${n(rv.given)} / ${n(rv.received)}`} />}
        {first && first.daysToFirst != null && <Row k="Ngày từ đăng ký đến hợp đồng đầu" v={n(first.daysToFirst)} />}
      </ul></Card>}
      {role === 'freelancer' && <>
        {list('Báo giá đang chờ theo tuổi', 'pend', SLOW)}
        {list('Từ báo giá đến được nhận', 'acc', FAST)}
        {rate && rate.mine != null && <Card><CardHeader title="Giá theo giờ so với thị trường" /><ul className="flex flex-col gap-1 text-sm">
          <Row k="Của tôi" v={`${n(rate.mine).toLocaleString('vi-VN')} ₫`} />
          {rate.median != null && <Row k="Trung vị thị trường" v={`${n(rate.median).toLocaleString('vi-VN')} ₫`} />}
          {rate.diffPct != null && <Row k="Chênh lệch" v={`${n(rate.diffPct)}%`} />}
        </ul></Card>}
        {inv && n(inv.invites) > 0 && <Card><CardHeader title="Lời mời đã nhận" /><ul className="flex flex-col gap-1 text-sm"><Row k="Đã báo giá" v={`${n(inv.answered)} / ${n(inv.invites)}`} /><Row k="Chưa phản hồi" v={n(inv.pending)} /></ul></Card>}
        {demand.length > 0 && <Card><CardHeader title="Việc đang mở theo kỹ năng của tôi" /><ul className="flex flex-col gap-1 text-sm">{demand.map((s) => <Row key={s.name} k={s.name} v={n(s.openJobs)} />)}</ul></Card>}
      </>}
      {role === 'client' && <>
        {list('Tuổi các việc đang mở', 'jage', SLOW)}
        {list('Từ đăng việc đến báo giá đầu tiên', 'fp', FAST)}
        {list('Từ báo giá đến lúc thuê', 'hire', FAST)}
        {jobs.some((j) => n(j.total) > 0) && <Card><CardHeader title="Việc của tôi theo trạng thái" /><ul className="flex flex-col gap-1 text-sm">{jobs.map((j) => <Row key={j.status} k={JOB[j.status] ?? j.status} v={n(j.total)} />)}</ul></Card>}
        {back && n(back.waiting) > 0 && <Card><CardHeader title="Báo giá đang chờ tôi" /><ul className="flex flex-col gap-1 text-sm"><Row k="Đang chờ" v={n(back.waiting)} /><Row k="Quá 3 ngày" v={n(back.stale)} /><Row k="Cũ nhất (ngày)" v={n(back.oldestDays)} /></ul></Card>}
      </>}
    </div>
  );
}
