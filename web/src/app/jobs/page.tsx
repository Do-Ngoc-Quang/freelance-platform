import { JobsBrowser, PublicShell } from '@/ui';

export const metadata = { title: 'Việc làm · Freelance IT Việt Nam' };

export default function JobsPage() {
  return (
    <PublicShell current="/jobs">
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Việc làm</h1>
      <JobsBrowser />
    </PublicShell>
  );
}
