'use client';
import { useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { Button } from './Button';
import { TextAreaField, SelectField } from './Field';
import { Modal } from './Modal';
import { Toast } from './Toast';

interface MyJob { id: string; title: string; status: string }

/** Client mời freelancer báo giá cho một việc đang mở của mình. */
export function InviteButton({ freelancerId }: { freelancerId: string }) {
  const [open, setOpen] = useState(false);
  const [jobs, setJobs] = useState<MyJob[]>([]);
  const [jobId, setJobId] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const fail = (e: unknown) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' });

  async function show() {
    setOpen(true); setMsg(null);
    try {
      const r = await call<{ items: MyJob[] }>('GET /jobs/mine');
      const mine = r.items.filter((j) => j.status === 'open');
      setJobs(mine); setJobId(mine[0]?.id ?? '');
    } catch (e) { fail(e); }
  }
  async function send() {
    if (!jobId) { setMsg({ kind: 'danger', text: 'Chọn một việc đang mở' }); return; }
    setBusy(true); setMsg(null);
    try {
      await call('POST /jobs/{id}/invites', { params: { id: jobId }, body: { freelancerId, ...(message.trim() ? { message: message.trim() } : {}) } });
      setMsg({ kind: 'success', text: 'Đã gửi lời mời.' });
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  return (
    <>
      <Button variant="secondary" size="sm" onClick={show}>Mời báo giá</Button>
      <Modal open={open} title="Mời freelancer báo giá" onClose={() => setOpen(false)}
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Đóng</Button><Button loading={busy} onClick={send} disabled={!jobs.length}>Gửi lời mời</Button></>}>
        <div className="flex flex-col gap-3">
          {msg && <Toast kind={msg.kind} message={msg.text} />}
          {jobs.length === 0 ? <p className="text-sm text-text-secondary">Bạn chưa có việc nào đang mở để mời.</p> : (
            <SelectField label="Việc cần báo giá" value={jobId} onChange={(e) => setJobId(e.target.value)}>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </SelectField>
          )}
          <TextAreaField id="invite-msg" label="Lời nhắn (không bắt buộc)" rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
        </div>
      </Modal>
    </>
  );
}
