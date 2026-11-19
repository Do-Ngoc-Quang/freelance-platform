import { appNav } from '@/lib/nav';
import { AppShell, ChangePasswordForm, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Đổi mật khẩu · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/settings/password" userLabel={<UserBadge />}>
      <PageHeader title="Đổi mật khẩu" description="Dùng mật khẩu mạnh, không trùng với dịch vụ khác." />
      <ChangePasswordForm />
    </AppShell>
  );
}
