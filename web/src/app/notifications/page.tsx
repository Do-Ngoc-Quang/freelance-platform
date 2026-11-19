import { appNav } from '@/lib/nav';
import { AppShell, NotificationsView, UserBadge } from '@/ui';

export const metadata = { title: 'Thông báo · Freelance IT Việt Nam' };

export default function NotificationsPage() {
  return (
    <AppShell nav={appNav} current="/notifications" userLabel={<UserBadge />}>
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Thông báo</h1>
      <NotificationsView />
    </AppShell>
  );
}
