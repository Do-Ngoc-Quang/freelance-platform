import { MarketTempo, PageHeader, PublicShell } from '@/ui';

export const metadata = { title: 'Nhịp xử lý thị trường · Freelance IT Việt Nam' };

export default function Page() {
  return <PublicShell><PageHeader title="Nhịp xử lý thị trường" description="Báo giá đầu tiên đến sau bao lâu, bao lâu được nhận, tuổi việc và hợp đồng, thời gian xử lý tranh chấp." /><MarketTempo /></PublicShell>;
}
