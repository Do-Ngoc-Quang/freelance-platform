import { AppShell, JobDetailView, UserBadge } from '@/ui';
import { appNav } from '@/lib/nav';

export const metadata = { title: 'Chi tiết việc · Freelance IT Việt Nam' };

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AppShell nav={appNav} current="/jobs" userLabel={<UserBadge />}><JobDetailView id={id} /></AppShell>;
}
