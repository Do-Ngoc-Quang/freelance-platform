import { AppShell, EditJobView, UserBadge } from '@/ui';
import { appNav } from '@/lib/nav';

export const metadata = { title: 'Sửa việc · Freelance IT Việt Nam' };

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AppShell nav={appNav} current="/jobs" userLabel={<UserBadge />}><EditJobView id={id} /></AppShell>;
}
