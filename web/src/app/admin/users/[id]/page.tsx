import { adminNav } from '@/lib/nav';
import { AdminShell, AdminUserNotes, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Chi tiết người dùng · Quản trị' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AdminShell nav={adminNav} current="/admin/users" userLabel={<UserBadge />}>
      <PageHeader title="Chi tiết người dùng" description="Ghi chú nội bộ, hợp đồng và phiên đăng nhập." />
      <AdminUserNotes userId={id} />
    </AdminShell>
  );
}
