'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { Button } from './Button';
import { Card } from './Card';
import { Field } from './Field';
import { Toast } from './Toast';

interface Promo { code: string; discount_bps: number; max_uses: number | null; used_count: number; expires_at: string | null }

/** Quản trị mã giảm phí nền tảng (mặc định chỉ cho hợp đồng đầu tiên của khách hàng). */
export function AdminPromos() {
  const [list, setList] = useState<Promo[]>([]);
  const [f, setF] = useState({ code: '', percent: '', maxUses: '' });
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const fail = (e: unknown) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' });
  const load = useCallback(() => call<{ items: Promo[] }>('GET /admin/fee-promos').then((r) => setList(r.items)).catch(fail), []);
  useEffect(() => { load(); }, [load]);
  async function create(e: FormEvent) {
    e.preventDefault(); setMsg(null);
    const pct = Number(f.percent.replace(',', '.'));
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(f.code) || !(pct > 0 && pct <= 50)) { setMsg({ kind: 'danger', text: 'Mã gồm 3–32 ký tự chữ/số, mức giảm trong (0, 50] điểm phần trăm' }); return; }
    try {
      await call('POST /admin/fee-promos', { body: { code: f.code, discountBps: Math.round(pct * 100), ...(f.maxUses ? { maxUses: Number(f.maxUses) } : {}) } });
      setF({ code: '', percent: '', maxUses: '' }); setMsg({ kind: 'success', text: 'Đã tạo mã.' }); await load();
    } catch (err) { fail(err); }
  }
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <Card>
        <form onSubmit={create} noValidate aria-label="Tạo mã giảm phí" className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <Field label="Mã" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
          <Field label="Giảm (điểm %)" inputMode="decimal" value={f.percent} onChange={(e) => setF({ ...f, percent: e.target.value })} />
          <Field label="Số lượt tối đa" inputMode="numeric" value={f.maxUses} onChange={(e) => setF({ ...f, maxUses: e.target.value })} />
          <Button type="submit">Tạo mã</Button>
        </form>
      </Card>
      <Card padding="none"><ul className="divide-y divide-border-default">
        {list.length === 0 && <li className="px-5 py-4 text-sm text-text-secondary">Chưa có mã giảm phí.</li>}
        {list.map((p) => (
          <li key={p.code} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm">
            <span className="font-semibold text-text-primary">{p.code} · giảm {p.discount_bps / 100} điểm %</span>
            <span className="text-text-secondary">Đã dùng {p.used_count}{p.max_uses ? `/${p.max_uses}` : ''}{p.expires_at ? ` · hết hạn ${formatDate(p.expires_at)}` : ''}</span>
          </li>
        ))}
      </ul></Card>
    </div>
  );
}
