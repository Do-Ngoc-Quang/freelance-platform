'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { toProposalPayload, validateProposal, type ProposalErrors } from '@/lib/proposal';
import { Button } from './Button';
import { Field, SelectField, TextAreaField } from './Field';
import { Toast } from './Toast';
import { Send, Wallet } from './icons';

export function ProposalForm({ jobId }: { jobId: string }) {
  const [v, setV] = useState({ coverLetter: '', bidAmount: '' });
  const [errors, setErrors] = useState<ProposalErrors>({});
  const [busy, setBusy] = useState(false);
  const [tpls, setTpls] = useState<{ id: string; name: string; body: string }[]>([]);
  const [tpl, setTpl] = useState('');
  const [tplName, setTplName] = useState('');
  useEffect(() => { call<{ items: { id: string; name: string; body: string }[] }>('GET /proposal-templates').then((r) => setTpls(r.items)).catch(() => undefined); }, []);
  async function saveTpl() {
    setMsg(null);
    if (v.coverLetter.trim().length < 10) { setMsg({ kind: 'danger', text: 'Thư cần ít nhất 10 ký tự để lưu làm mẫu' }); return; }
    if (!tplName.trim()) { setMsg({ kind: 'danger', text: 'Đặt tên cho mẫu' }); return; }
    try {
      const t = await call<{ id: string; name: string; body: string }>('POST /proposal-templates', { body: { name: tplName.trim(), body: v.coverLetter } });
      setTpls([t, ...tpls]); setTplName(''); setMsg({ kind: 'success', text: 'Đã lưu mẫu.' });
    } catch (err) { setMsg({ kind: 'danger', text: err instanceof ApiError ? err.message : 'Không kết nối được máy chủ' }); }
  }
  async function delTpl() {
    try { await call('DELETE /proposal-templates/{id}', { params: { id: tpl } }); setTpls(tpls.filter((t) => t.id !== tpl)); setTpl(''); }
    catch (err) { setMsg({ kind: 'danger', text: err instanceof ApiError ? err.message : 'Không kết nối được máy chủ' }); }
  }
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateProposal(v);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setMsg(null);
    try {
      await call('POST /jobs/{id}/proposals', { params: { id: jobId }, body: toProposalPayload(v) });
      setMsg({ kind: 'success', text: 'Đã gửi báo giá.' });
    } catch (err) {
      setMsg({ kind: 'danger', text: err instanceof ApiError ? err.message : 'Không kết nối được máy chủ' });
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-label="Gửi báo giá">
      {tpls.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1"><SelectField label="Dùng mẫu báo giá" value={tpl} onChange={(e) => { setTpl(e.target.value); const t = tpls.find((x) => x.id === e.target.value); if (t) setV({ ...v, coverLetter: t.body }); }}>
            <option value="">Không dùng mẫu</option>
            {tpls.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </SelectField></div>
          {tpl && <Button variant="ghost" size="sm" onClick={delTpl}>Xoá mẫu</Button>}
        </div>
      )}
      <TextAreaField id="cover" label="Thư giới thiệu" rows={6} value={v.coverLetter} error={errors.coverLetter}
        placeholder="Bạn đã làm việc tương tự chưa? Bạn sẽ tiếp cận việc này thế nào?" onChange={(e) => setV({ ...v, coverLetter: e.target.value })} />
      <Field label="Giá chào (₫)" icon={<Wallet />} inputMode="numeric" value={v.bidAmount} error={errors.bidAmount} onChange={(e) => setV({ ...v, bidAmount: e.target.value })} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1"><Field label="Lưu thư này làm mẫu (đặt tên)" value={tplName} onChange={(e) => setTplName(e.target.value)} /></div>
        <Button variant="secondary" size="sm" onClick={saveTpl}>Lưu mẫu</Button>
      </div>
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <div><Button type="submit" loading={busy}><Send aria-hidden="true" />Gửi báo giá</Button></div>
    </form>
  );
}
