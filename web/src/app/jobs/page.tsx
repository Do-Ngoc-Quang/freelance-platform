import { MOCK_JOBS, queryJobs } from '@/lib/jobs-mock';
import { EmptyState, Field, JobCard, Pagination, PublicShell } from '@/ui';

const PAGE_SIZE = 5;

export const metadata = { title: 'Việc làm · Freelance IT Việt Nam' };

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { q, page } = await searchParams;
  const result = queryJobs(MOCK_JOBS, q, Number(page) || 1, PAGE_SIZE);
  const hrefFor = (p: number) => `/jobs?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;
  return (
    <PublicShell current="/jobs">
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Việc làm</h1>
      <form method="get" role="search" className="mb-6 flex items-end gap-2">
        <div className="flex-1"><Field label="Tìm theo tên hoặc kỹ năng" name="q" defaultValue={q ?? ''} /></div>
        <button type="submit" className="h-11 rounded-md bg-primary px-4 font-medium text-on-primary hover:bg-primary-hover">Tìm</button>
      </form>
      <p className="mb-4 text-sm text-text-secondary" aria-live="polite">{result.total} việc (dữ liệu mẫu)</p>
      {result.items.length === 0 ? (
        <EmptyState title="Không tìm thấy việc phù hợp" description="Thử từ khoá khác hoặc xoá bộ lọc." />
      ) : (
        <div className="flex flex-col gap-4">
          {result.items.map((j) => <JobCard key={j.id} job={j} />)}
        </div>
      )}
      <div className="mt-6"><Pagination page={result.page} totalPages={result.totalPages} hrefFor={hrefFor} /></div>
    </PublicShell>
  );
}
