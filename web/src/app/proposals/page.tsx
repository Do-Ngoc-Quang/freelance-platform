import { appNav } from '@/lib/nav';
import { AppShell, MyProposalsView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Báo giá của tôi · Freelance IT Việt Nam' };

export default function ProposalsPage() {
  return (
    <AppShell nav={appNav} current="/proposals" userLabel={<UserBadge />}>
      <PageHeader title="Báo giá của tôi" description="Theo dõi trạng thái các đề xuất bạn đã gửi." />
      <MyProposalsView />
    </AppShell>
  );
}
