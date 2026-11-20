import { appNav } from '@/lib/nav';
import { AppShell, KycCard, ProfileCompleteness, PageHeader, PortfolioEditor, ProfileEditor, UserBadge } from '@/ui';

export const metadata = { title: 'Hồ sơ của tôi · Freelance IT Việt Nam' };

export default function ProfilePage() {
  return (
    <AppShell nav={appNav} current="/profile" userLabel={<UserBadge />}>
      <PageHeader title="Hồ sơ của tôi" description="Hồ sơ đầy đủ giúp khách hàng tin tưởng và chọn bạn nhanh hơn." />
      <ProfileCompleteness />
      <ProfileEditor />
      <PortfolioEditor />
      <KycCard />
    </AppShell>
  );
}
