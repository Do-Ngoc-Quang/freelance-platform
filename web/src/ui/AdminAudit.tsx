'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import type { AuditPage, AuditRow } from '@/lib/types';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Field } from './Field';
import { FileText } from './icons';
import { Table } from './Table';
import { Toast } from './Toast';

const when = (iso: string) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(iso));

/** Nhật ký kiểm toán (chỉ đọc) cho quản trị: lọc theo hành động/đối tượng, tải thêm theo cursor. */
export function AdminAudit() {
  const [f, setF] = useState({ action: '', entity: '' });
  const [applied, setApplied] = useState(f);
  const [items, setItems] = useState<AuditRow[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (a: typeof f, cursor?: string) => {
    setLoading(true); setErr(null);
    try {
      const r = await call<AuditPage>('GET /admin/audit', { query: { action: a.action.trim() || undefined, entity: a.entity.trim() || undefined, cursor, limit: 50 } });
      setItems((cur) => (cursor ? [...cur, ...r.items] : r.items)); setNext(r.nextCursor);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(applied); }, [applied, load]);
  function submit(e: FormEvent) { e.preventDefault(); setApplied({ ...f }); }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} role="search" aria-label="Lọc nhật ký" className="grid gap-3 rounded-xl border border-border-default bg-bg-surface p-4 shadow-sm sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="Hành động" placeholder="user.locked" value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })} />
        <Field label="Đối tượng" placeholder="user, dispute…" value={f.entity} onChange={(e) => setF({ ...f, entity: e.target.value })} />
        <Button type="submit">Lọc</Button>
      </form>
      {err && <Toast kind="danger" message={err} />}
      <Table caption="Nhật ký kiểm toán" rowKey={(r) => String(r.id)} rows={items}
        empty={loading ? null : <EmptyState icon={<FileText />} title="Chưa có bản ghi phù hợp" description="Các thao tác quản trị được ghi lại ở đây." />}
        columns={[
          { key: 't', header: 'Thời gian', cell: (r) => when(r.created_at) },
          { key: 'a', header: 'Hành động', cell: (r) => r.action },
          { key: 'e', header: 'Đối tượng', cell: (r) => `${r.entity} · ${r.entity_id.slice(0, 8)}` },
          { key: 'u', header: 'Người thực hiện', cell: (r) => r.actor_name ?? 'Hệ thống' },
          { key: 'd', header: 'Chi tiết', cell: (r) => (r.detail ? JSON.stringify(r.detail) : '') },
        ]} />
      {next && !loading && <div className="flex justify-center"><Button variant="secondary" onClick={() => load(applied, next)}>Xem thêm</Button></div>}
    </div>
  );
}
