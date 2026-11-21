import { MarketMosaic, PageHeader, PublicShell } from '@/ui';

export const metadata = { title: 'Bức tranh phân bổ thị trường · Freelance IT Việt Nam' };

export default function Page() {
  return <PublicShell><PageHeader title="Bức tranh phân bổ thị trường" description="Giờ và thứ hoạt động, phí nền tảng, giá trị hợp đồng, độ dài tiêu đề việc và thư xin việc." /><MarketMosaic /></PublicShell>;
}
