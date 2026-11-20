'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';

interface Ops {
  disputes: { total: number; avgResolutionHours: number };
  reports: { byReason: Record<string, number> };
  fees: { total: number; byMonth: { month: string; fees: number }[] };
  outbox: { pending: number; oldestPendingSeconds: number; healthy: boolean };
}
const REASON: Record<string, string> = { spam: 'Spam', fraud: 'Lừa đảo', abuse: 'Lạm dụng', off_platform: 'Giao dịch ngoài nền tảng', other: 'Khác' };

/** Chỉ số vận hành: thời gian xử lý tranh chấp, lý do báo cáo, phí theo tháng, sức khỏe hàng đợi sự kiện. */
export function AdminOps() {
  const [o, setO] = useState<Ops | null>(null);
  useEffect(() => {
    Promise.all([
      call<Ops['disputes']>('GET /admin/disputes/stats'), call<Ops['reports']>('GET /admin/reports/stats'),
      call<Ops['fees']>('GET /admin/fees/summary'), call<Ops['outbox']>('GET /admin/outbox/health'),
    ]).then(([disputes, reports, fees, outbox]) => setO({ disputes, reports, fees, outbox })).catch(() => setO(null));
  }, []);
  if (!o) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Card>
        <CardHeader title="Xử lý tranh chấp" />
        <p className="text-sm text-text-secondary">{o.disputes.total} tranh chấp · trung bình {o.disputes.avgResolutionHours} giờ để giải quyết</p>
      </Card>
      <Card>
        <CardHeader title="Hàng đợi sự kiện" />
        <p role="status" className={`text-sm font-medium ${o.outbox.healthy ? 'text-success' : 'text-danger'}`}>
          {o.outbox.healthy ? 'Hoạt động bình thường' : 'Có sự kiện tồn đọng quá 5 phút'} · {o.outbox.pending} chờ phát
        </p>
      </Card>
      <Card>
        <CardHeader title="Báo cáo theo lý do" />
        {Object.keys(o.reports.byReason).length === 0 ? <p className="text-sm text-text-secondary">Chưa có báo cáo.</p> : (
          <dl className="grid gap-1 text-sm">{Object.entries(o.reports.byReason).map(([k, n]) => <div key={k} className="flex justify-between"><dt className="text-text-secondary">{REASON[k] ?? k}</dt><dd className="font-semibold tabular-nums">{n}</dd></div>)}</dl>
        )}
      </Card>
      <Card>
        <CardHeader title="Phí nền tảng theo tháng" />
        {o.fees.byMonth.length === 0 ? <p className="text-sm text-text-secondary">Chưa có phí.</p> : (
          <dl className="grid gap-1 text-sm">{o.fees.byMonth.map((m) => <div key={m.month} className="flex justify-between"><dt className="text-text-secondary">{m.month}</dt><dd className="font-semibold"><MoneyAmount amount={m.fees} /></dd></div>)}</dl>
        )}
      </Card>
    </div>
  );
}
