import { adminNav } from '@/lib/nav';
import { AdminLens, AdminShell, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Soi chất lượng · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/lens" userLabel={<UserBadge />}>
      <PageHeader title="Soi chất lượng" description="Quốc gia, báo cáo theo tuổi, mức phí, mã giảm phí, số dư sổ cái, đánh giá thấp và hoạt động bất thường." />
      <AdminLens />
    </AdminShell>
  );
}
