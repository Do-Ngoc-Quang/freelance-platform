import { adminNav } from '@/lib/nav';
import { AdminAtlas, AdminShell, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Bản đồ vận hành · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/atlas" userLabel={<UserBadge />}>
      <PageHeader title="Bản đồ vận hành" description="Đăng ký theo vai trò, việc theo tuổi, giá trị hợp đồng, kết cục tranh chấp và xác minh theo quốc gia." />
      <AdminAtlas />
    </AdminShell>
  );
}
