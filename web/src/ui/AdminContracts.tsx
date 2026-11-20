'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { MoneyAmount } from './MoneyAmount';
import { Table } from './Table';
import { Toast } from './Toast';

interface Row { id: string; status: string; job_title: string; client_name: string; freelancer_name: string; total: number; created_at: string }
const STATUS: Record<string, string> = { active: 'Đang thực hiện', completed: 'Đã hoàn thành', cancelled: 'Đã hủy', disputed: 'Đang tranh chấp' };

/** Danh sách hợp đồng toàn hệ thống cho quản trị, lọc theo trạng thái, tải thêm theo trang. */
export function AdminContracts() {
  const [status, setStatus] = useState('');
  const [items, setItems] = useState<Row[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async (s: string, cursor?: string) => {
    try {
      const r = await call<{ items: Row[]; nextCursor: string | null }>('GET /admin/contracts', { query: { status: s || undefined, cursor, limit: 30 } });
      setItems((cur) => (cursor ? [...cur, ...r.items] : r.items)); setNext(r.nextCursor);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'); }
  }, []);
  useEffect(() => { load(status); }, [status, load]);
  return (
    <div className="flex flex-col gap-4">
      {err && <Toast kind="danger" message={err} />}
      <label className="flex max-w-xs flex-col gap-1.5 text-sm font-medium text-text-primary">Trạng thái
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-11 rounded-lg border border-border-default bg-bg-surface px-3">
          <option value="">Tất cả</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <Table caption="Hợp đồng" rows={items} rowKey={(r) => r.id} empty={<EmptyState title="Chưa có hợp đồng" description="Hợp đồng sẽ hiện ở đây khi khách hàng chọn báo giá." />}
        columns={[
          { key: 'job', header: 'Việc', cell: (r) => r.job_title },
          { key: 'c', header: 'Khách hàng', cell: (r) => r.client_name },
          { key: 'f', header: 'Freelancer', cell: (r) => r.freelancer_name },
          { key: 's', header: 'Trạng thái', cell: (r) => STATUS[r.status] ?? r.status },
          { key: 'd', header: 'Ngày tạo', cell: (r) => formatDate(r.created_at) },
          { key: 't', header: 'Tổng giá trị', align: 'right', cell: (r) => <MoneyAmount amount={r.total} /> },
        ]} />
      {next && <Button variant="secondary" onClick={() => load(status, next)}>Tải thêm</Button>}
    </div>
  );
}
