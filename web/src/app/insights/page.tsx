import { appNav } from '@/lib/nav';
import { AppShell, InsightsView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Phân tích thu chi · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/insights" userLabel={<UserBadge />}>
      <PageHeader title="Phân tích thu chi" description="Thu nhập hoặc chi tiêu theo tháng, theo đối tác và tổng hợp thuế năm." />
      <InsightsView />
    </AppShell>
  );
}
