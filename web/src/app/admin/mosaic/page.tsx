import { adminNav } from '@/lib/nav';
import { AdminShell, AdminMosaic, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Phân bổ vận hành · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/mosaic" userLabel={<UserBadge />}>
      <PageHeader title="Phân bổ vận hành" description="Đăng ký theo giờ, thứ và quốc gia; vai trò, phí, nhật ký, độ trễ outbox, tệp và thông báo." />
      <AdminMosaic />
    </AdminShell>
  );
}
