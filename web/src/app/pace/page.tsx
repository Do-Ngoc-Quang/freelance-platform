import { appNav } from '@/lib/nav';
import { AppShell, PaceView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Nhịp xử lý · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/pace" userLabel={<UserBadge />}>
      <PageHeader title="Nhịp xử lý" description="Hạn các mốc, tuổi hợp đồng và thông báo chưa đọc, thời gian chờ báo giá và số liệu theo vai trò." />
      <PaceView />
    </AppShell>
  );
}
