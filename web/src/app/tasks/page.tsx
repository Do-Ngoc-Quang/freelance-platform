import { appNav } from '@/lib/nav';
import { AppShell, PageHeader, TasksView, UserBadge } from '@/ui';

export const metadata = { title: 'Việc cần làm · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/tasks" userLabel={<UserBadge />}>
      <PageHeader title="Việc cần làm" description="Những việc đang chờ bạn xử lý." />
      <TasksView />
    </AppShell>
  );
}
