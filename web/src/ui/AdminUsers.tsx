'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, downloadFile } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Field } from './Field';
import { Download, Users } from './icons';
import { Table } from './Table';
import { Toast } from './Toast';

interface UserRow { id: string; email: string; role: string; full_name: string; kyc_status: string; is_active: boolean; created_at: string }
const ROLE: Record<string, string> = { client: 'Khách hàng', freelancer: 'Freelancer', admin: 'Quản trị' };

/** Quản lý người dùng: tìm, lọc theo vai trò/trạng thái, khóa hoặc mở khóa (cần lý do), xuất CSV. */
export function AdminUsers() {
  const [f, setF] = useState({ q: '', role: '', active: '' });
  const [applied, setApplied] = useState(f);
  const [reason, setReason] = useState('');
  const [items, setItems] = useState<UserRow[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const fail = (e: unknown) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' });

  const load = useCallback(async (a: typeof f, cursor?: string) => {
    setLoading(true);
    try {
      const r = await call<{ items: UserRow[]; nextCursor: string | null }>('GET /admin/users', { query: { q: a.q.trim() || undefined, role: a.role || undefined, active: a.active || undefined, cursor, limit: 30 } });
      setItems((cur) => (cursor ? [...cur, ...r.items] : r.items)); setNext(r.nextCursor);
    } catch (e) { fail(e); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(applied); }, [applied, load]);
  function submit(e: FormEvent) { e.preventDefault(); setApplied({ ...f }); }

  async function toggle(u: UserRow) {
    if (reason.trim().length < 3) { setMsg({ kind: 'danger', text: 'Nhập lý do (ít nhất 3 ký tự) trước khi khóa hoặc mở khóa.' }); return; }
    try {
      await call(u.is_active ? 'POST /admin/users/{id}/lock' : 'POST /admin/users/{id}/unlock', { params: { id: u.id }, body: { reason: reason.trim() } });
      setMsg({ kind: 'success', text: u.is_active ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.' }); load(applied);
    } catch (e) { fail(e); }
  }
  const csvQuery = new URLSearchParams(Object.entries({ q: applied.q.trim(), role: applied.role, active: applied.active }).filter(([, v]) => v)).toString();

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} role="search" aria-label="Lọc người dùng" className="grid gap-3 rounded-xl border border-border-default bg-bg-surface p-4 shadow-sm sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
        <Field label="Email hoặc họ tên" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <label className="flex flex-col gap-1.5 text-sm font-medium text-text-primary">Vai trò
          <select className="min-h-11 rounded-lg border border-border-default bg-bg-surface px-3" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="">Tất cả</option><option value="client">Khách hàng</option><option value="freelancer">Freelancer</option><option value="admin">Quản trị</option>
          </select></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-text-primary">Trạng thái
          <select className="min-h-11 rounded-lg border border-border-default bg-bg-surface px-3" value={f.active} onChange={(e) => setF({ ...f, active: e.target.value })}>
            <option value="">Tất cả</option><option value="true">Đang hoạt động</option><option value="false">Đã khóa</option>
          </select></label>
        <Button type="submit">Lọc</Button>
      </form>
      <Field label="Lý do khóa hoặc mở khóa" hint="Ghi vào nhật ký kiểm toán." value={reason} onChange={(e) => setReason(e.target.value)} />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <div className="flex justify-end">
        <Button variant="secondary" onClick={() => downloadFile(`/admin/users/export${csvQuery ? `?${csvQuery}` : ''}`, 'nguoi-dung.csv').catch(fail)}><Download aria-hidden="true" />Tải CSV</Button>
      </div>
      <Table caption="Người dùng" rowKey={(r) => r.id} rows={items}
        empty={loading ? null : <EmptyState icon={<Users />} title="Không có người dùng phù hợp" description="Thử đổi bộ lọc." />}
        columns={[
          { key: 'n', header: 'Người dùng', cell: (r) => <span><a href={`/admin/users/${r.id}`} className="font-medium text-primary hover:underline">{r.full_name}</a><br /><span className="text-text-secondary">{r.email}</span></span> },
          { key: 'r', header: 'Vai trò', cell: (r) => ROLE[r.role] ?? r.role },
          { key: 'k', header: 'KYC', cell: (r) => r.kyc_status },
          { key: 'c', header: 'Ngày tạo', cell: (r) => formatDate(r.created_at) },
          { key: 's', header: 'Trạng thái', cell: (r) => (r.is_active ? 'Hoạt động' : 'Đã khóa') },
          { key: 'a', header: 'Thao tác', cell: (r) => (r.role === 'admin' ? '' : <Button variant="secondary" onClick={() => toggle(r)}>{r.is_active ? 'Khóa' : 'Mở khóa'}</Button>) },
        ]} />
      {next && !loading && <div className="flex justify-center"><Button variant="secondary" onClick={() => load(applied, next)}>Xem thêm</Button></div>}
    </div>
  );
}
