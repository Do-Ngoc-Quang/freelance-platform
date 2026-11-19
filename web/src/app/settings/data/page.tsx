import { AppShell, DataSettings, UserBadge } from '@/ui';

export const metadata = { title: 'Dữ liệu cá nhân · Freelance IT Việt Nam' };

import { appNav as nav } from '@/lib/nav';

export default function DataSettingsPage() {
  return (
    <AppShell nav={nav} current="/settings/data" userLabel={<UserBadge />}>
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Dữ liệu cá nhân</h1>
      <DataSettings />
    </AppShell>
  );
}
