import { appNav } from '@/lib/nav';
import { AppShell, RatioView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Tỷ lệ chuyển đổi của tôi · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/ratio" userLabel={<UserBadge />}>
      <PageHeader title="Tỷ lệ chuyển đổi của tôi" description="Hợp đồng, đánh giá, thông báo, và tỷ lệ riêng theo vai trò." />
      <RatioView />
    </AppShell>
  );
}
