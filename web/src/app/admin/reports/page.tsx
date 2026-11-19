import { adminNav } from '@/lib/nav';
import { AdminReports, AdminShell, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Báo cáo vi phạm · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/reports" userLabel={<UserBadge />}>
      <PageHeader title="Báo cáo vi phạm" description="Việc làm, người dùng và tin nhắn bị báo cáo, chờ quản trị viên xử lý." />
      <AdminReports />
    </AdminShell>
  );
}
