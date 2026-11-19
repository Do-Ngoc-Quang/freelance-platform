'use client';
import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { Button } from './Button';
import { BadgeCheck } from './icons';
import { Toast } from './Toast';

const COPY: Record<string, { title: string; text: string }> = {
  none: { title: 'Chưa xác minh', text: 'Xác minh danh tính giúp khách hàng tin tưởng bạn hơn. Hồ sơ đã xác minh có dấu riêng.' },
  pending: { title: 'Đang chờ xét duyệt', text: 'Yêu cầu của bạn đã được gửi. Quản trị viên sẽ xem xét và thông báo kết quả.' },
  verified: { title: 'Đã xác minh danh tính', text: 'Hồ sơ của bạn hiển thị dấu "Đã xác minh danh tính".' },
  rejected: { title: 'Chưa đạt yêu cầu', text: 'Yêu cầu xác minh trước đó chưa được chấp nhận. Bạn có thể gửi lại.' },
};

/** Trạng thái xác minh danh tính (bản giả lập: chưa thu giấy tờ thật, chờ quyết định pháp lý). */
export function KycCard() {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ');
  useEffect(() => { call<{ status: string }>('GET /kyc').then((r) => setStatus(r.status)).catch(fail); }, []);

  async function start() {
    setBusy(true); setErr(null);
    try { const r = await call<{ status: string }>('POST /kyc/start'); setStatus(r.status); } catch (e) { fail(e); } finally { setBusy(false); }
  }
  if (!status) return err ? <Toast kind="danger" message={err} /> : null;
  const c = COPY[status] ?? COPY.none;
  return (
    <section aria-labelledby="kyc-h" className="mt-8 flex max-w-2xl flex-col gap-3 rounded-xl border border-border-default bg-bg-surface p-5 shadow-sm sm:p-8">
      <h2 id="kyc-h" className="flex items-center gap-2 text-lg font-semibold text-text-primary"><BadgeCheck aria-hidden="true" className="size-5 text-primary" />Xác minh danh tính</h2>
      <p className="font-medium text-text-primary">{c.title}</p>
      <p className="text-sm text-text-secondary">{c.text}</p>
      <p className="text-xs text-text-secondary">Đây là bản thử nghiệm: hệ thống chưa thu thập giấy tờ tùy thân thật.</p>
      {err && <Toast kind="danger" message={err} />}
      {(status === 'none' || status === 'rejected') && <div><Button loading={busy} onClick={start}>{status === 'rejected' ? 'Gửi lại yêu cầu' : 'Bắt đầu xác minh'}</Button></div>}
    </section>
  );
}
