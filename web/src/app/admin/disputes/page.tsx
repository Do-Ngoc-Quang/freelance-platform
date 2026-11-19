import { adminNav } from '@/lib/nav';
import { AdminDisputes, AdminShell, PageHeader, UserBadge } from '@/ui';

export const metadata = { title: 'Tranh chấp · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/disputes" userLabel={<UserBadge />}>
      <PageHeader title="Tranh chấp" description="Các giai đoạn đang tranh chấp chờ phân xử." />
      <AdminDisputes />
    </AdminShell>
  );
}
