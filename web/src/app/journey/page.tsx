import { appNav } from '@/lib/nav';
import { AppShell, JourneyView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Hành trình · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/journey" userLabel={<UserBadge />}>
      <PageHeader title="Hành trình của tôi" description="Giai đoạn sắp đến hạn, tiền theo tháng và quý, đánh giá, tranh chấp và số liệu theo vai trò." />
      <JourneyView />
    </AppShell>
  );
}
