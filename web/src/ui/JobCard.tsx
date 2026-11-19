import Link from 'next/link';
import type { JobCardData } from '@/lib/jobs';
import { Card } from './Card';
import { ArrowRight, Clock, Wallet } from './icons';
import { MoneyAmount } from './MoneyAmount';
import { StatusBadge } from './StatusBadge';
import { TagList } from './Tag';

export function JobCard({ job }: { job: JobCardData }) {
  return (
    <Card interactive className="group flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold leading-snug text-text-primary">
          {/* Liên kết phủ toàn thẻ (after:inset-0) để cả thẻ bấm được, tên liên kết vẫn là tiêu đề. */}
          <Link href={`/jobs/${job.id}`} className="after:absolute after:inset-0 after:rounded-xl group-hover:text-primary">{job.title}</Link>
        </h2>
        <StatusBadge kind="job" value={job.status} />
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text-secondary">
        <span className="inline-flex items-center gap-1.5">
          <Wallet aria-hidden="true" className="size-4 text-accent" />
          {job.budgetMin != null && job.budgetMax != null
            ? <span className="font-semibold text-text-primary"><MoneyAmount amount={job.budgetMin} /> – <MoneyAmount amount={job.budgetMax} /></span>
            : <span>Ngân sách thoả thuận</span>}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock aria-hidden="true" className="size-4" />
          Đăng {job.postedDaysAgo === 0 ? 'hôm nay' : `${job.postedDaysAgo} ngày trước`}
        </span>
        {job.proposalCount != null && <span>{job.proposalCount === 0 ? 'Chưa có báo giá' : `${job.proposalCount} báo giá`}</span>}
      </div>
      <div className="flex items-end justify-between gap-3">
        <TagList items={job.skills} />
        <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-text-placeholder transition-transform duration-fast group-hover:translate-x-1 group-hover:text-primary" />
      </div>
    </Card>
  );
}
