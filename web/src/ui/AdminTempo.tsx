'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { Card, CardHeader } from './Card';

type Obj = Record<string, unknown>;
type Band = { band: string; total: number };
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const FAST: Record<string, string> = { under_1h: 'Dưới 1 giờ', '1h_1d': '1 giờ – 1 ngày', '1d_3d': '1–3 ngày', over_3d: 'Trên 3 ngày' };
const SLOW: Record<string, string> = { under_7d: 'Dưới 7 ngày', '7d_30d': '7–30 ngày', '30d_90d': '30–90 ngày', over_90d: 'Trên 90 ngày' };
const JOB: Record<string, string> = { draft: 'Nháp', open: 'Đang mở', in_progress: 'Đang làm', closed: 'Đã đóng', cancelled: 'Đã huỷ' };
const KYC: Record<string, string> = { none: 'Chưa xác minh', pending: 'Chờ duyệt', verified: 'Đã xác minh', rejected: 'Bị từ chối' };
const REPORT: Record<string, string> = { open: 'Đang mở', resolved: 'Đã xử lý', dismissed: 'Đã bác' };
const REQ: Record<string, string> = { export: 'Xuất dữ liệu', delete: 'Xoá dữ liệu', restrict: 'Hạn chế xử lý', rectify: 'Chỉnh sửa' };

/** Nhịp xử lý quản trị: tuổi hàng đợi (việc, báo giá, tranh chấp, báo cáo), KYC, phiên đăng nhập, yêu cầu dữ liệu, đăng ký theo tuần. */
export function AdminTempo() {
  const [d, setD] = useState<Record<string, Band[]>>({});
  const [st, setSt] = useState<Record<string, { status: string; total: number }[]>>({});
  const [ses, setSes] = useState<Obj | null>(null);
  const [req, setReq] = useState<{ kind: string; total: number; pending: number }[]>([]);
  const [weeks, setWeeks] = useState<{ week: string; total: number }[]>([]);
  useEffect(() => {
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    const b = (k: string) => (v: unknown) => setD((x) => ({ ...x, [k]: items(v) }));
    const s = (k: string) => (v: unknown) => setSt((x) => ({ ...x, [k]: items(v) }));
    ok(call('GET /admin/timing/open-job-age'), b('job'));
    ok(call('GET /admin/timing/pending-proposal-age'), b('prop'));
    ok(call('GET /admin/timing/open-dispute-age'), b('disp'));
    ok(call('GET /admin/timing/report-resolution'), b('rep'));
    ok(call('GET /admin/timing/job-status'), s('job'));
    ok(call('GET /admin/timing/kyc-status'), s('kyc'));
    ok(call('GET /admin/timing/report-status'), s('rep'));
    ok(call('GET /admin/timing/sessions'), (v) => setSes(obj(v)));
    ok(call('GET /admin/timing/data-requests'), (v) => setReq(items(v)));
    ok(call('GET /admin/timing/signups-weekly'), (v) => setWeeks(items(v)));
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  const list = (title: string, key: string, map: Record<string, string>) => (d[key] ?? []).some((r) => n(r.total) > 0) && <Card><CardHeader title={title} /><ul className="flex flex-col gap-1 text-sm">{d[key].map((r) => <Row key={r.band} k={map[r.band] ?? r.band} v={n(r.total)} />)}</ul></Card>;
  const stat = (title: string, key: string, map: Record<string, string>) => (st[key] ?? []).some((r) => n(r.total) > 0) && <Card><CardHeader title={title} /><ul className="flex flex-col gap-1 text-sm">{st[key].map((r) => <Row key={r.status} k={map[r.status] ?? r.status} v={n(r.total)} />)}</ul></Card>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {list('Tuổi việc đang mở', 'job', SLOW)}
      {list('Tuổi báo giá đang chờ', 'prop', SLOW)}
      {list('Tuổi tranh chấp chưa xong', 'disp', FAST)}
      {list('Thời gian xử lý báo cáo vi phạm', 'rep', FAST)}
      {stat('Việc theo trạng thái', 'job', JOB)}
      {stat('Xác minh danh tính (KYC)', 'kyc', KYC)}
      {stat('Báo cáo vi phạm', 'rep', REPORT)}
      {ses && <Card><CardHeader title="Phiên đăng nhập" /><ul className="flex flex-col gap-1 text-sm"><Row k="Còn hiệu lực" v={n(ses.live)} /><Row k="Đã thu hồi" v={n(ses.revoked)} /><Row k="Đã hết hạn" v={n(ses.expired)} /></ul></Card>}
      {req.some((r) => n(r.total) > 0) && <Card><CardHeader title="Yêu cầu dữ liệu cá nhân" /><ul className="flex flex-col gap-1 text-sm">{req.map((r) => <Row key={r.kind} k={REQ[r.kind] ?? r.kind} v={`${n(r.total)} (chờ ${n(r.pending)})`} />)}</ul></Card>}
      {weeks.some((w) => n(w.total) > 0) && <Card><CardHeader title="Đăng ký mới theo tuần" /><ul className="flex flex-col gap-1 text-sm">{weeks.map((w) => <Row key={w.week} k={w.week} v={n(w.total)} />)}</ul></Card>}
    </div>
  );
}
