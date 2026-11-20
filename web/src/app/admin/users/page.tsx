import { adminNav } from '@/lib/nav';
import { AdminShell, AdminUsers, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Người dùng · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/users" userLabel={<UserBadge />}>
      <PageHeader title="Người dùng" description="Tìm, lọc, khóa hoặc mở khóa tài khoản và xuất danh sách." />
      <AdminUsers />
    </AdminShell>
  );
}
