'use client';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { toProposalPayload, validateProposal, type ProposalErrors } from '@/lib/proposal';
import { Button } from './Button';
import { Field } from './Field';
import { Toast } from './Toast';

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
      <div className="flex flex-col gap-1">
        <label htmlFor="cover" className="text-sm font-medium text-text-primary">Thư giới thiệu</label>
        <textarea id="cover" rows={5} value={v.coverLetter} onChange={(e) => setV({ ...v, coverLetter: e.target.value })}
          aria-invalid={errors.coverLetter ? true : undefined} aria-describedby={errors.coverLetter ? 'cover-err' : undefined}
          className={`rounded-md border bg-bg-surface p-3 text-base text-text-primary ${errors.coverLetter ? 'border-danger' : 'border-border-control'}`} />
        {errors.coverLetter && <p id="cover-err" className="text-sm text-on-danger-soft">Lỗi: {errors.coverLetter}</p>}
      </div>
      <Field label="Giá chào (₫)" inputMode="numeric" value={v.bidAmount} error={errors.bidAmount} onChange={(e) => setV({ ...v, bidAmount: e.target.value })} />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <Button type="submit" loading={busy}>Gửi proposal</Button>
    </form>
  );
}
