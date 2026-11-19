import { appNav } from '@/lib/nav';
import { AppShell, MyProposalsView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Proposal của tôi · Freelance IT Việt Nam' };

export default function ProposalsPage() {
  return (
    <AppShell nav={appNav} current="/proposals" userLabel={<UserBadge />}>
      <PageHeader title="Proposal của tôi" description="Theo dõi trạng thái các đề xuất bạn đã gửi." />
      <MyProposalsView />
    </AppShell>
  );
}
