'use client';
import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { ratingText } from '@/lib/profile';
import type { ReviewsResult } from '@/lib/types';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

/** Điểm trung bình và các đánh giá mà một người dùng nhận được. */
export function ReviewsList({ userId }: { userId: string }) {
  const [data, setData] = useState<ReviewsResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    call<ReviewsResult>('GET /users/{id}/reviews', { params: { id: userId } }).then(setData)
      .catch((e) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'));
  }, [userId]);
  if (err) return <Toast kind="danger" message={err} />;
  if (!data) return <Skeleton className="h-24 w-full" />;
  return (
    <section aria-labelledby="reviews" className="flex flex-col gap-3">
      <h2 id="reviews" className="text-lg font-semibold text-text-primary">Đánh giá ({data.count})</h2>
      {data.count > 0 && <p className="text-sm text-text-secondary">Điểm trung bình: {ratingText(data.average)}</p>}
      {data.reviews.length === 0 ? <EmptyState title="Chưa có đánh giá" description="Đánh giá xuất hiện sau khi hợp đồng hoàn tất." /> : (
        <ul className="flex flex-col gap-3">
          {data.reviews.map((r) => (
            <li key={r.id}><Card>
              <p className="font-medium text-text-primary">{r.rating} sao <span className="text-sm font-normal text-text-secondary">· {r.author_name} · {formatDate(r.created_at)}</span></p>
              {r.comment && <p className="mt-2 whitespace-pre-wrap text-sm text-text-primary">{r.comment}</p>}
            </Card></li>
          ))}
        </ul>
      )}
    </section>
  );
}
