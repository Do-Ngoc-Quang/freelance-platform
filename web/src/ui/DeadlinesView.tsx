'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError, downloadFile } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Download } from './icons';
import { MoneyAmount } from './MoneyAmount';
import { Table } from './Table';
import { Toast } from './Toast';

interface Row { milestone_id: string; title: string; amount: number; status: string; due_date: string; contract_id: string; job_title: string; overdue: boolean }
const STATUS: Record<string, string> = { pending: 'Chờ nạp tiền', funded: 'Đang làm', submitted: 'Chờ duyệt' };

/** Giai đoạn sắp đến hạn và quá hạn của mọi hợp đồng đang chạy. */
export function DeadlinesView() {
  const [days, setDays] = useState(14);
  const [data, setData] = useState<{ overdue: number; items: Row[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ');
  useEffect(() => { call<{ overdue: number; items: Row[] }>('GET /me/deadlines', { query: { days } }).then(setData).catch(fail); }, [days]);
  return (
    <div className="flex flex-col gap-4">
      {err && <Toast kind="danger" message={err} />}
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-text-primary">Khoảng thời gian
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-11 rounded-lg border border-border-default bg-bg-surface px-3">
            {[7, 14, 30, 90].map((d) => <option key={d} value={d}>{d} ngày tới</option>)}
          </select>
        </label>
        <Button variant="secondary" onClick={() => downloadFile('/me/deadlines/export', 'han-giai-doan.csv').catch(fail)}><Download aria-hidden="true" />Tải CSV</Button>
        {data && data.overdue > 0 && <p role="status" className="text-sm font-medium text-danger">{data.overdue} giai đoạn đã quá hạn</p>}
      </div>
      {data && (
        <Table caption="Giai đoạn sắp đến hạn" rows={data.items} rowKey={(r) => r.milestone_id}
          empty={<EmptyState title="Không có giai đoạn nào đến hạn" description="Các giai đoạn có ngày hạn sẽ hiện ở đây." />}
          columns={[
            { key: 'job', header: 'Việc', cell: (r) => <Link href={`/contracts/${r.contract_id}`} className="font-medium text-primary hover:underline">{r.job_title}</Link> },
            { key: 'title', header: 'Giai đoạn', cell: (r) => r.title },
            { key: 'due', header: 'Hạn', cell: (r) => <span className={r.overdue ? 'font-semibold text-danger' : ''}>{formatDate(r.due_date)}{r.overdue && ' (quá hạn)'}</span> },
            { key: 'st', header: 'Trạng thái', cell: (r) => STATUS[r.status] ?? r.status },
            { key: 'amt', header: 'Số tiền', align: 'right', cell: (r) => <MoneyAmount amount={r.amount} /> },
          ]} />
      )}
    </div>
  );
}
