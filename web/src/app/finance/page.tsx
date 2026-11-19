import { appNav } from '@/lib/nav';
import { AppShell, FinanceView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Thu chi · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/finance" userLabel={<UserBadge />}>
      <PageHeader title="Thu chi" description="Tổng hợp tiền nạp, hoàn, nhận và phí nền tảng từ sổ cái; tải CSV để đối soát." />
      <FinanceView />
    </AppShell>
  );
}
