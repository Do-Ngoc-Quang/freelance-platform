import { appNav } from '@/lib/nav';
import { AccountForm, AppShell, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Tài khoản · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/settings/account" userLabel={<UserBadge />}>
      <PageHeader title="Tài khoản" description="Cập nhật tên hiển thị và quốc gia." />
      <AccountForm />
    </AppShell>
  );
}
