import { appNav } from '@/lib/nav';
import { AppShell, PageHeader, SessionsView, UserBadge } from '@/ui';

export const metadata = { title: 'Phiên đăng nhập · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/settings/sessions" userLabel={<UserBadge />}>
      <PageHeader title="Phiên đăng nhập" description="Xem nơi tài khoản đang đăng nhập và thu hồi phiên lạ." />
      <SessionsView />
    </AppShell>
  );
}
