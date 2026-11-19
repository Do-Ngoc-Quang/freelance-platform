import { appNav } from '@/lib/nav';
import { AppShell, InvitesView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Lời mời báo giá · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/invites" userLabel={<UserBadge />}>
      <PageHeader title="Lời mời báo giá" description="Khách hàng mời bạn báo giá cho các việc dưới đây." />
      <InvitesView />
    </AppShell>
  );
}
