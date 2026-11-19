import { adminNav } from '@/lib/nav';
import { AdminDisputes, AdminShell, UserBadge } from '@/ui';

export const metadata = { title: 'Tranh chấp · Quản trị' };

export default function Page() {
  return (
    <AdminShell nav={adminNav} current="/admin/disputes" userLabel={<UserBadge />}>
      <h1 className="mb-4 text-xl font-semibold text-text-primary">Tranh chấp</h1>
      <AdminDisputes />
    </AdminShell>
  );
}
