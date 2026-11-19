import { AppShell, DataSettings, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Dữ liệu cá nhân · Freelance IT Việt Nam' };

import { appNav as nav } from '@/lib/nav';

export default function DataSettingsPage() {
  return (
    <AppShell nav={nav} current="/settings/data" userLabel={<UserBadge />}>
      <PageHeader title="Dữ liệu cá nhân" description="Tải về hoặc yêu cầu xoá dữ liệu của bạn." />
      <DataSettings />
    </AppShell>
  );
}
