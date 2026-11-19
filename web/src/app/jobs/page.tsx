import { JobsBrowser, PageHeader, PublicShell, RecommendedJobs } from '@/ui';

export const metadata = { title: 'Việc làm · Freelance IT Việt Nam' };

export default function JobsPage() {
  return (
    <PublicShell current="/jobs">
      <PageHeader title="Việc làm" description="Dự án IT đang tìm người: lọc theo kỹ năng và ngân sách." />
      <RecommendedJobs />
      <JobsBrowser />
    </PublicShell>
  );
}
