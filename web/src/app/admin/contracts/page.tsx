import { adminNav } from '@/lib/nav';
import { AdminContracts, AdminShell, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Hợp đồng · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/contracts" userLabel={<UserBadge />}>
      <PageHeader title="Hợp đồng" description="Toàn bộ hợp đồng trên nền tảng, lọc theo trạng thái." />
      <AdminContracts />
    </AdminShell>
  );
}
