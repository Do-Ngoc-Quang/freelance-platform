import { PageHeader, PublicShell, UserReviewsView } from '@/ui';

export const metadata = { title: 'Đánh giá · Freelance IT Việt Nam' };

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PublicShell><PageHeader title="Đánh giá người dùng" /><UserReviewsView id={id} /></PublicShell>;
}
