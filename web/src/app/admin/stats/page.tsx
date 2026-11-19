import { adminNav } from '@/lib/nav';
import { AdminShell, AdminStats, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Thống kê · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/stats" userLabel={<UserBadge />}>
      <PageHeader title="Thống kê" description="Hàng đợi cần xử lý, người dùng, việc, hợp đồng và dòng tiền." />
      <AdminStats />
    </AdminShell>
  );
}
