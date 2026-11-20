import { adminNav } from '@/lib/nav';
import { AdminRadar, AdminShell, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Radar vận hành · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/radar" userLabel={<UserBadge />}>
      <PageHeader title="Radar vận hành" description="Tài khoản, tuổi tài khoản, trạng thái báo giá, điểm đánh giá, dung lượng tệp và độ trễ hàng đợi sự kiện." />
      <AdminRadar />
    </AdminShell>
  );
}
