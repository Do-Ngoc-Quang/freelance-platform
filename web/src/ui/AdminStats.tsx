'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { AdminOps } from './AdminOps';
import { Card, CardHeader } from './Card';
import { Gavel, Flag, ShieldCheck, Users, Wallet } from './icons';
import { MoneyAmount } from './MoneyAmount';
import { Skeleton } from './Skeleton';
import { StatCard } from './StatCard';
import { Toast } from './Toast';

interface Stats {
  users: Record<string, number>; newUsers30d: number; jobs: Record<string, number>; contracts: Record<string, number>;
  queue: { openDisputes: number; openReports: number; kycPending: number };
  money: { funded: number; paidOut: number; platformFee: number; refunded: number; inEscrow: number };
}
const ROLE: Record<string, string> = { client: 'Khách hàng', freelancer: 'Freelancer', admin: 'Quản trị' };
const JOB: Record<string, string> = { draft: 'Nháp', open: 'Đang mở', closed: 'Đã đóng', cancelled: 'Đã hủy', filled: 'Đã chọn người' };
const CONTRACT: Record<string, string> = { active: 'Đang thực hiện', completed: 'Đã hoàn thành', cancelled: 'Đã hủy', disputed: 'Đang tranh chấp' };

function Counts({ title, data, labels }: { title: string; data: Record<string, number>; labels: Record<string, string> }) {
  const rows = Object.entries(data);
  return (
    <Card>
      <CardHeader title={title} />
      {rows.length === 0 ? <p className="text-sm text-text-secondary">Chưa có dữ liệu.</p> : (
        <dl className="grid gap-2 text-sm">
          {rows.map(([k, n]) => <div key={k} className="flex justify-between"><dt className="text-text-secondary">{labels[k] ?? k}</dt><dd className="font-semibold tabular-nums text-text-primary">{n}</dd></div>)}
        </dl>
      )}
    </Card>
  );
}

interface Recon { ok: boolean; total: number; unbalancedMilestones: { id: string }[]; escrowMismatches: { id: string; status: string; expected: number; actual: number }[] }

/** Đối soát sổ cái: tổng bút toán bằng 0 và số dư ký quỹ khớp trạng thái từng giai đoạn. */
function LedgerCheck() {
  const [r, setR] = useState<Recon | null>(null);
  useEffect(() => { call<Recon>('GET /admin/ledger/reconcile').then(setR).catch(() => setR(null)); }, []);
  if (!r) return null;
  return (
    <Card>
      <CardHeader title="Đối soát sổ cái" description="Chỉ đọc; chạy mỗi khi mở trang." />
      {r.ok
        ? <p role="status" className="text-sm font-medium text-success">Sổ cái cân bằng, số dư ký quỹ khớp mọi giai đoạn.</p>
        : <div role="alert" className="text-sm text-danger">
            <p className="font-semibold">Phát hiện sai lệch, cần kiểm tra ngay.</p>
            <p>Tổng bút toán: {r.total}. Giai đoạn lệch cân: {r.unbalancedMilestones.length}. Ký quỹ không khớp: {r.escrowMismatches.length}.</p>
          </div>}
    </Card>
  );
}

/** Tổng quan vận hành cho quản trị: hàng đợi cần xử lý, người dùng, việc, hợp đồng và dòng tiền từ sổ cái. */
export function AdminStats() {
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { call<Stats>('GET /admin/stats').then(setS).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ')); }, []);
  if (err) return <Toast kind="danger" message={err} />;
  if (!s) return <div aria-busy="true" className="grid gap-4 sm:grid-cols-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>;
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Link href="/admin/disputes"><StatCard label="Tranh chấp đang mở" tone="warning" icon={<Gavel />} value={s.queue.openDisputes} /></Link>
        <Link href="/admin/reports"><StatCard label="Báo cáo chờ xử lý" tone="warning" icon={<Flag />} value={s.queue.openReports} /></Link>
        <StatCard label="Chờ xác minh danh tính" icon={<ShieldCheck />} value={s.queue.kycPending} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Người dùng mới (30 ngày)" tone="accent" icon={<Users />} value={s.newUsers30d} />
        <StatCard label="Phí nền tảng thu được" tone="success" icon={<Wallet />} value={<MoneyAmount amount={s.money.platformFee} />} />
        <StatCard label="Đang ký quỹ" icon={<Wallet />} value={<MoneyAmount amount={s.money.inEscrow} />} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Counts title="Người dùng đang hoạt động" data={s.users} labels={ROLE} />
        <Counts title="Việc" data={s.jobs} labels={JOB} />
        <Counts title="Hợp đồng" data={s.contracts} labels={CONTRACT} />
      </div>
      <LedgerCheck />
      <AdminOps />
      <Card>
        <CardHeader title="Dòng tiền (sổ cái)" />
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {([['Khách hàng đã nạp', s.money.funded], ['Đã giải ngân cho freelancer', s.money.paidOut], ['Phí nền tảng', s.money.platformFee], ['Đã hoàn khách hàng', s.money.refunded]] as const).map(([l, v]) => (
            <div key={l} className="flex justify-between"><dt className="text-text-secondary">{l}</dt><dd className="font-semibold text-text-primary"><MoneyAmount amount={v} /></dd></div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
