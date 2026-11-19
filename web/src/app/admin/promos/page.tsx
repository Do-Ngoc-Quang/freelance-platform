import { adminNav } from '@/lib/nav';
import { AdminPromos, AdminShell, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Mã giảm phí · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/promos" userLabel={<UserBadge />}>
      <PageHeader title="Mã giảm phí" description="Tạo mã giảm phí nền tảng; mặc định chỉ áp dụng cho hợp đồng đầu tiên của khách hàng." />
      <AdminPromos />
    </AdminShell>
  );
}
