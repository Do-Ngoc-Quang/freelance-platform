import { MarketRadar, PageHeader, PublicShell } from '@/ui';

export const metadata = { title: 'Radar thị trường · Freelance IT Việt Nam' };

export default function Page() {
  return <PublicShell><PageHeader title="Radar thị trường" description="Độ phức tạp của việc, mức cạnh tranh, độ rộng ngân sách, nhịp đăng ký và trạng thái hợp đồng." /><MarketRadar /></PublicShell>;
}
