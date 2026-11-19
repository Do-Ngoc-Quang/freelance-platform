import { adminNav } from '@/lib/nav';
import { AdminAudit, AdminShell, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Nhật ký kiểm toán · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/audit" userLabel={<UserBadge />}>
      <PageHeader title="Nhật ký kiểm toán" description="Các thao tác quản trị đã được ghi lại (chỉ đọc)." />
      <AdminAudit />
    </AdminShell>
  );
}
