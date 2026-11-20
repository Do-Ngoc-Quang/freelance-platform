import { adminNav } from '@/lib/nav';
import { AdminInsights, AdminShell, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Vận hành · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/insights" userLabel={<UserBadge />}>
      <PageHeader title="Vận hành" description="Đăng ký mới, sổ cái, giai đoạn quá hạn và người dùng lâu không hoạt động." />
      <AdminInsights />
    </AdminShell>
  );
}
