import { appNav } from '@/lib/nav';
import { AppShell, PageHeader, SecurityCard, UserBadge } from '@/ui';

export const metadata = { title: 'Bảo mật · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/settings/security" userLabel={<UserBadge />}>
      <PageHeader title="Bảo mật" description="Tình trạng bảo mật và nhật ký thao tác của tài khoản." />
      <SecurityCard />
    </AppShell>
  );
}
