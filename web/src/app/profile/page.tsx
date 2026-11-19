import { appNav } from '@/lib/nav';
import { AppShell, ProfileEditor, UserBadge } from '@/ui';

export const metadata = { title: 'Hồ sơ của tôi · Freelance IT Việt Nam' };

export default function ProfilePage() {
  return (
    <AppShell nav={appNav} current="/profile" userLabel={<UserBadge />}>
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Hồ sơ của tôi</h1>
      <ProfileEditor />
    </AppShell>
  );
}
