import { appNav } from '@/lib/nav';
import { AppShell, OutlookView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Triển vọng · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/outlook" userLabel={<UserBadge />}>
      <PageHeader title="Triển vọng" description="Dự báo thu nhập, cơ hội, phễu tuyển dụng và đánh giá của bạn." />
      <OutlookView />
    </AppShell>
  );
}
