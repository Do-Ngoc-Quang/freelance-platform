import { adminNav } from '@/lib/nav';
import { AdminPulse, AdminShell, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Nhịp vận hành · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/pulse" userLabel={<UserBadge />}>
      <PageHeader title="Nhịp vận hành" description="Người dùng hoạt động, phễu việc, tranh chấp theo tuổi, phí theo tháng và hợp đồng im lặng." />
      <AdminPulse />
    </AdminShell>
  );
}
