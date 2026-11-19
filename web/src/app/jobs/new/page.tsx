'use client';
import { useRouter } from 'next/navigation';
import { appNav } from '@/lib/nav';
import { AppShell, PostJobForm, UserBadge } from '@/ui';

export default function NewJobPage() {
  const router = useRouter();
  return (
    <AppShell nav={appNav} current="/jobs/new" userLabel={<UserBadge />}>
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Đăng việc</h1>
      <PostJobForm onDone={(id) => router.push(`/jobs/${id}`)} />
    </AppShell>
  );
}
