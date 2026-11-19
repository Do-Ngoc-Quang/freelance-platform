'use client';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { Button } from './Button';
import { Toast } from './Toast';

export function ReviewForm({ contractId }: { contractId: string }) {
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await call('POST /contracts/{id}/reviews', { params: { id: contractId }, body: { rating: Number(rating), ...(comment.trim() ? { comment: comment.trim() } : {}) } });
      setMsg({ kind: 'success', text: 'Cảm ơn bạn đã đánh giá.' });
    } catch (err) { setMsg({ kind: 'danger', text: err instanceof ApiError ? err.message : 'Không kết nối được máy chủ' }); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3" aria-label="Đánh giá hợp đồng">
      <div className="flex flex-col gap-1">
        <label htmlFor="rating" className="text-sm font-medium text-text-primary">Điểm</label>
        <select id="rating" value={rating} onChange={(e) => setRating(e.target.value)} className="h-11 rounded-md border border-border-control bg-bg-surface px-3 text-base text-text-primary">
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} sao</option>)}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="comment" className="text-sm font-medium text-text-primary">Nhận xét (không bắt buộc)</label>
        <textarea id="comment" rows={3} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} className="rounded-md border border-border-control bg-bg-surface p-3 text-base text-text-primary" />
      </div>
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <Button type="submit" loading={busy}>Gửi đánh giá</Button>
    </form>
  );
}
