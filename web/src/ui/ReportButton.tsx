'use client';
import { useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { Button } from './Button';
import { Field, SelectField } from './Field';
import { Modal } from './Modal';
import { Toast } from './Toast';

export const REPORT_REASONS: Record<string, string> = {
  spam: 'Spam hoặc quảng cáo',
  fraud: 'Lừa đảo',
  abuse: 'Ngôn từ xúc phạm, quấy rối',
  off_platform: 'Yêu cầu giao dịch ngoài nền tảng',
  other: 'Lý do khác',
};

/** Nút "Báo cáo" mở hộp thoại chọn lý do, gửi POST /reports. Mỗi người chỉ báo một lần cho mỗi đối tượng. */
export function ReportButton({ targetType, targetId, label = 'Báo cáo', compact = false }: { targetType: 'job' | 'user' | 'message'; targetId: string; label?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('spam');
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);

  async function send() {
    setBusy(true); setMsg(null);
    try {
      await call('POST /reports', { body: { targetType, targetId, reason, ...(detail.trim() ? { detail: detail.trim() } : {}) } });
      setMsg({ kind: 'success', text: 'Cảm ơn bạn. Chúng tôi sẽ xem xét báo cáo này.' });
    } catch (e) { setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' }); }
    finally { setBusy(false); }
  }
  const done = msg?.kind === 'success';
  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setMsg(null); }} className={compact ? 'underline opacity-80 hover:opacity-100' : 'text-sm font-medium text-text-secondary underline hover:text-primary'}>{label}</button>
      <Modal open={open} title="Báo cáo vi phạm" onClose={() => setOpen(false)}
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>{done ? 'Đóng' : 'Huỷ'}</Button>{!done && <Button variant="danger" loading={busy} onClick={send}>Gửi báo cáo</Button>}</>}>
        <div className="flex flex-col gap-3">
          <SelectField id={`rr-${targetId}`} label="Lý do" value={reason} onChange={(e) => setReason(e.target.value)}>
            {Object.entries(REPORT_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </SelectField>
          <Field label="Chi tiết (không bắt buộc)" value={detail} maxLength={1000} onChange={(e) => setDetail(e.target.value)} />
          {msg && <Toast kind={msg.kind} message={msg.text} />}
        </div>
      </Modal>
    </>
  );
}
