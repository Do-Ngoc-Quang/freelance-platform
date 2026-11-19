import { appNav } from '@/lib/nav';
import { AppShell, MyProposalsView, UserBadge } from '@/ui';

export const metadata = { title: 'Proposal của tôi · Freelance IT Việt Nam' };

export default function ProposalsPage() {
  return (
    <AppShell nav={appNav} current="/proposals" userLabel={<UserBadge />}>
      <h1 className="mb-4 text-2xl font-semibold text-text-primary">Proposal của tôi</h1>
      <MyProposalsView />
    </AppShell>
  );
}
