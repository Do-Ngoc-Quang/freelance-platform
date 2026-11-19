import { AppShell, DataSettings } from '@/ui';

export const metadata = { title: 'Dữ liệu cá nhân · Freelance IT Việt Nam' };

const nav = [{ href: '/jobs', label: 'Việc làm' }, { href: '/settings/data', label: 'Dữ liệu cá nhân' }];

export default function DataSettingsPage() {
  return (
    <AppShell nav={nav} current="/settings/data" userLabel="Tài khoản">
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Dữ liệu cá nhân</h1>
      <DataSettings />
    </AppShell>
  );
}
