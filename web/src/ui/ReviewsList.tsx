'use client';
import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import type { ReviewsResult } from '@/lib/types';
import { Avatar } from './Avatar';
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
  useEffect(() => {
    call<ReviewsResult>('GET /users/{id}/reviews', { params: { id: userId } }).then(setData)
      .catch((e) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'));
  }, [userId]);
  if (err) return <Toast kind="danger" message={err} />;
  if (!data) return <Skeleton className="h-24 w-full" />;
  return (
    <section aria-labelledby="reviews">
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="reviews" className="text-base font-semibold text-text-primary">Đánh giá ({data.count})</h2>
          {data.count > 0 && <RatingStars value={data.average} />}
        </div>
        {data.reviews.length === 0 ? <EmptyState icon={<Star />} title="Chưa có đánh giá" description="Đánh giá xuất hiện sau khi hợp đồng hoàn tất." /> : (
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
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
