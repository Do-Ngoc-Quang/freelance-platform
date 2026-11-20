'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { Button } from './Button';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';
import { TextAreaField } from './Field';
import { Toast } from './Toast';

interface Note { id: number; note: string; created_at: string; author: string | null }
interface Contract { id: string; status: string; job_title: string; as_role: string; total: number }

/** Chi tiết người dùng cho quản trị: hợp đồng, phiên và ghi chú nội bộ (lưu trong nhật ký kiểm toán). */
export function AdminUserNotes({ userId }: { userId: string }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const fail = (e: unknown) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' });
  const load = useCallback(() => {
    call<{ items: Note[] }>('GET /admin/users/{id}/notes', { params: { id: userId } }).then((r) => setNotes(r.items)).catch(fail);
    call<{ items: Contract[] }>('GET /admin/users/{id}/contracts', { params: { id: userId } }).then((r) => setContracts(r.items)).catch(fail);
  }, [userId]);
  useEffect(() => { load(); }, [load]);
  async function add(e: FormEvent) {
    e.preventDefault();
    if (text.trim().length < 3) { setMsg({ kind: 'danger', text: 'Ghi chú tối thiểu 3 ký tự' }); return; }
    try { await call('POST /admin/users/{id}/notes', { params: { id: userId }, body: { note: text.trim() } }); setText(''); setMsg({ kind: 'success', text: 'Đã thêm ghi chú.' }); load(); } catch (err) { fail(err); }
  }
  async function revoke() {
    try { const r = await call<{ revoked: number }>('DELETE /admin/users/{id}/sessions', { params: { id: userId } }); setMsg({ kind: 'success', text: `Đã thu hồi ${r.revoked} phiên.` }); } catch (err) { fail(err); }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {msg && <div className="lg:col-span-2"><Toast kind={msg.kind} message={msg.text} /></div>}
      <Card>
        <CardHeader title="Ghi chú nội bộ" />
        <form onSubmit={add} className="mb-3 flex flex-col gap-2" aria-label="Thêm ghi chú">
          <TextAreaField label="Ghi chú" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit">Thêm ghi chú</Button>
        </form>
        <ul className="flex flex-col gap-2 text-sm">
          {notes.map((n) => <li key={n.id}><p className="text-text-primary">{n.note}</p><p className="text-xs text-text-secondary">{n.author ?? 'Hệ thống'} · {formatDate(n.created_at)}</p></li>)}
          {notes.length === 0 && <li className="text-text-secondary">Chưa có ghi chú.</li>}
        </ul>
      </Card>
      <Card>
        <CardHeader title="Hợp đồng" />
        <ul className="flex flex-col gap-2 text-sm">
          {contracts.map((c) => <li key={c.id} className="flex justify-between gap-3"><span>{c.job_title} <span className="text-text-secondary">({c.as_role === 'client' ? 'khách hàng' : 'freelancer'}, {c.status})</span></span><MoneyAmount amount={c.total} /></li>)}
          {contracts.length === 0 && <li className="text-text-secondary">Chưa có hợp đồng.</li>}
        </ul>
        <Button variant="secondary" className="mt-4" onClick={revoke}>Thu hồi mọi phiên đăng nhập</Button>
      </Card>
    </div>
  );
}
