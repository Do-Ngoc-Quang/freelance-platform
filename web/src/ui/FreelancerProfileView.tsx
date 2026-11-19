'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { AVAILABILITY, ratingText } from '@/lib/profile';
import { currentUserId } from '@/lib/session';
import type { FreelancerProfile } from '@/lib/types';
import { Card } from './Card';
import { MoneyAmount } from './MoneyAmount';
import { ReviewsList } from './ReviewsList';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

export function FreelancerProfileView({ id }: { id: string }) {
  const [p, setP] = useState<FreelancerProfile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mine, setMine] = useState(false);
  useEffect(() => {
    setMine(currentUserId() === id);
    call<FreelancerProfile>('GET /freelancers/{id}', { params: { id } }).then(setP)
      .catch((e) => setErr(e instanceof ApiError ? (e.status === 404 ? 'Không tìm thấy freelancer này' : e.message) : 'Không kết nối được máy chủ'));
  }, [id]);
  if (err) return <Toast kind="danger" message={err} />;
  if (!p) return <Skeleton className="h-40 w-full" />;
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Card>
        <h1 className="text-2xl font-semibold text-text-primary">{p.full_name}</h1>
        <p className="mt-1 text-text-primary">{p.headline || 'Chưa có tiêu đề hồ sơ'}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-text-secondary">
          <span>{AVAILABILITY[p.availability] ?? p.availability}</span>
          {p.hourly_rate != null && <span><MoneyAmount amount={Number(p.hourly_rate)} />/giờ</span>}
          <span>Đánh giá: {p.rating_count > 0 ? ratingText(p.rating_avg) : 'chưa có'}</span>
        </p>
        {p.skills.length > 0 && <p className="mt-3 text-sm text-text-secondary">Kỹ năng: {p.skills.join(', ')}</p>}
        {p.bio && <p className="mt-3 whitespace-pre-wrap text-text-primary">{p.bio}</p>}
        {mine && <p className="mt-4"><Link href="/profile" className="text-primary underline">Sửa hồ sơ</Link></p>}
      </Card>
      <ReviewsList userId={id} />
    </div>
  );
}
