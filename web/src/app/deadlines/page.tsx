import { appNav } from '@/lib/nav';
import { AppShell, DeadlinesView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Hạn giai đoạn · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/deadlines" userLabel={<UserBadge />}>
      <PageHeader title="Hạn giai đoạn" description="Giai đoạn sắp đến hạn và đã quá hạn của các hợp đồng đang chạy." />
      <DeadlinesView />
    </AppShell>
  );
}
