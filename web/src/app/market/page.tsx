import { MarketAtlas, PageHeader, PublicShell } from '@/ui';

export const metadata = { title: 'Bản đồ thị trường · Freelance IT Việt Nam' };

export default function Page() {
  return <PublicShell><PageHeader title="Bản đồ thị trường" description="Cung cầu theo kỹ năng, tuổi việc, mức giá chào và xu hướng theo tháng." /><MarketAtlas /></PublicShell>;
}
