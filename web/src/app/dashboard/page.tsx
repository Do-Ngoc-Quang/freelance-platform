import { AppShell, DashboardView } from '@/ui';
import { appNav } from '@/lib/nav';

export const metadata = { title: 'Tổng quan · Freelance IT Việt Nam' };

export default function DashboardPage() {
  return (
    <AppShell nav={appNav} current="/dashboard" userLabel="Tài khoản">
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Tổng quan</h1>
      <DashboardView />
    </AppShell>
  );
}
