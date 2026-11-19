'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { toMilestonePayload, validateMilestones, type MilestoneRow } from '@/lib/milestones';
import Link from 'next/link';
import { Button } from './Button';
import { ChatPanel } from './ChatPanel';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { Field } from './Field';
import { MoneyAmount } from './MoneyAmount';
import { StatusBadge } from './StatusBadge';
import { Toast } from './Toast';
import { Avatar } from './Avatar';

interface Proposal { id: string; freelancer_id: string; full_name: string; cover_letter: string; bid_amount: string | number; status: string }

/** Dành cho client chủ job: xem báo giá, chọn vào danh sách, từ chối hoặc nhận (tạo hợp đồng + milestone). */
export function ProposalsPanel({ jobId, onAccepted }: { jobId: string; onAccepted?: (contractId: string) => void }) {
  const [list, setList] = useState<Proposal[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [chatWith, setChatWith] = useState<string | null>(null);
  const [promo, setPromo] = useState('');
  const [rows, setRows] = useState<MilestoneRow[]>([{ title: 'Toàn bộ dự án', amount: '' }]);
  const fail = (e: unknown) => setMsg(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ');

  const load = useCallback(() => call<Proposal[]>('GET /jobs/{id}/proposals', { params: { id: jobId } }).then(setList).catch(fail), [jobId]);
  useEffect(() => { load(); }, [load]);

  async function act(id: string, ep: 'POST /proposals/{id}/shortlist' | 'POST /proposals/{id}/reject') {
    setMsg(null);
    try { await call(ep, { params: { id } }); await load(); } catch (e) { fail(e); }
  }

  async function accept(p: Proposal) {
    const bid = Number(p.bid_amount);
    const err = validateMilestones(rows, bid);
    if (err) { setMsg(err); return; }
    setMsg(null);
    try {
      const c = await call<{ id: string }>('POST /proposals/{id}/accept', { params: { id: p.id }, body: { milestones: toMilestonePayload(rows), ...(promo.trim() ? { promoCode: promo.trim() } : {}) } });
      onAccepted?.(c.id);
    } catch (e) { fail(e); }
  }

  if (!list) return msg ? <Toast kind="danger" message={msg} /> : null;
  return (
    <section aria-labelledby="props" className="flex flex-col gap-3">
      <h2 id="props" className="text-lg font-semibold text-text-primary">Báo giá nhận được{list.length ? ` (${list.length})` : ''}</h2>
      {msg && <Toast kind="danger" message={msg} />}
      {list.length === 0 ? <EmptyState title="Chưa có báo giá" description="Khi freelancer gửi đề xuất, chúng sẽ hiện ở đây." /> : (
        <ul className="flex flex-col gap-3">
          {list.map((p) => (
            <li key={p.id}><Card>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar name={p.full_name} />
                  <span className="min-w-0">
                    <Link href={`/freelancers/${p.freelancer_id}`} className="block font-semibold text-text-primary hover:text-primary hover:underline">{p.full_name}</Link>
                    <span className="block text-sm text-text-secondary">Giá chào <MoneyAmount amount={Number(p.bid_amount)} className="font-semibold text-text-primary" /></span>
                  </span>
                </span>
                <StatusBadge kind="proposal" value={p.status} />
              </div>
              <p className="mt-4 whitespace-pre-wrap text-sm text-text-primary">{p.cover_letter}</p>
              <div className="mt-2">
                <Button variant="ghost" size="sm" onClick={() => setChatWith(chatWith === p.freelancer_id ? null : p.freelancer_id)} aria-expanded={chatWith === p.freelancer_id}>
                  {chatWith === p.freelancer_id ? 'Ẩn trò chuyện' : `Trò chuyện với ${p.full_name}`}
                </Button>
                {chatWith === p.freelancer_id && <div className="mt-2"><ChatPanel jobId={jobId} freelancerId={p.freelancer_id} title={`Trò chuyện với ${p.full_name}`} /></div>}
              </div>
              {['submitted', 'shortlisted'].includes(p.status) && accepting !== p.id && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button onClick={() => { setAccepting(p.id); setRows([{ title: 'Toàn bộ dự án', amount: String(p.bid_amount) }]); }}>Nhận báo giá</Button>
                  {p.status === 'submitted' && <Button variant="secondary" onClick={() => act(p.id, 'POST /proposals/{id}/shortlist')}>Chọn vào danh sách</Button>}
                  <Button variant="ghost" onClick={() => act(p.id, 'POST /proposals/{id}/reject')}>Từ chối</Button>
                </div>
              )}
              {accepting === p.id && (
                <fieldset className="mt-4 flex flex-col gap-3 rounded-xl border border-border-default bg-bg-subtle p-4">
                  <legend className="text-sm font-medium text-text-primary">Chia giai đoạn (tổng phải bằng giá chào)</legend>
                  {rows.map((r, i) => (
                    <div key={i} className="grid gap-2 sm:grid-cols-[1fr_10rem]">
                      <Field label={`Giai đoạn ${i + 1}: tên`} value={r.title} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                      <Field label="Số tiền (₫)" inputMode="numeric" value={r.amount} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                    </div>
                  ))}
                  <Field label="Mã giảm phí (không bắt buộc)" hint="Mã giảm phí nền tảng, nếu bạn có." value={promo} onChange={(e) => setPromo(e.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setRows([...rows, { title: '', amount: '' }])}>Thêm milestone</Button>
                    <Button onClick={() => accept(p)}>Xác nhận nhận</Button>
                    <Button variant="ghost" onClick={() => setAccepting(null)}>Huỷ</Button>
                  </div>
                </fieldset>
              )}
            </Card></li>
          ))}
        </ul>
      )}
    </section>
  );
}
