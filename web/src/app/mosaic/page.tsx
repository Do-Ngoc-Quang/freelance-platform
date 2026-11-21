import { appNav } from '@/lib/nav';
import { AppShell, MosaicView, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Phân bổ hoạt động · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/mosaic" userLabel={<UserBadge />}>
      <PageHeader title="Phân bổ hoạt động" description="Giờ và thứ làm việc, kích cỡ hợp đồng và tệp, đánh giá, và số liệu theo vai trò." />
      <MosaicView />
    </AppShell>
  );
}
