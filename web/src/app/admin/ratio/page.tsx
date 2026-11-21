import { adminNav } from '@/lib/nav';
import { AdminShell, AdminRatio, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Tỷ lệ vận hành · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/ratio" userLabel={<UserBadge />}>
      <PageHeader title="Tỷ lệ vận hành" description="Xác minh, hoạt động, tranh chấp, báo cáo, thông báo và outbox." />
      <AdminRatio />
    </AdminShell>
  );
}
