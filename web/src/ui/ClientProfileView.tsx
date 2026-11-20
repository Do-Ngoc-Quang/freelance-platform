'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';
import { RatingStars } from './RatingStars';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

interface Client { fullName: string; memberSince: string; jobsPosted: number; openJobs: number; contractsCompleted: number; freelancersHired: number; hireRate: number; ratingCount: number; ratingAvg: number }
interface JobRow { id: string; title: string; budget_max: string | null }

/** Hồ sơ công khai của khách hàng: thành tích thuê, đánh giá từ freelancer và việc đang mở. */
export function ClientProfileView({ id }: { id: string }) {
  const [c, setC] = useState<Client | null>(null);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    call<Client>('GET /clients/{id}', { params: { id } }).then(setC).catch(() => setMissing(true));
    call<{ items: JobRow[] }>('GET /clients/{id}/jobs', { params: { id } }).then((r) => setJobs(r.items)).catch(() => setJobs([]));
  }, [id]);
  if (missing) return <Toast kind="danger" message="Không tìm thấy khách hàng này." />;
  if (!c) return <Skeleton className="h-48 w-full" />;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
      <Card>
        <CardHeader title={c.fullName} description={`Tham gia ${formatDate(c.memberSince)}`} />
        <dl className="grid gap-2 text-sm">
          <div className="flex justify-between"><dt className="text-text-secondary">Việc đã đăng</dt><dd className="font-semibold">{c.jobsPosted}</dd></div>
          <div className="flex justify-between"><dt className="text-text-secondary">Hợp đồng hoàn thành</dt><dd className="font-semibold">{c.contractsCompleted}</dd></div>
          <div className="flex justify-between"><dt className="text-text-secondary">Freelancer đã thuê</dt><dd className="font-semibold">{c.freelancersHired}</dd></div>
          <div className="flex justify-between"><dt className="text-text-secondary">Đánh giá</dt><dd><RatingStars value={c.ratingAvg} count={c.ratingCount} /></dd></div>
        </dl>
        <Link href={`/users/${id}`} className="mt-3 inline-block text-sm font-medium text-primary hover:underline">Xem các đánh giá</Link>
      </Card>
      <Card>
        <CardHeader title="Việc đang mở" description={`${c.openJobs} việc`} />
        {jobs.length === 0 ? <p className="text-sm text-text-secondary">Hiện không có việc nào đang mở.</p> : (
          <ul className="flex flex-col gap-2 text-sm">
            {jobs.map((j) => (
              <li key={j.id} className="flex justify-between gap-3">
                <Link href={`/jobs/${j.id}`} className="font-medium text-primary hover:underline">{j.title}</Link>
                <span className="text-text-secondary">{j.budget_max != null ? <MoneyAmount amount={Number(j.budget_max)} /> : 'Thỏa thuận'}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
