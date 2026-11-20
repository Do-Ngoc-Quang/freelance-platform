import { appNav } from '@/lib/nav';
import { AppShell, PageHeader, RhythmView, UserBadge } from '@/ui';

export const metadata = { title: 'Nhịp làm việc · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/rhythm" userLabel={<UserBadge />}>
      <PageHeader title="Nhịp làm việc" description="Trạng thái hợp đồng, giờ và ngày nhắn tin nhiều nhất, đánh giá nhận được và số liệu theo vai trò." />
      <RhythmView />
    </AppShell>
  );
}
