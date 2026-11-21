import { adminNav } from '@/lib/nav';
import { AdminShell, AdminTempo, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Nhịp xử lý · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/tempo" userLabel={<UserBadge />}>
      <PageHeader title="Nhịp xử lý vận hành" description="Tuổi hàng đợi việc, báo giá, tranh chấp và báo cáo; KYC, phiên đăng nhập, yêu cầu dữ liệu và đăng ký theo tuần." />
      <AdminTempo />
    </AdminShell>
  );
}
