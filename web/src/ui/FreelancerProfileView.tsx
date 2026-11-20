'use client';
import { useEffect, useState } from 'react';
import { ApiError, openFile } from '@/lib/api';
import { call } from '@/lib/client';
import { AVAILABILITY } from '@/lib/profile';
import { currentRole, currentUserId } from '@/lib/session';
import type { FreelancerProfile } from '@/lib/types';
import { Avatar } from './Avatar';
import { ButtonLink } from './Button';
import { Card } from './Card';
import { BadgeCheck, Clock, Paperclip, Wallet } from './icons';
import { ReportButton } from './ReportButton';
import { InviteButton } from './InviteButton';
import { SaveButton } from './SaveButton';
import { MoneyAmount } from './MoneyAmount';
import { RatingBreakdown } from './RatingBreakdown';
import { RatingStars } from './RatingStars';
import { ReviewsList } from './ReviewsList';
import { Skeleton } from './Skeleton';
import { TagList } from './Tag';
import { Toast } from './Toast';

export function FreelancerProfileView({ id }: { id: string }) {
  const [p, setP] = useState<FreelancerProfile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mine, setMine] = useState(false);
  const [canReport, setCanReport] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  useEffect(() => {
    setMine(currentUserId() === id); setRole(currentRole());
    setCanReport(!!currentRole() && currentRole() !== 'admin' && currentUserId() !== id);
    call<FreelancerProfile>('GET /freelancers/{id}', { params: { id } }).then(setP)
      .catch((e) => setErr(e instanceof ApiError ? (e.status === 404 ? 'Không tìm thấy freelancer này' : e.message) : 'Không kết nối được máy chủ'));
  }, [id]);
  if (err) return <Toast kind="danger" message={err} />;
  if (!p) return <Skeleton className="h-56 w-full" />;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-6 lg:col-span-2">
        <Card padding="lg" className="relative overflow-hidden">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-20 bg-primary-soft" />
          <div className="relative flex flex-col gap-4 pt-6 sm:flex-row sm:items-end">
            <span className="rounded-full ring-4 ring-bg-surface"><Avatar name={p.full_name} size="lg" /></span>
            <div className="min-w-0 flex-1">
              <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold text-text-primary">{p.full_name}{p.verified && <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-xs font-semibold text-on-success-soft"><BadgeCheck aria-hidden="true" className="size-3.5" />Đã xác minh danh tính</span>}</h1>
              <p className="mt-1 text-text-secondary">{p.headline || 'Chưa có tiêu đề hồ sơ'}</p>
            </div>
            {mine && <ButtonLink href="/profile" variant="secondary" size="sm">Sửa hồ sơ</ButtonLink>}
            {role === 'client' && <InviteButton freelancerId={p.id} />}
            {role && role !== 'admin' && !mine && <SaveButton kind="freelancer" id={p.id} />}
            {canReport && <ReportButton targetType="user" targetId={p.id} label="Báo cáo người dùng này" />}
          </div>
          {p.bio && (
            <div className="relative mt-6 border-t border-border-default pt-6">
              <h2 className="text-base font-semibold text-text-primary">Giới thiệu</h2>
              <p className="mt-2 whitespace-pre-wrap text-text-primary">{p.bio}</p>
            </div>
          )}
        </Card>
        {p.portfolio && p.portfolio.length > 0 && (
          <Card padding="lg">
            <h2 className="text-base font-semibold text-text-primary">Sản phẩm đã làm</h2>
            <ul className="mt-3 flex flex-col gap-4">
              {p.portfolio.map((it) => (
                <li key={it.id} className="border-t border-border-default pt-4 first:border-t-0 first:pt-0">
                  <h3 className="font-medium text-text-primary">{it.title}</h3>
                  {it.description && <p className="mt-1 whitespace-pre-wrap text-sm text-text-secondary">{it.description}</p>}
                  {it.file_key && currentRole() && <button type="button" onClick={() => openFile(it.file_key!).catch(() => {})} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary underline"><Paperclip aria-hidden="true" className="size-3.5" />Xem tệp đính kèm</button>}
                </li>
              ))}
            </ul>
          </Card>
        )}
        <ReviewsList userId={id} />
      </div>
      <aside className="flex flex-col gap-4">
        <Card>
          <dl className="flex flex-col gap-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="inline-flex items-center gap-2 text-text-secondary"><Wallet aria-hidden="true" className="size-4" />Giá theo giờ</dt>
              <dd className="font-semibold text-text-primary">{p.hourly_rate != null ? <MoneyAmount amount={Number(p.hourly_rate)} /> : 'Thoả thuận'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="inline-flex items-center gap-2 text-text-secondary"><Clock aria-hidden="true" className="size-4" />Tình trạng</dt>
              <dd className="font-medium text-text-primary">{AVAILABILITY[p.availability] ?? p.availability}</dd>
            </div>
            <div className="flex flex-col gap-1 border-t border-border-default pt-4">
              <dt className="text-text-secondary">Đánh giá</dt>
              <dd className="flex flex-col gap-2"><RatingStars value={p.rating_avg} count={p.rating_count} /><RatingBreakdown userId={p.id} /></dd>
            </div>
            {p.stats && (
              <div className="flex flex-col gap-1 border-t border-border-default pt-4">
                <dt className="text-text-secondary">Thành tích</dt>
                <dd className="font-medium text-text-primary">
                  {p.stats.completedContracts} hợp đồng hoàn thành · {p.stats.activeContracts} đang thực hiện
                  {p.stats.repeatClients > 0 && ` · ${p.stats.repeatClients} khách quen`}
                </dd>
              </div>
            )}
          </dl>
        </Card>
        {p.skills.length > 0 && (
          <Card>
            <h2 className="mb-3 text-base font-semibold text-text-primary">Kỹ năng</h2>
            <TagList items={p.skills} hrefFor={(s) => `/jobs?skill=${encodeURIComponent(s)}`} />
          </Card>
        )}
      </aside>
    </div>
  );
}
