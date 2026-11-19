'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { filterBy } from '@/lib/filters';
import { Button } from './Button';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { FilterBar } from './FilterBar';
import { Field, SelectField } from './Field';
import { Toast } from './Toast';
import { Gavel } from './icons';

interface Dispute { id: string; milestone_id: string; reason: string; status: string; created_at: string }
const OPEN = ['open', 'under_review'];
const LABEL: Record<string, string> = { open: 'Mới mở', under_review: 'Đang xem xét', resolved_client: 'Đã hoàn cho khách hàng', resolved_freelancer: 'Đã trả freelancer', resolved_split: 'Đã chia' };

export function AdminDisputes() {
  const [list, setList] = useState<Dispute[] | null>(null);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [form, setForm] = useState<Record<string, { outcome: string; amount: string; note: string }>>({});
  const fail = (e: unknown) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' });
  const load = useCallback(() => call<Dispute[]>('GET /admin/disputes').then(setList).catch(fail), []);
  useEffect(() => { load(); }, [load]);
  const f = (id: string) => form[id] ?? { outcome: 'client', amount: '', note: '' };
  const set = (id: string, patch: Partial<{ outcome: string; amount: string; note: string }>) => setForm({ ...form, [id]: { ...f(id), ...patch } });

  async function resolve(id: string) {
    const v = f(id);
    setMsg(null);
    try {
      await call('POST /admin/disputes/{id}/resolve', { params: { id }, body: {
        outcome: v.outcome, note: v.note, ...(v.outcome === 'split' ? { freelancerAmount: Number(v.amount.replace(/[.,\s]/g, '')) } : {}) } });
      setMsg({ kind: 'success', text: 'Đã phân xử tranh chấp.' });
      await load();
    } catch (e) { fail(e); }
  }

  if (!list) return msg ? <Toast kind="danger" message={msg.text} /> : null;
  const shown = filterBy(list, { q, status }, { status: (d) => d.status, text: (d) => d.reason });
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <FilterBar idPrefix="dp" q={q} onQ={setQ} status={status} onStatus={setStatus} label="Tìm theo lý do" options={LABEL} />
      {shown.length === 0 ? <EmptyState icon={<Gavel />} title={list.length === 0 ? "Chưa có tranh chấp" : "Không có tranh chấp phù hợp"} description={list.length === 0 ? "Tranh chấp do các bên mở sẽ hiện ở đây." : "Thử đổi từ khóa hoặc trạng thái."} /> : (
        <ul className="flex flex-col gap-3">
          {shown.map((d) => (
            <li key={d.id}><Card>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${OPEN.includes(d.status) ? 'bg-danger-soft text-on-danger-soft' : 'bg-bg-subtle text-text-secondary'}`}>
                  <Gavel aria-hidden="true" className="size-3.5" />{LABEL[d.status] ?? d.status}
                </span>
                <span className="text-sm text-text-secondary">{formatDate(d.created_at)}</span>
              </div>
              <p className="mt-3 text-text-primary">{d.reason}</p>
              {OPEN.includes(d.status) && (
                <div className="mt-4 flex flex-col gap-3 border-t border-border-default pt-4">
                  <SelectField id={`o-${d.id}`} label="Kết quả" value={f(d.id).outcome} onChange={(e) => set(d.id, { outcome: e.target.value })}>
                    <option value="client">Hoàn toàn bộ cho client</option>
                    <option value="freelancer">Trả toàn bộ cho freelancer</option>
                    <option value="split">Chia</option>
                  </SelectField>
                  {f(d.id).outcome === 'split' && <Field label="Phần freelancer nhận (₫, trước phí)" inputMode="numeric" value={f(d.id).amount} onChange={(e) => set(d.id, { amount: e.target.value })} />}
                  <Field label="Ghi chú phân xử" value={f(d.id).note} hint="Tối thiểu 5 ký tự" onChange={(e) => set(d.id, { note: e.target.value })} />
                  <div><Button onClick={() => resolve(d.id)}>Phân xử</Button></div>
                </div>
              )}
            </Card></li>
          ))}
        </ul>
      )}
    </div>
  );
}
