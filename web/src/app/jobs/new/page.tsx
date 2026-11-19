'use client';
import { useRouter } from 'next/navigation';
import { appNav } from '@/lib/nav';
import { AppShell, PageHeader, PostJobForm, UserBadge } from '@/ui';

export default function NewJobPage() {
  const router = useRouter();
  return (
    <AppShell nav={appNav} current="/jobs/new" userLabel={<UserBadge />}>
      <PageHeader title="Đăng việc" description="Mô tả rõ việc cần làm, kỹ năng và ngân sách để nhận proposal phù hợp." />
      <PostJobForm onDone={(id) => router.push(`/jobs/${id}`)} />
    </AppShell>
  );
}
