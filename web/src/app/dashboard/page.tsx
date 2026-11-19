import { AppShell, DashboardView, UserBadge } from '@/ui';
import { appNav } from '@/lib/nav';

export const metadata = { title: 'Tổng quan · Freelance IT Việt Nam' };

export default function DashboardPage() {
  return (
    <AppShell nav={appNav} current="/dashboard" userLabel={<UserBadge />}>
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Tổng quan</h1>
      <DashboardView />
    </AppShell>
  );
}
