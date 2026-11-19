'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, downloadFile } from '@/lib/api';
import { call } from '@/lib/client';
import { Button } from './Button';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { Field } from './Field';
import { Download, Wallet } from './icons';
import { MoneyAmount } from './MoneyAmount';
import { Skeleton } from './Skeleton';
import { StatCard } from './StatCard';
import { Table } from './Table';
import { Toast } from './Toast';

interface Summary {
  role: 'client' | 'freelancer'; currency: string; pendingInEscrow: number; byMonth: { month: string; amount: number }[];
  funded?: number; refunded?: number; netSpent?: number; earned?: number; feesPaid?: number;
}

/** Báo cáo thu chi cá nhân (từ sổ cái) kèm tải CSV; khách hàng thấy khoản chi, freelancer thấy khoản thu. */
export function FinanceView() {
  const [range, setRange] = useState({ from: '', to: '' });
  const [applied, setApplied] = useState(range);
  const [data, setData] = useState<Summary | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ');
  const query = (r: typeof range) => ({ ...(r.from ? { from: r.from } : {}), ...(r.to ? { to: r.to } : {}) });

  const load = useCallback((r: typeof range) => {
    setErr(null); setData(null);
    call<Summary>('GET /me/finance', { query: query(r) }).then(setData).catch(fail);
  }, []);
  useEffect(() => { load(applied); }, [applied, load]);

  async function exportCsv() {
    setBusy(true); setErr(null);
    try {
      const qs = new URLSearchParams(query(applied)).toString();
      await downloadFile(`/me/finance/export${qs ? `?${qs}` : ''}`, 'thu-chi.csv');
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  const client = data?.role === 'client';
  return (
    <div className="flex flex-col gap-6">
      {err && <Toast kind="danger" message={err} />}
      <Card>
        <form onSubmit={(e) => { e.preventDefault(); setApplied({ ...range }); }} aria-label="Khoảng thời gian" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
          <Field label="Từ ngày" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
          <Field label="Đến ngày" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
          <Button type="submit" variant="secondary">Xem</Button>
          <Button type="button" loading={busy} onClick={exportCsv}><Download aria-hidden="true" />Tải CSV</Button>
        </form>
      </Card>
      {!data && !err && <div aria-busy="true" className="grid gap-4 sm:grid-cols-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>}
      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {client ? (<>
              <StatCard label="Đã nạp" icon={<Wallet />} value={<MoneyAmount amount={data.funded ?? 0} />} />
              <StatCard label="Đã hoàn lại" tone="success" icon={<Wallet />} value={<MoneyAmount amount={data.refunded ?? 0} />} />
              <StatCard label="Chi thực tế" tone="accent" icon={<Wallet />} value={<MoneyAmount amount={data.netSpent ?? 0} />} hint="Đã nạp trừ đã hoàn" />
            </>) : (<>
              <StatCard label="Đã nhận (sau phí)" tone="success" icon={<Wallet />} value={<MoneyAmount amount={data.earned ?? 0} />} />
              <StatCard label="Phí nền tảng đã trả" tone="warning" icon={<Wallet />} value={<MoneyAmount amount={data.feesPaid ?? 0} />} />
              <StatCard label="Đang ký quỹ" icon={<Wallet />} value={<MoneyAmount amount={data.pendingInEscrow} />} hint="Chưa giải ngân" />
            </>)}
          </div>
          {client && <p className="text-sm text-text-secondary">Đang ký quỹ chờ giải ngân: <MoneyAmount amount={data.pendingInEscrow} className="font-semibold text-text-primary" /></p>}
          <Table caption={client ? 'Chi theo tháng' : 'Thu theo tháng'} rowKey={(r) => r.month} rows={data.byMonth}
            empty={<EmptyState icon={<Wallet />} title="Chưa có giao dịch trong khoảng này" description="Khi có nạp tiền hoặc giải ngân, số liệu sẽ hiện ở đây." />}
            columns={[
              { key: 'm', header: 'Tháng', cell: (r) => r.month },
              { key: 'a', header: client ? 'Chi' : 'Thu', align: 'right', cell: (r) => <MoneyAmount amount={r.amount} /> },
            ]} />
        </>
      )}
    </div>
  );
}
