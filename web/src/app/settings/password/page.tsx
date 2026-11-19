import { appNav } from '@/lib/nav';
import { AppShell, ChangePasswordForm, UserBadge } from '@/ui';

export const metadata = { title: 'Đổi mật khẩu · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/settings/password" userLabel={<UserBadge />}>
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Đổi mật khẩu</h1>
      <ChangePasswordForm />
    </AppShell>
  );
}
