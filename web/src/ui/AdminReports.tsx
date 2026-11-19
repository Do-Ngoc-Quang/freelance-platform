'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import type { ReportRow } from '@/lib/types';
import { Button } from './Button';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { Field } from './Field';
import { Flag } from './icons';
import { REPORT_REASONS } from './ReportButton';
import { Toast } from './Toast';

const TARGET: Record<string, string> = { job: 'Việc làm', user: 'Người dùng', message: 'Tin nhắn' };

/** Hàng đợi báo cáo vi phạm cho quản trị viên: xử lý/bỏ qua, và khóa/mở khóa người dùng bị báo. */
export function AdminReports() {
  const [list, setList] = useState<ReportRow[] | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const fail = (e: unknown) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' });
  const load = useCallback(() => call<ReportRow[]>('GET /admin/reports').then(setList).catch(fail), []);
  useEffect(() => { load(); }, [load]);

  async function resolve(r: ReportRow, status: 'resolved' | 'dismissed') {
    setMsg(null);
    try { await call('POST /admin/reports/{id}/resolve', { params: { id: r.id }, body: { status, note: note[r.id] ?? '' } }); setMsg({ kind: 'success', text: 'Đã xử lý báo cáo.' }); await load(); }
    catch (e) { fail(e); }
  }
  async function lock(r: ReportRow) {
    if (!window.confirm('Khóa tài khoản này? Họ sẽ bị đăng xuất ngay và không đăng nhập lại được.')) return;
    setMsg(null);
    try { await call('POST /admin/users/{id}/lock', { params: { id: r.target_id }, body: { reason: note[r.id] || `Theo báo cáo ${r.id.slice(0, 8)}: ${REPORT_REASONS[r.reason]}` } }); setMsg({ kind: 'success', text: 'Đã khóa tài khoản.' }); }
    catch (e) { fail(e); }
  }

  if (!list) return msg ? <Toast kind="danger" message={msg.text} /> : null;
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      {list.length === 0 ? <EmptyState icon={<Flag />} title="Không có báo cáo chờ xử lý" description="Báo cáo vi phạm từ người dùng sẽ hiện ở đây." /> : (
        <ul className="flex flex-col gap-3">
          {list.map((r) => (
            <li key={r.id}><Card>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold text-on-warning-soft"><Flag aria-hidden="true" className="size-3.5" />{TARGET[r.target_type]} · {REPORT_REASONS[r.reason] ?? r.reason}</span>
                <span className="text-sm text-text-secondary">{formatDate(r.created_at)}</span>
              </div>
              <p className="mt-3 text-sm text-text-secondary">Người báo: {r.reporter_name}{r.report_count > 1 ? ` · đối tượng này đã bị báo ${r.report_count} lần` : ''}</p>
              {r.detail && <p className="mt-2 text-text-primary">{r.detail}</p>}
              <p className="mt-2 break-all text-xs text-text-secondary">Mã đối tượng: {r.target_id}</p>
              <div className="mt-4 flex flex-col gap-3 border-t border-border-default pt-4">
                <Field label="Ghi chú xử lý" value={note[r.id] ?? ''} hint="Tối thiểu 3 ký tự" onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} />
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => resolve(r, 'resolved')}>Đã xử lý</Button>
                  <Button variant="secondary" onClick={() => resolve(r, 'dismissed')}>Bỏ qua</Button>
                  {r.target_type === 'user' && <Button variant="danger" onClick={() => lock(r)}>Khóa tài khoản</Button>}
                </div>
              </div>
            </Card></li>
          ))}
        </ul>
      )}
    </div>
  );
}
