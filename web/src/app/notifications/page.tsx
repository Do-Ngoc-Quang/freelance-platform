import { appNav } from '@/lib/nav';
import { AppShell, NotificationsView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Thông báo · Freelance IT Việt Nam' };

export default function NotificationsPage() {
  return (
    <AppShell nav={appNav} current="/notifications" userLabel={<UserBadge />}>
      <PageHeader title="Thông báo" description="Cập nhật về proposal, hợp đồng và milestone của bạn." />
      <NotificationsView />
    </AppShell>
  );
}
