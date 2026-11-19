import { appNav } from '@/lib/nav';
import { AppShell, SavedView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Đã lưu · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/saved" userLabel={<UserBadge />}>
      <PageHeader title="Đã lưu" description="Việc và freelancer bạn đã lưu để xem lại." />
      <SavedView />
    </AppShell>
  );
}
