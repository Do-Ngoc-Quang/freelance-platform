'use client';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { Button } from './Button';
import { SelectField, TextAreaField } from './Field';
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
      <SelectField id="rating" label="Điểm" value={rating} onChange={(e) => setRating(e.target.value)} className="sm:max-w-48">
        {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} sao</option>)}
      </SelectField>
      <TextAreaField id="comment" label="Nhận xét (không bắt buộc)" rows={3} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <div><Button type="submit" loading={busy}>Gửi đánh giá</Button></div>
    </form>
  );
}
