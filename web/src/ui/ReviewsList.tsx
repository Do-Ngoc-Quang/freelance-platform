'use client';
import { useEffect, useState } from 'react';
import { currentUserId } from '@/lib/session';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import type { ReviewsResult } from '@/lib/types';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { Field } from './Field';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { Star } from './icons';
import { RatingStars } from './RatingStars';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

/** Điểm trung bình và các đánh giá mà một người dùng nhận được. */
export function ReviewsList({ userId }: { userId: string }) {
  const [data, setData] = useState<ReviewsResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const mine = currentUserId() === userId;
  async function reply(id: string) {
    const text = (drafts[id] ?? '').trim();
    if (text.length < 2) { setErr('Câu trả lời cần ít nhất 2 ký tự'); return; }
    try {
      const r = await call<{ reply: string; replied_at: string }>('POST /reviews/{id}/reply', { params: { id }, body: { reply: text } });
      setErr(null); setData((d) => d && { ...d, reviews: d.reviews.map((x) => (x.id === id ? { ...x, reply: r.reply, replied_at: r.replied_at } : x)) });
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'); }
  }
  useEffect(() => {
    call<ReviewsResult>('GET /users/{id}/reviews', { params: { id: userId } }).then(setData)
      .catch((e) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'));
  }, [userId]);
  if (err && !data) return <Toast kind="danger" message={err} />;
  if (!data) return <Skeleton className="h-24 w-full" />;
  return (
    <section aria-labelledby="reviews">
      <Card>
        {err && <div className="mb-3"><Toast kind="danger" message={err} /></div>}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="reviews" className="text-base font-semibold text-text-primary">Đánh giá ({data.count})</h2>
          {data.count > 0 && <RatingStars value={data.average} />}
        </div>
        {data.reviews.length === 0 ? <EmptyState icon={<Star />} title="Chưa có đánh giá" description="Đánh giá xuất hiện khi cả hai bên đã đánh giá hoặc sau 14 ngày kể từ khi hợp đồng hoàn tất." /> : (
          <ul className="flex flex-col divide-y divide-border-default">
            {data.reviews.map((r) => (
              <li key={r.id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
                <Avatar name={r.author_name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="font-semibold text-text-primary">{r.author_name}</span>
                    <span className="text-text-secondary">· {formatDate(r.created_at)}</span>
                  </p>
                  <p className="mt-1 text-sm font-medium text-text-primary">{r.rating} sao</p>
                  {r.comment && <p className="mt-1 whitespace-pre-wrap text-sm text-text-primary">{r.comment}</p>}
                  {r.reply && <p className="mt-2 rounded-lg bg-bg-subtle p-3 text-sm text-text-primary"><span className="font-semibold">Phản hồi: </span>{r.reply}</p>}
                  {mine && !r.reply && (
                    <div className="mt-2 flex flex-wrap items-end gap-2">
                      <div className="min-w-48 flex-1"><Field label="Trả lời công khai (một lần)" value={drafts[r.id] ?? ''} onChange={(e) => setDrafts({ ...drafts, [r.id]: e.target.value })} /></div>
                      <Button variant="secondary" size="sm" onClick={() => reply(r.id)}>Gửi trả lời</Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
