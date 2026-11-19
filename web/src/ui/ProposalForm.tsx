'use client';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { toProposalPayload, validateProposal, type ProposalErrors } from '@/lib/proposal';
import { Button } from './Button';
import { Field, TextAreaField } from './Field';
import { Toast } from './Toast';
import { Send, Wallet } from './icons';

export function ProposalForm({ jobId }: { jobId: string }) {
  const [v, setV] = useState({ coverLetter: '', bidAmount: '' });
  const [errors, setErrors] = useState<ProposalErrors>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateProposal(v);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setMsg(null);
    try {
      await call('POST /jobs/{id}/proposals', { params: { id: jobId }, body: toProposalPayload(v) });
      setMsg({ kind: 'success', text: 'Đã gửi proposal.' });
    } catch (err) {
      setMsg({ kind: 'danger', text: err instanceof ApiError ? err.message : 'Không kết nối được máy chủ' });
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-label="Gửi proposal">
      <TextAreaField id="cover" label="Thư giới thiệu" rows={6} value={v.coverLetter} error={errors.coverLetter}
        placeholder="Bạn đã làm việc tương tự chưa? Bạn sẽ tiếp cận việc này thế nào?" onChange={(e) => setV({ ...v, coverLetter: e.target.value })} />
      <Field label="Giá chào (₫)" icon={<Wallet />} inputMode="numeric" value={v.bidAmount} error={errors.bidAmount} onChange={(e) => setV({ ...v, bidAmount: e.target.value })} />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <div><Button type="submit" loading={busy}><Send aria-hidden="true" />Gửi proposal</Button></div>
    </form>
  );
}
