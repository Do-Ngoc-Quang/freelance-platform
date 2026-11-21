import { MarketRatio, PageHeader, PublicShell } from '@/ui';

export const metadata = { title: 'Tỷ lệ chuyển đổi thị trường · Freelance IT Việt Nam' };

export default function Page() {
  return <PublicShell><PageHeader title="Tỷ lệ chuyển đổi thị trường" description="Từ việc đăng đến báo giá, hợp đồng, mốc thanh toán và đánh giá." /><MarketRatio /></PublicShell>;
}
