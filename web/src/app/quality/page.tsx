import { appNav } from '@/lib/nav';
import { AppShell, PageHeader, QualityView, UserBadge } from '@/ui';

export const metadata = { title: 'Chất lượng làm việc · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <AppShell nav={appNav} current="/quality" userLabel={<UserBadge />}>
      <PageHeader title="Chất lượng làm việc" description="Giai đoạn quá hạn, đánh giá chờ trả lời, chỉnh sửa, đối tác và số liệu theo vai trò." />
      <QualityView />
    </AppShell>
  );
}
