import Link from 'next/link';
import type { JobCardData } from '@/lib/jobs';
import { Card } from './Card';
import { MoneyAmount } from './MoneyAmount';
import { StatusBadge } from './StatusBadge';

export function JobCard({ job }: { job: JobCardData }) {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-semibold text-text-primary">
          <Link href={`/jobs/${job.id}`} className="hover:text-primary">{job.title}</Link>
        </h3>
        <StatusBadge kind="job" value={job.status} />
      </div>
      <p className="text-sm text-text-secondary">
        {job.budgetMin != null && job.budgetMax != null
          ? <>Ngân sách <MoneyAmount amount={job.budgetMin} /> – <MoneyAmount amount={job.budgetMax} /> · </>
          : <>Ngân sách thoả thuận · </>}
        đăng {job.postedDaysAgo === 0 ? 'hôm nay' : `${job.postedDaysAgo} ngày trước`}
      </p>
      <ul className="flex flex-wrap gap-2" aria-label="Kỹ năng">
        {job.skills.map((s) => (
          <li key={s} className="rounded-full bg-bg-subtle px-3 py-1 text-xs font-medium text-text-secondary">{s}</li>
        ))}
      </ul>
    </Card>
  );
}
